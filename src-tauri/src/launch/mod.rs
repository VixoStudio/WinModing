mod args;
mod install;
mod loader;
mod memory;
pub mod modern_loader;
mod natives;
mod process;

use serde::Serialize;

use crate::cache::MetadataCache;
use crate::domain::StoredAccount;
use crate::error::LauncherError;
use crate::java::{self, total_memory_mb};
use crate::net::HttpPool;
use crate::paths::AppPaths;

#[allow(unused_imports)]
pub use args::parse_version_document;
pub use args::{assemble_command, classpath_separator, HostEnv, LaunchTokens};
pub use install::{ensure_libraries, install_vanilla, InstallProgress, InstallReport};
pub use loader::{resolve_document, resolve_loader_version};
pub use memory::{gc_flags, memory_flags, plan_heap, select_gc};
pub use process::{
    find_running_instances, kill_pids, live_java_pids, running_started_ms, spawn_game, LogLine,
    RunningGames, RunningLaunch,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchReceipt {
    pub pid: u32,
    pub java_path: String,
    pub xmx_mb: u64,
    /// Unique id of this launch (a profile may run several accounts at once).
    pub launch_id: String,
    pub account_id: String,
    pub username: String,
}

/// Unique natives directory used by a launch (removed when the process exits).
pub fn launch_natives_dir(
    paths: &AppPaths,
    instance_id: &str,
    launch_id: &str,
) -> std::path::PathBuf {
    natives::fresh_natives_dir(&paths.instance_dir(instance_id), launch_id)
}

/// Ensure the official log4j2 config referenced by the version JSON is present and
/// return its path, so vanilla/Fabric clients write `logs/latest.log`.
async fn ensure_log_config(
    http: &HttpPool,
    paths: &AppPaths,
    document: &args::VersionDocument,
) -> Option<std::path::PathBuf> {
    let file = document.logging.as_ref()?.client.as_ref()?.file.as_ref()?;
    if file.id.trim().is_empty() || file.url.trim().is_empty() {
        return None;
    }
    let dest = paths
        .assets
        .join("log_configs")
        .join(install::safe_log_config_name(&file.id));
    let hash = file
        .sha1
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(crate::domain::ContentHash::sha1);
    let result = if let Some(hash) = hash {
        http.download_verified(&file.url, &dest, &hash).await
    } else {
        http.download_to(&file.url, &dest).await
    };
    match result {
        Ok(()) => Some(dest),
        Err(err) => {
            log::warn!("log4j config download failed ({}): {err}", file.url);
            None
        }
    }
}

pub async fn launch_instance(
    http: &HttpPool,
    paths: &AppPaths,
    cache: &MetadataCache,
    games: &RunningGames,
    instance_id: &str,
    account: &StoredAccount,
    requested_xmx_mb: Option<u64>,
    server: Option<String>,
    world: Option<String>,
    logs: tokio::sync::mpsc::UnboundedSender<LogLine>,
) -> Result<LaunchReceipt, LauncherError> {
    if !crate::domain::instance_id_is_safe(instance_id) {
        return Err(LauncherError::Instance {
            id: instance_id.to_string(),
            reason: "unsafe instance id".into(),
        });
    }
    let instance =
        cache
            .get_instance(instance_id)
            .await?
            .ok_or_else(|| LauncherError::Instance {
                id: instance_id.to_string(),
                reason: "instance does not exist".into(),
            })?;
    // Profiles imported from other launchers, or whose download was cut short,
    // have no vanilla files yet. Install them here instead of failing with
    // "version is not installed"; the status line goes to the game console.
    let version_json = paths.version_json(&instance.game_version);
    let version_jar = paths.version_jar(&instance.game_version);
    if !version_json.is_file() || !version_jar.is_file() {
        let _ = logs.send(LogLine {
            instance_id: instance.id.clone(),
            stream: "launcher".into(),
            line: format!(
                "WinModing: Minecraft {} не установлен — скачиваю…",
                instance.game_version
            ),
        });
        let report =
            install::install_vanilla(http, paths, &instance.game_version, |_progress| {}).await?;
        let _ = cache
            .mark_version_installed(
                &report.version_id,
                "release",
                &paths.version_json(&report.version_id).display().to_string(),
            )
            .await;
        let _ = logs.send(LogLine {
            instance_id: instance.id.clone(),
            stream: "launcher".into(),
            line: format!("WinModing: Minecraft {} установлен", instance.game_version),
        });
    }
    let document = loader::resolve_document(
        http,
        paths,
        &paths.instance_dir(&instance.id),
        &instance.game_version,
        instance.loader,
        instance.loader_version.as_deref(),
    )
    .await?;
    let host = args::HostEnv::current();
    install::ensure_libraries(http, paths, &document, &host).await?;
    let (mut classpath, native_jars, missing) =
        install::collect_existing_library_paths(paths, &document, &host)?;
    let client_jar = paths.version_jar(&instance.game_version);
    if !client_jar.exists() {
        return Err(LauncherError::MissingAssets {
            detail: format!("client jar for {} is missing", instance.game_version),
        });
    }
    if !missing.is_empty() {
        return Err(LauncherError::MissingAssets {
            detail: format!(
                "{} libraries are missing, including {}",
                missing.len(),
                missing[0]
            ),
        });
    }
    classpath.push(client_jar);

    let total = tokio::task::spawn_blocking(total_memory_mb)
        .await
        .map_err(|err| LauncherError::Message(err.to_string()))?;
    let heap = plan_heap(total, requested_xmx_mb)?;
    let java_major = instance
        .java_major
        .or_else(|| {
            document
                .java_version
                .as_ref()
                .map(|java| java.major_version)
        })
        .unwrap_or(21);
    let runtimes = java::detect_java_runtimes().await?;
    let mut runtime = java::select_runtime(&runtimes, java_major);
    if runtime.is_err() {
        // Managed JRE extracted from Adoptium nests one level deep (jdk-21.x+jre/).
        if let Some(managed) = java::find_java(&paths.java_home(java_major)) {
            runtime = Ok(crate::domain::JavaRuntime {
                path: managed.display().to_string(),
                major: java_major,
                version_line: format!("managed Java {java_major}"),
                source: "runtime".into(),
            });
        }
    }
    let runtime = match runtime {
        Ok(runtime) => runtime,
        Err(_) => {
            // Auto-download the missing runtime instead of failing the launch.
            log::info!("Java {java_major} missing — auto-installing Adoptium JRE");
            java::install_adoptium(http, paths, java_major).await?
        }
    };
    let java_path = prefer_hidden_java(&runtime.path);
    let launch_id = uuid::Uuid::new_v4().simple().to_string();
    let instance_root = paths.instance_dir(instance_id);
    let natives_dir = natives::fresh_natives_dir(&instance_root, &launch_id);
    // Modern manifests point JVM paths at subdirectories of the natives folder
    // (`${natives_directory}/java`, `/jna`, `/lwjgl`, `/netty`); older ones use the
    // root directly. Populate both so every Minecraft version finds its libraries.
    let java_natives = natives_dir.join("java");
    for sub in ["java", "jna", "lwjgl", "netty"] {
        let sub_dir = natives_dir.join(sub);
        std::fs::create_dir_all(&sub_dir).map_err(|err| crate::error::io_at(&sub_dir, err))?;
    }
    for jar in &native_jars {
        natives::extract_natives(jar, &natives_dir)?;
        natives::extract_natives(jar, &java_natives)?;
    }
    let separator = classpath_separator();
    let classpath_str = classpath
        .iter()
        .map(|path| path.display().to_string())
        .collect::<Vec<_>>()
        .join(separator);
    // Licensed Microsoft accounts are launched the same way as the official
    // Minecraft Launcher (brand, version, clientId and xuid in the command line).
    let official_msa = account.kind == "microsoft";
    let (launcher_name, launcher_version) = if official_msa {
        (
            "minecraft-launcher".to_string(),
            OFFICIAL_LAUNCHER_VERSION.to_string(),
        )
    } else {
        (
            crate::protocol::LAUNCHER_NAME.to_string(),
            crate::protocol::LAUNCHER_VERSION.to_string(),
        )
    };
    let client_id = if official_msa {
        official_client_id(&account.uuid)
    } else {
        String::new()
    };
    let xuid = if official_msa {
        account.xuid.clone().unwrap_or_default()
    } else {
        String::new()
    };
    let tokens = LaunchTokens {
        username: account.username.clone(),
        uuid: account.uuid.clone(),
        access_token: account.access_token.clone(),
        user_type: match account.kind.as_str() {
            "microsoft" => "msa".into(),
            "ely" => "mojang".into(),
            _ => "legacy".into(),
        },
        launcher_name,
        launcher_version,
        client_id,
        xuid,
        version_name: instance.game_version.clone(),
        version_type: document
            .version_type
            .clone()
            .unwrap_or_else(|| "release".into()),
        game_directory: paths.instance_dir(instance_id).display().to_string(),
        assets_root: paths.assets.display().to_string(),
        assets_index: document
            .asset_index
            .as_ref()
            .map(|index| index.id.clone())
            .or(document.assets.clone())
            .unwrap_or_default(),
        natives_directory: natives_dir.display().to_string(),
        classpath: classpath_str,
        library_directory: paths.libraries.display().to_string(),
    };
    let global = crate::settings::load(paths);
    let extra = crate::content::read_options(&paths.instance_dir(instance_id));
    let java_path = extra
        .get("javaPath")
        .and_then(|value| value.as_str())
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| crate::settings::java_path_for(&global, java_major))
        .map(|path| prefer_hidden_java(&path))
        .unwrap_or(java_path);

    let mut flags = memory_flags(heap);
    flags.extend(gc_flags(
        runtime.major,
        select_gc(runtime.major, heap.xmx_mb),
    ));
    if let Some(log_config) = ensure_log_config(http, paths, &document).await {
        flags.push(format!(
            "-Dlog4j.configurationFile={}",
            log_config.display()
        ));
    }
    flags.extend([
        "-XX:+UnlockExperimentalVMOptions".into(),
        "-XX:+UseStringDeduplication".into(),
        "-XX:+AlwaysPreTouch".into(),
        "-Dfile.encoding=UTF-8".into(),
        "-Dlog4j2.formatMsgNoLookups=true".into(),
        "-Dstdout.encoding=UTF-8".into(),
        "-Dstderr.encoding=UTF-8".into(),
        "-Djava.net.preferIPv4Stack=true".into(),
        "-Dlog4j2.disable.jmx=true".into(),
        "-XX:+DisableAttachMechanism".into(),
        "-XX:MaxInlineLevel=15".into(),
        "-XX:-DontCompileHugeMethods".into(),
        "-XX:+PerfDisableSharedMem".into(),
        "-Dsun.rmi.dgc.server.gcInterval=2147483646".into(),
        "-Dsun.rmi.dgc.client.gcInterval=2147483646".into(),
        "-Dfml.ignoreInvalidMinecraftCertificates=true".into(),
        "-Dfml.ignorePatchDiscrepancies=true".into(),
    ]);
    if account.kind == "ely" {
        flags.extend([
            "-Dminecraft.api.env=custom".into(),
            "-Dminecraft.api.auth.host=https://authserver.ely.by".into(),
            "-Dminecraft.api.account.host=https://account.ely.by".into(),
            "-Dminecraft.api.session.host=https://sessionserver.ely.by".into(),
            "-Dminecraft.api.services.host=https://mojang-api.ely.by".into(),
        ]);
    }
    if official_msa {
        // Older version JSONs do not always include these placeholders; add
        // them only when the manifest itself does not already declare them.
        if !args::argument_list_matches(&document.arguments.jvm, &host, |text| {
            text.starts_with("-Dminecraft.launcher.brand=")
        }) {
            flags.push(format!(
                "-Dminecraft.launcher.brand={}",
                tokens.launcher_name
            ));
        }
        if !args::argument_list_matches(&document.arguments.jvm, &host, |text| {
            text.starts_with("-Dminecraft.launcher.version=")
        }) {
            flags.push(format!(
                "-Dminecraft.launcher.version={}",
                tokens.launcher_version
            ));
        }
    }
    let extra_jvm = extra
        .get("extraLaunchArgs")
        .and_then(|value| value.as_array())
        .cloned()
        .unwrap_or_default();
    if extra_jvm.is_empty() {
        flags.extend(global.extra_launch_args.iter().cloned());
    } else {
        flags.extend(
            extra_jvm
                .iter()
                .filter_map(|value| value.as_str().map(str::to_string)),
        );
    }
    let mut extra_game = server
        .as_deref()
        .map(|address| args::server_launch_args(&instance.game_version, address))
        .unwrap_or_default();
    extra_game.extend(
        world
            .as_deref()
            .map(|name| args::world_launch_args(&instance.game_version, name))
            .unwrap_or_default(),
    );
    // The official launcher always passes `--userType` itself (modern version
    // manifests no longer list `${user_type}`), plus `--clientId`/`--xuid` for
    // licensed accounts. Add whatever the manifest is missing.
    let manifest_emits =
        |flag: &str| args::argument_list_emits(&document.arguments.game, &host, flag);
    if !manifest_emits("--userType") {
        extra_game.push("--userType".into());
        extra_game.push(tokens.user_type.clone());
    }
    if official_msa {
        if !manifest_emits("--clientId") && !tokens.client_id.is_empty() {
            extra_game.push("--clientId".into());
            extra_game.push(tokens.client_id.clone());
        }
        if !manifest_emits("--xuid") && !tokens.xuid.is_empty() {
            extra_game.push("--xuid".into());
            extra_game.push(tokens.xuid.clone());
        }
    }
    let mut plan = assemble_command(&java_path, &document, &host, &tokens, flags, &extra_game)?;
    let env_from_instance = extra
        .get("customEnvVars")
        .and_then(|value| value.as_array());
    if let Some(rows) = env_from_instance {
        for row in rows {
            if let Some(pair) = row.as_array() {
                if pair.len() >= 2 {
                    plan.env_vars.push((
                        pair[0].as_str().unwrap_or_default().to_string(),
                        pair[1].as_str().unwrap_or_default().to_string(),
                    ));
                }
            }
        }
    } else {
        plan.env_vars.extend(global.custom_env_vars.clone());
    }
    let fullscreen = extra
        .get("forceFullscreen")
        .and_then(|value| value.as_bool())
        .unwrap_or(global.force_fullscreen);
    let resolution = extra
        .get("gameResolution")
        .and_then(|value| value.as_array())
        .and_then(|row| Some((json_u32(row.first()?)?, json_u32(row.get(1)?)?)))
        .unwrap_or((global.game_resolution[0], global.game_resolution[1]));
    write_mc_options(
        &instance_root,
        fullscreen,
        resolution,
        &global.screenshot_key,
        &instance.game_version,
        options_data_version(paths, &instance.game_version),
    );
    let hooks = extra.get("hooks").cloned().unwrap_or(serde_json::json!({}));
    let pre = hooks
        .get("pre_launch")
        .or_else(|| hooks.get("preLaunch"))
        .and_then(|value| value.as_str())
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or(global.hooks.pre_launch.clone());
    if let Some(pre) = pre {
        run_hook(&pre, &instance_root)?;
    }
    if let Some(wrapper) = hooks
        .get("wrapper")
        .and_then(|value| value.as_str())
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or(global.hooks.wrapper.clone())
    {
        let mut parts = wrapper.split_whitespace();
        if let Some(program) = parts.next() {
            let mut wrapped = vec![plan.java_path.clone()];
            wrapped.extend(plan.args.clone());
            let prefix: Vec<String> = parts.map(str::to_string).collect();
            plan.java_path = program.to_string();
            plan.args = prefix.into_iter().chain(wrapped).collect();
        }
    }
    let safe_args: Vec<String> = plan
        .args
        .iter()
        .map(|arg| {
            if arg == &tokens.access_token {
                "<redacted-access-token>".to_string()
            } else {
                arg.clone()
            }
        })
        .collect();
    let dump = format!(
        "{}\n{}\nclasspath={}\nnatives={}\n",
        plan.java_path,
        safe_args.join("\n"),
        tokens.classpath,
        tokens.natives_directory
    );
    let dump_path = instance_root.join("winmoding-last-launch.txt");
    let _ = tokio::fs::write(&dump_path, dump).await;
    let pid = spawn_game(
        games,
        instance_id,
        &launch_id,
        &account.id,
        &account.username,
        &plan,
        logs,
    )
    .await?;
    tokio::time::sleep(std::time::Duration::from_millis(2800)).await;
    if let Some(exit) = games.poll_exit(instance_id, &launch_id) {
        games.finish_launch(instance_id, &launch_id);
        let _ = std::fs::remove_dir_all(&natives_dir);
        if exit.stopped {
            return Err(LauncherError::Message(
                "Minecraft was stopped during startup".into(),
            ));
        }
        let excerpt = crate::logs::crash_excerpt(paths, instance_id);
        return Err(LauncherError::Message(format!(
            "Minecraft exited immediately (code {}). {excerpt}",
            exit.code
        )));
    }
    Ok(LaunchReceipt {
        pid,
        java_path,
        xmx_mb: heap.xmx_mb,
        launch_id,
        account_id: account.id.clone(),
        username: account.username.clone(),
    })
}

/// Version reported in `-Dminecraft.launcher.version` for licensed accounts.
const OFFICIAL_LAUNCHER_VERSION: &str = "3.11.30";

/// Official-launcher style `--clientId` value (base64 of a dashed UUID).
fn official_client_id(uuid: &str) -> String {
    use base64::Engine;
    let dashed = crate::auth::dashed_uuid(uuid.trim());
    base64::engine::general_purpose::STANDARD.encode(dashed.as_bytes())
}

fn json_u32(value: &serde_json::Value) -> Option<u32> {
    value
        .as_u64()
        .map(|item| item as u32)
        .or_else(|| value.as_f64().map(|item| item as u32))
        .or_else(|| value.as_str()?.parse().ok())
}

fn write_mc_option_line(body: &mut String, key: &str, value: &str) {
    let prefix = format!("{key}:");
    if let Some(index) = body.lines().position(|line| line.starts_with(&prefix)) {
        let mut lines: Vec<String> = body.lines().map(str::to_string).collect();
        lines[index] = format!("{key}:{value}");
        *body = lines.join("\n");
        if !body.ends_with('\n') {
            body.push('\n');
        }
    } else {
        if !body.is_empty() && !body.ends_with('\n') {
            body.push('\n');
        }
        body.push_str(&format!("{key}:{value}\n"));
    }
}

fn version_at_least(game_version: &str, min_major: u32, min_minor: u32, min_patch: u32) -> bool {
    let mut parts = game_version.split(|ch: char| !ch.is_ascii_digit());
    let major = parts
        .next()
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(0);
    let minor = parts
        .next()
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(0);
    let patch = parts
        .next()
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(0);
    (major, minor, patch) >= (min_major, min_minor, min_patch)
}

/// Value for `key_key.screenshot` in the format the instance's options.txt uses:
/// Minecraft 1.13+ stores named keys (`key.keyboard.f2`), older releases store
/// legacy LWJGL2 numeric codes (59..=68, 87, 88).
fn screenshot_binding_value(body: &str, key: &str, game_version: &str) -> String {
    let key = key.trim().to_ascii_uppercase();
    let n: u32 = key
        .strip_prefix('F')
        .and_then(|value| value.parse::<u32>().ok())
        .filter(|value| (1..=12).contains(value))
        .unwrap_or(2);
    let existing = body
        .lines()
        .find_map(|line| line.strip_prefix("key_key.screenshot:"))
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let named_format = match existing {
        Some(value) if value.starts_with("key.") => true,
        Some(value) if value.chars().all(|ch| ch.is_ascii_digit()) => false,
        _ => {
            body.lines().any(|line| {
                line.split_once(':').is_some_and(|(name, value)| {
                    name.starts_with("key_")
                        && (value.trim().starts_with("key.")
                            || value.trim().starts_with("key.mouse."))
                })
            }) || version_at_least(game_version, 1, 13, 0)
        }
    };
    if named_format {
        format!("key.keyboard.f{n}")
    } else if n <= 10 {
        (58 + n).to_string()
    } else if n == 11 {
        "87".to_string()
    } else {
        "88".to_string()
    }
}

/// `world_version` (data version) of the client jar, e.g. 4671 for 1.21.11.
fn parse_world_version(version_json: &str) -> Option<u32> {
    let value: serde_json::Value = serde_json::from_str(version_json).ok()?;
    [
        "world_version",
        "worldVersion",
        "data_version",
        "dataVersion",
    ]
    .iter()
    .find_map(|key| value.get(*key).and_then(|item| item.as_u64()))
    .and_then(|item| u32::try_from(item).ok())
}

fn options_data_version(paths: &AppPaths, game_version: &str) -> Option<u32> {
    use std::io::Read;
    let jar = paths.version_jar(game_version);
    let file = std::fs::File::open(&jar).ok()?;
    let mut archive = zip::ZipArchive::new(file).ok()?;
    let mut entry = archive.by_name("version.json").ok()?;
    let mut text = String::new();
    entry.read_to_string(&mut text).ok()?;
    parse_world_version(&text)
}

fn write_mc_options(
    root: &std::path::Path,
    fullscreen: bool,
    resolution: (u32, u32),
    screenshot_key: &str,
    game_version: &str,
    data_version: Option<u32>,
) {
    let path = root.join("options.txt");
    let mut body = std::fs::read_to_string(&path).unwrap_or_default();
    let supports_versions = version_at_least(game_version, 1, 13, 0);
    // A fresh instance (or one whose settings came from another profile) has no
    // `version:` line. Minecraft 1.13+ runs the options DataFixer before reading
    // any value: without the current `version:` header the game treats the file
    // as pre-1.13, runs OptionsKeyLwjgl3Fix, which parses modern key names such
    // as `key.keyboard.f2` as integers -> NumberFormatException -> "Failed to
    // load options" -> black screen. Write the data version first, like the game.
    let has_version = |body: &str| {
        body.lines()
            .any(|line| line.trim_start().starts_with("version:"))
    };
    if supports_versions && !has_version(&body) {
        if let Some(version) = data_version {
            let header = format!("version:{version}\n");
            body = if body.trim().is_empty() {
                header
            } else {
                format!("{header}{body}")
            };
        }
    }
    write_mc_option_line(
        &mut body,
        "fullscreen",
        if fullscreen { "true" } else { "false" },
    );
    write_mc_option_line(&mut body, "overrideWidth", &resolution.0.to_string());
    write_mc_option_line(&mut body, "overrideHeight", &resolution.1.to_string());
    // Never leave a key name in a file without a version header: the old
    // DataFixer would fail to parse it. The client jar always provides the data
    // version, this is only a safety net for unusual installs.
    if has_version(&body) || !supports_versions {
        let screenshot_value = screenshot_binding_value(&body, screenshot_key, game_version);
        write_mc_option_line(&mut body, "key_key.screenshot", &screenshot_value);
    }
    let _ = std::fs::write(path, body);
}

/// Executes the per-instance or global post-exit hook after the game process has ended.
pub(crate) fn run_post_exit_hook(paths: &AppPaths, instance_id: &str) {
    let instance_root = paths.instance_dir(instance_id);
    let global = crate::settings::load(paths);
    let extra = crate::content::read_options(&instance_root);
    let hooks = extra.get("hooks").cloned().unwrap_or(serde_json::json!({}));
    let post = hooks
        .get("post_exit")
        .or_else(|| hooks.get("postExit"))
        .and_then(|value| value.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or(global.hooks.post_exit);
    if let Some(command) = post {
        if let Err(err) = run_hook(&command, &instance_root) {
            log::warn!("post-exit hook failed for {instance_id}: {err}");
        }
    }
}

fn run_hook(command: &str, cwd: &std::path::Path) -> Result<(), LauncherError> {
    let mut child = if cfg!(windows) {
        let mut cmd = std::process::Command::new("cmd");
        cmd.args(["/C", command]);
        cmd
    } else {
        let mut cmd = std::process::Command::new("sh");
        cmd.args(["-c", command]);
        cmd
    };
    child.current_dir(cwd);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        child.creation_flags(0x0800_0000);
    }
    let status = child
        .status()
        .map_err(|err| crate::error::io_at(cwd, err))?;
    if !status.success() {
        return Err(LauncherError::Message(format!(
            "pre-launch hook failed with {status}"
        )));
    }
    Ok(())
}

fn prefer_hidden_java(path: &str) -> String {
    let current = std::path::PathBuf::from(path);
    let name = current
        .file_name()
        .map(|value| value.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    if name == "java.exe" {
        let candidate = current.with_file_name("javaw.exe");
        if candidate.exists() {
            return candidate.display().to_string();
        }
    }
    path.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("wm-launch-{tag}-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn fresh_options_file_gets_data_version_header() {
        let dir = temp_dir("fresh-options");
        write_mc_options(&dir, false, (854, 480), "F2", "1.21.11", Some(4671));
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        let lines: Vec<&str> = body.lines().collect();
        assert_eq!(lines.first().copied(), Some("version:4671"), "{body}");
        assert!(body.contains("fullscreen:false"), "{body}");
        assert!(body.contains("overrideWidth:854"), "{body}");
        assert!(body.contains("overrideHeight:480"), "{body}");
        assert!(
            body.contains("key_key.screenshot:key.keyboard.f2"),
            "{body}"
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn stub_options_without_version_is_repaired_before_keybind_is_added() {
        let dir = temp_dir("stub-options");
        std::fs::write(dir.join("options.txt"), "lang:en_us\n").unwrap();
        write_mc_options(&dir, true, (1280, 720), "F5", "1.21.11", Some(4671));
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        let lines: Vec<&str> = body.lines().collect();
        assert_eq!(lines.first().copied(), Some("version:4671"), "{body}");
        assert!(body.contains("lang:en_us"), "{body}");
        assert!(body.contains("fullscreen:true"), "{body}");
        assert!(
            body.contains("key_key.screenshot:key.keyboard.f5"),
            "{body}"
        );
        assert_eq!(body.matches("version:").count(), 1, "{body}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn existing_options_keep_their_own_version_and_are_updated_in_place() {
        let dir = temp_dir("existing-options");
        std::fs::write(
            dir.join("options.txt"),
            "version:4671\nlang:ru_ru\nfullscreen:false\nkey_key.screenshot:key.keyboard.f2\n",
        )
        .unwrap();
        write_mc_options(&dir, false, (1920, 1080), "F9", "1.21.11", Some(9999));
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(body.contains("version:4671"), "{body}");
        assert!(!body.contains("version:9999"), "{body}");
        assert!(body.contains("lang:ru_ru"), "{body}");
        assert!(body.contains("overrideWidth:1920"), "{body}");
        assert!(
            body.contains("key_key.screenshot:key.keyboard.f9"),
            "{body}"
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn modern_options_without_known_version_never_get_a_named_keybind() {
        let dir = temp_dir("no-version-modern");
        // Simulates a transferred options.txt without `version:` when the jar is unreadable.
        std::fs::write(dir.join("options.txt"), "lang:en_us\n").unwrap();
        write_mc_options(&dir, false, (854, 480), "F2", "1.21.11", None);
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(!body.contains("version:"), "{body}");
        assert!(!body.contains("key_key.screenshot"), "{body}");
        assert!(body.contains("fullscreen:false"), "{body}");
        assert!(body.contains("lang:en_us"), "{body}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn legacy_options_get_numeric_keybind() {
        let dir = temp_dir("legacy-options");
        write_mc_options(&dir, false, (854, 480), "F2", "1.12.2", None);
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(body.contains("key_key.screenshot:60"), "{body}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn legacy_options_never_get_a_version_header() {
        let dir = temp_dir("legacy-no-header");
        write_mc_options(&dir, false, (854, 480), "F3", "1.12.2", Some(1343));
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        assert!(!body.contains("version:"), "{body}");
        assert!(body.contains("key_key.screenshot:61"), "{body}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn old_named_versions_use_named_keybind_when_creating_from_scratch() {
        let dir = temp_dir("named-options");
        write_mc_options(&dir, false, (854, 480), "F2", "1.20.1", Some(3465));
        let body = std::fs::read_to_string(dir.join("options.txt")).unwrap();
        assert_eq!(body.lines().next(), Some("version:3465"), "{body}");
        assert!(
            body.contains("key_key.screenshot:key.keyboard.f2"),
            "{body}"
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn parse_world_version_reads_client_version_json() {
        assert_eq!(
            parse_world_version(r#"{"id":"1.21.11","world_version":4671}"#),
            Some(4671)
        );
        assert_eq!(parse_world_version(r#"{"worldVersion":3465}"#), Some(3465));
        assert_eq!(parse_world_version(r#"{"id":"x"}"#), None);
        assert_eq!(parse_world_version("not json"), None);
    }
}
