use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use futures_util::stream::{FuturesUnordered, StreamExt};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, ACCEPT, USER_AGENT};
use tokio::io::AsyncWriteExt;

use crate::cache::MetadataCache;
use crate::domain::ContentHash;
use crate::error::LauncherError;
use crate::protocol::{env_nonempty, force_https, USER_AGENT as APP_USER_AGENT};

const MAX_ATTEMPTS: u32 = 3;
const API_CACHE_TTL_SECS: i64 = 600;
const SEARCH_CACHE_TTL_SECS: i64 = 90;
const MANIFEST_CACHE_TTL_SECS: i64 = 43_200;
const API_ATTEMPT_TIMEOUT: Duration = Duration::from_secs(10);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(4);
const AUTH_CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const AUTH_REQUEST_TIMEOUT: Duration = Duration::from_secs(90);
const SKIP_CONNECT_SECS: u64 = 10 * 60;
const SKIP_UNAVAILABLE_SECS: u64 = 30 * 60;
/// Millida relays answer on both the .net and .trade domains; racing both and
/// remembering the faster one makes RF catalog + image access resilient.
const MILLIDA_APIS: &[&str] = &["https://api.millida.net/v2", "https://api.millida.trade/v2"];
const MILLIDA_MR: &str = "https://api.millida.net/v2/launcher/mr";
const MILLIDA_CF: &str = "https://api.millida.net/v2/launcher/cf";

#[derive(Clone)]
pub struct HttpPool {
    inner: Arc<RwLock<PoolClients>>,
}

#[derive(Clone)]
struct PoolClients {
    client: reqwest::Client,
    /// Extra clients: SOCKS with remote DNS, then direct. Used when the
    /// first hop (HTTP system proxy) still exits inside a blocked network.
    alts: Vec<reqwest::Client>,
}

impl PoolClients {
    fn all(&self) -> Vec<reqwest::Client> {
        let mut clients = Vec::with_capacity(1 + self.alts.len());
        clients.push(self.client.clone());
        clients.extend(self.alts.iter().cloned());
        clients
    }
}

enum ClientHop {
    /// WinINet / env proxy, same road as the browser (v2rayN, Clash, Hiddify).
    System,
    Proxy(String),
    Direct,
}

impl HttpPool {
    pub fn primary(&self) -> reqwest::Client {
        self.inner
            .read()
            .unwrap_or_else(|err| err.into_inner())
            .client
            .clone()
    }

    pub(crate) fn clients(&self) -> Vec<reqwest::Client> {
        self.inner
            .read()
            .unwrap_or_else(|err| err.into_inner())
            .all()
    }

    pub fn new() -> Result<Self, LauncherError> {
        Self::with_timeouts(CONNECT_TIMEOUT, Duration::from_secs(120))
    }

    /// Longer timeouts + fresh proxy scan for Microsoft / Minecraft auth
    /// (`api.minecraftservices.com` is often blocked on bare RU IPs).
    pub fn for_auth() -> Result<Self, LauncherError> {
        Self::with_timeouts(AUTH_CONNECT_TIMEOUT, AUTH_REQUEST_TIMEOUT)
    }

    fn with_timeouts(connect: Duration, request: Duration) -> Result<Self, LauncherError> {
        let preferred = preferred_proxy_urls();
        let discovered = discover_proxy_urls();
        let mut hops = Vec::new();
        // Settings / env proxy first — user explicitly chose the VPN mixed port.
        for url in &preferred {
            hops.push(ClientHop::Proxy(url.clone()));
        }
        hops.push(ClientHop::System);
        for url in &discovered {
            if preferred.iter().any(|p| p == url) {
                continue;
            }
            hops.push(ClientHop::Proxy(url.clone()));
        }
        // Always keep a direct hop last (TUN mode has no WinINet proxy).
        hops.push(ClientHop::Direct);

        // Build primary client with fallback - if first hop fails, try next
        let mut primary_client = None;
        let mut alts = Vec::new();
        for (idx, hop) in hops.iter().enumerate() {
            match build_client(hop, connect, request) {
                Ok(client) => {
                    if primary_client.is_none() {
                        primary_client = Some(client);
                    } else {
                        alts.push(client);
                    }
                }
                Err(err) => {
                    log::warn!("Failed to build HTTP client for hop {}: {}", idx, err);
                    // Continue to next hop
                }
            }
        }

        let client = primary_client.ok_or_else(|| {
            LauncherError::Message(
                "Failed to create any HTTP client - all proxy hops failed".into(),
            )
        })?;

        log::info!(
            "http pool hops={} (connect={}ms) preferred={} discovered={}",
            1 + alts.len(),
            connect.as_millis(),
            preferred.len(),
            discovered.len()
        );
        Ok(Self {
            inner: Arc::new(RwLock::new(PoolClients { client, alts })),
        })
    }

    fn replace_from(&self, other: &Self) {
        let fresh = other
            .inner
            .read()
            .unwrap_or_else(|err| err.into_inner())
            .clone();
        *self.inner.write().unwrap_or_else(|err| err.into_inner()) = fresh;
    }

    /// Direct trusted HTTPS fetch, bypassing route memory and relay candidates.
    /// Used for small authoritative metadata files where relays serve HTML.
    pub async fn get_text_direct(&self, url: &str) -> Result<String, LauncherError> {
        crate::protocol::assert_trusted_https(url)?;
        self.get_text_once(url, &[]).await
    }

    /// Direct trusted HTTPS fetch without the JSON content-type check (Maven XML).
    pub async fn get_text_raw(&self, url: &str) -> Result<String, LauncherError> {
        crate::protocol::assert_trusted_https(url)?;
        let response = self.send(url, &[]).await?;
        let status = response.status();
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            return Err(LauncherError::Provider {
                provider: host_of(url),
                status: status.as_u16(),
                body: trim_body(&body),
            });
        }
        response
            .text()
            .await
            .map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })
    }

    /// Cloud sync helpers for the statistics endpoint (plain text GET / PUT, e.g. kvdb.io).
    pub async fn cloud_get_text(&self, url: &str) -> Result<String, LauncherError> {
        let response = self.send(url, &[]).await?;
        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })?;
        if !status.is_success() {
            return Err(LauncherError::Message(format!("HTTP {}", status.as_u16())));
        }
        Ok(body)
    }

    pub async fn cloud_put_text(&self, url: &str, body: &str) -> Result<(), LauncherError> {
        let mut last: Option<LauncherError> = None;
        for client in self.clients() {
            match client
                .put(url)
                .header(reqwest::header::CONTENT_TYPE, "text/plain;charset=utf-8")
                .body(body.to_string())
                .send()
                .await
            {
                Ok(response) => {
                    if response.status().is_success() {
                        return Ok(());
                    }
                    last = Some(LauncherError::Message(format!(
                        "HTTP {}",
                        response.status().as_u16()
                    )));
                }
                Err(source) => {
                    last = Some(LauncherError::Network {
                        url: url.to_string(),
                        source,
                    });
                }
            }
        }
        Err(last.unwrap_or_else(|| LauncherError::Message("cloud put failed".into())))
    }

    pub async fn get_text(
        &self,
        url: &str,
        extra_headers: &[(&str, &str)],
    ) -> Result<String, LauncherError> {
        let candidates = usable_candidates(alternate_urls(url, extra_headers));
        if candidates.len() <= 1 {
            return self
                .get_text_once(
                    candidates.first().map(String::as_str).unwrap_or(url),
                    extra_headers,
                )
                .await;
        }
        self.first_catalog_success(candidates, extra_headers).await
    }

    async fn first_catalog_success(
        &self,
        candidates: Vec<String>,
        extra_headers: &[(&str, &str)],
    ) -> Result<String, LauncherError> {
        let (ordered, best) = with_best_route(with_demoted_mirror(candidates));
        let mut skip = 0usize;
        if let Some(route) = best {
            if let Some(preferred) = ordered.first().cloned() {
                let started = Instant::now();
                let probe = tokio::time::timeout(
                    best_probe_timeout(&route),
                    self.get_text_once(&preferred, extra_headers),
                )
                .await;
                match probe {
                    Ok(Ok(body)) => {
                        remember_best_route(&preferred, started.elapsed().as_millis() as u64);
                        return Ok(body);
                    }
                    Ok(Err(err)) => {
                        log::info!("best mirror {} failed: {err}; racing fallbacks", route.base);
                        mark_skip_from_err(&preferred, &err);
                        if is_connect_like(&err) {
                            clear_best_route(&preferred);
                            demote_family_of(&preferred);
                        }
                        skip = 1;
                    }
                    Err(_) => {
                        log::info!("best mirror {} timed out; racing fallbacks", route.base);
                        clear_best_route(&preferred);
                        skip = 1;
                    }
                }
            }
        }
        let headers: Vec<(String, String)> = extra_headers
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect();
        let mut pending = FuturesUnordered::new();
        for candidate in ordered.into_iter().skip(skip) {
            let http = self.clone();
            let headers = headers.clone();
            pending.push(async move {
                let started = Instant::now();
                let refs: Vec<(&str, &str)> = headers
                    .iter()
                    .map(|(name, value)| (name.as_str(), value.as_str()))
                    .collect();
                match http.get_text_once(&candidate, &refs).await {
                    Ok(body) => Ok((candidate, body, started.elapsed().as_millis() as u64)),
                    Err(err) => Err((candidate, err)),
                }
            });
        }
        let mut connect = None;
        let mut other = None;
        while let Some(item) = pending.next().await {
            match item {
                Ok((url, body, ms)) => {
                    remember_best_route(&url, ms);
                    return Ok(body);
                }
                Err((url, err)) => {
                    mark_skip_from_err(&url, &err);
                    if is_connect_like(&err) {
                        connect = Some(err);
                    } else if is_unavailable_mirror(&err) {
                        other.get_or_insert(err);
                    } else {
                        other = Some(err);
                    }
                }
            }
        }
        Err(connect
            .or(other)
            .unwrap_or_else(|| LauncherError::Message("catalog hosts did not answer".into())))
    }

    async fn get_text_once(
        &self,
        url: &str,
        extra_headers: &[(&str, &str)],
    ) -> Result<String, LauncherError> {
        let response = self.send(url, extra_headers).await?;
        let status = response.status();
        if status.as_u16() == 429 {
            return Err(LauncherError::RateLimited {
                provider: host_of(url),
            });
        }
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            return Err(LauncherError::Provider {
                provider: host_of(url),
                status: status.as_u16(),
                body: trim_body(&body),
            });
        }
        let body = response
            .text()
            .await
            .map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })?;
        if !looks_like_json(&body) {
            return Err(LauncherError::Message(format!(
                "non-JSON response from {url}: {}",
                trim_body(&body)
            )));
        }
        Ok(body)
    }

    pub async fn get_json<T: serde::de::DeserializeOwned>(
        &self,
        url: &str,
        extra_headers: &[(&str, &str)],
    ) -> Result<T, LauncherError> {
        let text = self.get_text(url, extra_headers).await?;
        serde_json::from_str(&text).map_err(|err| LauncherError::CorruptVersion {
            reason: format!("invalid JSON from {url}: {err}"),
        })
    }

    /// Fetch a small binary (icon / face) from the fastest available mirror.
    /// The previously best mirror is probed first (with a short timeout), then
    /// all remaining mirrors are raced in parallel; the winner is persisted.
    pub async fn get_bytes(&self, url: &str) -> Result<Vec<u8>, LauncherError> {
        let candidates = with_demoted_mirror(usable_candidates(alternate_urls(url, &[])));
        if candidates.is_empty() {
            return Err(LauncherError::Message(format!("image fetch failed: {url}")));
        }
        let (ordered, best) = with_best_route(candidates);
        let mut last = None;
        let mut skip = 0usize;
        if let Some(route) = best {
            if let Some(preferred) = ordered.first().cloned() {
                let started = Instant::now();
                match tokio::time::timeout(
                    best_probe_timeout(&route),
                    self.get_bytes_once(&preferred),
                )
                .await
                {
                    Ok(Ok(bytes)) => {
                        remember_best_route(&preferred, started.elapsed().as_millis() as u64);
                        return Ok(bytes);
                    }
                    Ok(Err(err)) if err.should_try_mirror() => {
                        log::info!(
                            "best media mirror {} failed: {err}; racing fallbacks",
                            route.base
                        );
                        mark_skip_from_err(&preferred, &err);
                        if is_connect_like(&err) {
                            clear_best_route(&preferred);
                            demote_family_of(&preferred);
                        }
                        skip = 1;
                        last = Some(err);
                    }
                    Ok(Err(err)) => return Err(err),
                    Err(_) => {
                        log::info!(
                            "best media mirror {} timed out; racing fallbacks",
                            route.base
                        );
                        clear_best_route(&preferred);
                        skip = 1;
                    }
                }
            }
        }
        let mut pending = FuturesUnordered::new();
        for candidate in ordered.into_iter().skip(skip) {
            let http = self.clone();
            pending.push(async move {
                let started = Instant::now();
                match http.get_bytes_once(&candidate).await {
                    Ok(bytes) => Ok((candidate, bytes, started.elapsed().as_millis() as u64)),
                    Err(err) => Err((candidate, err)),
                }
            });
        }
        while let Some(item) = pending.next().await {
            match item {
                Ok((url, bytes, ms)) => {
                    remember_best_route(&url, ms);
                    return Ok(bytes);
                }
                Err((url, err)) if err.should_try_mirror() => {
                    mark_skip_from_err(&url, &err);
                    if is_connect_like(&err) {
                        demote_family_of(&url);
                    }
                    last = Some(err);
                }
                Err((_, err)) => last = Some(err),
            }
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("image fetch failed: {url}"))))
    }

    async fn get_bytes_once(&self, url: &str) -> Result<Vec<u8>, LauncherError> {
        let response = self.send(url, &[]).await?;
        let status = response.status();
        if !status.is_success() {
            return Err(LauncherError::Provider {
                provider: host_of(url),
                status: status.as_u16(),
                body: "image fetch failed".into(),
            });
        }
        let bytes = response
            .bytes()
            .await
            .map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })?;
        Ok(bytes.to_vec())
    }

    pub async fn cached_text(
        &self,
        cache: &MetadataCache,
        key: &str,
        url: &str,
        extra_headers: &[(&str, &str)],
    ) -> Result<String, LauncherError> {
        let live_search = url.contains("/search") || url.contains("/mods/search");
        if let Some(hit) = cache.cached_body(key).await? {
            if looks_like_json(&hit) {
                return Ok(hit);
            }
        }
        let body = self.get_text(url, extra_headers).await?;
        if looks_like_json(&body) {
            let ttl = if url.contains("version_manifest") {
                MANIFEST_CACHE_TTL_SECS
            } else if live_search {
                SEARCH_CACHE_TTL_SECS
            } else {
                API_CACHE_TTL_SECS
            };
            cache.store_body(key, &body, ttl).await?;
        }
        Ok(body)
    }

    pub async fn post_form<T: serde::de::DeserializeOwned>(
        &self,
        url: &str,
        form: &[(&str, &str)],
    ) -> Result<T, LauncherError> {
        let value = self.post_form_value(url, form).await?;
        serde_json::from_value(value).map_err(|err| LauncherError::Auth {
            reason: format!("bad JSON from {url}: {err}"),
        })
    }

    /// POST form and parse JSON even when Microsoft returns 4xx (device-code poll).
    /// Sequential hops only — OAuth `device_code` / auth codes are single-use and must
    /// never be POSTed in parallel (AADSTS70000 "already been used").
    pub async fn post_form_value(
        &self,
        url: &str,
        form: &[(&str, &str)],
    ) -> Result<serde_json::Value, LauncherError> {
        let form_owned: Vec<(String, String)> = form
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect();
        let body = PostBody::Form(form_owned);
        let mut last = None;
        for client in self.clients() {
            match dispatch_post(&client, url, &body, true).await {
                Ok(value) => return Ok(value),
                Err(err)
                    if err.should_try_mirror() || matches!(err, LauncherError::Network { .. }) =>
                {
                    last = Some(err);
                }
                Err(err) => return Err(err),
            }
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("POST failed: {url}"))))
    }

    /// POST JSON sequentially across hops because OAuth grants and codes may be single-use.
    pub async fn post_json<T: serde::de::DeserializeOwned>(
        &self,
        url: &str,
        body: &impl serde::Serialize,
    ) -> Result<T, LauncherError> {
        let payload =
            serde_json::to_value(body).map_err(|err| LauncherError::Message(err.to_string()))?;
        let body = PostBody::Json(payload);
        let mut last = None;
        for client in self.clients() {
            match dispatch_post(&client, url, &body, false).await {
                Ok(value) => {
                    return serde_json::from_value(value).map_err(|err| LauncherError::Auth {
                        reason: format!("bad JSON from {url}: {err}"),
                    })
                }
                Err(err)
                    if err.should_try_mirror() || matches!(err, LauncherError::Network { .. }) =>
                {
                    last = Some(err)
                }
                Err(err) => return Err(err),
            }
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("POST failed: {url}"))))
    }

    /// Rebuild clients so a VPN / proxy setting changed after startup is picked up.
    /// The rebuilt clients are installed in place, so every clone of this pool sees them.
    pub fn refresh_proxies(&self) -> Result<Self, LauncherError> {
        let fresh = Self::new()?;
        self.replace_from(&fresh);
        Ok(self.clone())
    }

    /// Fresh auth-friendly pool (longer timeouts) without replacing the shared API pool.
    pub fn refresh_proxies_auth(&self) -> Result<Self, LauncherError> {
        Self::for_auth()
    }

    /// Direct trusted HTTPS download, bypassing relays and route memory.
    pub async fn download_to_direct(&self, url: &str, dest: &Path) -> Result<(), LauncherError> {
        crate::protocol::assert_trusted_https(url)?;
        self.download_to_once(url, dest).await
    }

    pub async fn download_to(&self, url: &str, dest: &Path) -> Result<(), LauncherError> {
        let mut last = None;
        let (ordered, _best) = with_best_route(with_demoted_mirror(usable_candidates(
            alternate_urls(url, &[]),
        )));
        for candidate in ordered {
            let started = Instant::now();
            match self.download_to_once(&candidate, dest).await {
                Ok(()) => {
                    remember_best_route(&candidate, started.elapsed().as_millis() as u64);
                    return Ok(());
                }
                Err(err) if err.should_try_mirror() => {
                    mark_skip_from_err(&candidate, &err);
                    if is_connect_like(&err) {
                        demote_family_of(&candidate);
                    }
                    last = Some(err);
                }
                Err(err) => return Err(err),
            }
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("download failed: {url}"))))
    }

    async fn download_to_once(&self, url: &str, dest: &Path) -> Result<(), LauncherError> {
        if let Some(parent) = dest.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|err| crate::error::io_at(parent, err))?;
        }
        let response = self.get_url(url).await?;
        if !response.status().is_success() {
            let status = response.status().as_u16();
            let body = response.text().await.unwrap_or_default();
            return Err(LauncherError::Provider {
                provider: host_of(url),
                status,
                body: trim_body(&body),
            });
        }
        let partial = partial_path(dest);
        let mut stream = response.bytes_stream();
        let mut file = tokio::fs::File::create(&partial)
            .await
            .map_err(|err| crate::error::io_at(&partial, err))?;
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })?;
            file.write_all(&chunk)
                .await
                .map_err(|err| crate::error::io_at(&partial, err))?;
        }
        file.flush()
            .await
            .map_err(|err| crate::error::io_at(&partial, err))?;
        drop(file);
        tokio::fs::rename(&partial, dest)
            .await
            .map_err(|err| crate::error::io_at(dest, err))?;
        Ok(())
    }

    /// Download `url` into `dest` only after the declared hash matches.
    /// A short read or a transport error is retried. A stable hash mismatch is not.
    pub async fn download_verified(
        &self,
        url: &str,
        dest: &Path,
        expected: &ContentHash,
    ) -> Result<(), LauncherError> {
        if expected.hex.is_empty() {
            return Err(LauncherError::MissingHash {
                url: url.to_string(),
            });
        }
        if dest.exists() && crate::hashutil::verify_file(dest, expected).is_ok() {
            return Ok(());
        }
        if let Some(parent) = dest.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|err| crate::error::io_at(parent, err))?;
        }
        let partial = partial_path(dest);
        let mut last_error = LauncherError::Message("download did not start".into());
        let (ordered, _best) = with_best_route(with_demoted_mirror(usable_candidates(
            alternate_urls(url, &[]),
        )));
        for candidate in ordered {
            for attempt in 1..=MAX_ATTEMPTS {
                let started = Instant::now();
                match self.download_once(&candidate, &partial, expected).await {
                    Ok(()) => {
                        tokio::fs::rename(&partial, dest)
                            .await
                            .map_err(|err| crate::error::io_at(dest, err))?;
                        remember_best_route(&candidate, started.elapsed().as_millis() as u64);
                        return Ok(());
                    }
                    Err(err) if err.is_retryable() && attempt < MAX_ATTEMPTS => {
                        let _ = tokio::fs::remove_file(&partial).await;
                        last_error = err;
                        tokio::time::sleep(Duration::from_millis(200 * u64::from(attempt))).await;
                    }
                    Err(err) if err.should_try_mirror() => {
                        mark_skip_from_err(&candidate, &err);
                        if is_connect_like(&err) {
                            demote_family_of(&candidate);
                        }
                        let _ = tokio::fs::remove_file(&partial).await;
                        last_error = err;
                        break;
                    }
                    Err(err) => {
                        let _ = tokio::fs::remove_file(&partial).await;
                        return Err(err);
                    }
                }
            }
        }
        let _ = tokio::fs::remove_file(&partial).await;
        Err(last_error)
    }

    async fn download_once(
        &self,
        url: &str,
        partial: &Path,
        expected: &ContentHash,
    ) -> Result<(), LauncherError> {
        let response = self.get_url(url).await?;
        let status = response.status();
        if status.as_u16() == 429 {
            return Err(LauncherError::RateLimited {
                provider: host_of(url),
            });
        }
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            return Err(LauncherError::Provider {
                provider: host_of(url),
                status: status.as_u16(),
                body: trim_body(&body),
            });
        }
        let declared = response.content_length();
        let mut stream = response.bytes_stream();
        let mut file = tokio::fs::File::create(partial)
            .await
            .map_err(|err| crate::error::io_at(partial, err))?;
        let mut received = 0u64;
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })?;
            received += chunk.len() as u64;
            file.write_all(&chunk)
                .await
                .map_err(|err| crate::error::io_at(partial, err))?;
        }
        file.flush()
            .await
            .map_err(|err| crate::error::io_at(partial, err))?;
        drop(file);
        if let Some(expected_len) = declared {
            if received != expected_len {
                return Err(LauncherError::NetworkInterrupted {
                    url: url.to_string(),
                    received,
                    expected: expected_len,
                });
            }
        }
        // Hash the completed file from disk instead of buffering the entire download.
        // Large server jars, runtimes and modpacks must not consume equivalent RAM.
        crate::hashutil::verify_file(partial, expected)?;
        Ok(())
    }

    async fn send(
        &self,
        url: &str,
        extra_headers: &[(&str, &str)],
    ) -> Result<reqwest::Response, LauncherError> {
        let clients = self.clients();
        if clients.len() <= 1 {
            return dispatch_get(&clients[0], url, extra_headers).await;
        }
        let headers: Vec<(String, String)> = extra_headers
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect();
        let mut pending = FuturesUnordered::new();
        for client in clients {
            let url = url.to_string();
            let headers = headers.clone();
            pending.push(async move {
                let refs: Vec<(&str, &str)> = headers
                    .iter()
                    .map(|(name, value)| (name.as_str(), value.as_str()))
                    .collect();
                dispatch_get(&client, &url, &refs).await
            });
        }
        let mut last = None;
        let mut fallback_response = None;
        while let Some(item) = pending.next().await {
            match item {
                Ok(response) => {
                    if response.status().is_success() {
                        return Ok(response);
                    }
                    // A blocked hop may answer quickly with 403/451 while another hop
                    // still reaches the host; keep the HTTP response as a fallback only.
                    if fallback_response.is_none() {
                        fallback_response = Some(response);
                    }
                }
                Err(err) => last = Some(err),
            }
        }
        if let Some(response) = fallback_response {
            return Ok(response);
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("request failed: {url}"))))
    }

    async fn get_url(&self, url: &str) -> Result<reqwest::Response, LauncherError> {
        let clients = self.clients();
        if clients.len() <= 1 {
            return clients[0]
                .get(url)
                .send()
                .await
                .map_err(|source| network_err(url, source));
        }
        let mut pending = FuturesUnordered::new();
        for client in clients {
            let url = url.to_string();
            pending.push(async move {
                client
                    .get(&url)
                    .send()
                    .await
                    .map_err(|source| network_err(&url, source))
            });
        }
        let mut last = None;
        let mut fallback_response = None;
        while let Some(item) = pending.next().await {
            match item {
                Ok(response) => {
                    if response.status().is_success() {
                        return Ok(response);
                    }
                    if fallback_response.is_none() {
                        fallback_response = Some(response);
                    }
                }
                Err(err) => last = Some(err),
            }
        }
        if let Some(response) = fallback_response {
            return Ok(response);
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("request failed: {url}"))))
    }

    async fn read_json<T: serde::de::DeserializeOwned>(
        &self,
        url: &str,
        response: reqwest::Response,
    ) -> Result<T, LauncherError> {
        let status = response.status();
        if !status.is_success() {
            let body = response.text().await.unwrap_or_default();
            return Err(LauncherError::Auth {
                reason: format!("HTTP {} from {url}: {}", status.as_u16(), trim_body(&body)),
            });
        }
        response
            .json()
            .await
            .map_err(|source| LauncherError::Network {
                url: url.to_string(),
                source,
            })
    }

    /// POST over every proxy hop in parallel; first usable JSON wins.
    /// `allow_error_body` keeps Microsoft device-code 4xx JSON (authorization_pending).
    async fn post_across_hops(
        &self,
        url: &str,
        body: PostBody,
        allow_error_body: bool,
    ) -> Result<serde_json::Value, LauncherError> {
        let clients = self.clients();
        if clients.len() <= 1 {
            return dispatch_post(&clients[0], url, &body, allow_error_body).await;
        }
        let mut pending = FuturesUnordered::new();
        for client in clients {
            let url = url.to_string();
            let body = body.clone();
            pending
                .push(async move { dispatch_post(&client, &url, &body, allow_error_body).await });
        }
        let mut last = None;
        while let Some(item) = pending.next().await {
            match item {
                Ok(value) => return Ok(value),
                Err(err)
                    if err.should_try_mirror() || matches!(err, LauncherError::Network { .. }) =>
                {
                    last = Some(err);
                }
                Err(err) => {
                    // Keep racing other hops on transient auth HTTP, but surface hard auth errors.
                    if is_auth_hard_fail(&err) {
                        return Err(err);
                    }
                    last = Some(err);
                }
            }
        }
        Err(last.unwrap_or_else(|| LauncherError::Message(format!("POST failed: {url}"))))
    }
}

#[derive(Clone)]
enum PostBody {
    Form(Vec<(String, String)>),
    Json(serde_json::Value),
}

async fn dispatch_post(
    client: &reqwest::Client,
    url: &str,
    body: &PostBody,
    allow_error_body: bool,
) -> Result<serde_json::Value, LauncherError> {
    let request = match body {
        PostBody::Form(form) => client.post(url).form(form),
        PostBody::Json(json) => client.post(url).json(json),
    };
    let response = request
        .send()
        .await
        .map_err(|source| LauncherError::Network {
            url: url.to_string(),
            source,
        })?;
    let status = response.status();
    let text = response
        .text()
        .await
        .map_err(|source| LauncherError::Network {
            url: url.to_string(),
            source,
        })?;
    if !status.is_success() && !allow_error_body {
        return Err(LauncherError::Auth {
            reason: format!("HTTP {} from {url}: {}", status.as_u16(), trim_body(&text)),
        });
    }
    serde_json::from_str(&text).map_err(|err| LauncherError::Auth {
        reason: format!("bad JSON from {url}: {err} ({})", trim_body(&text)),
    })
}

fn is_auth_hard_fail(err: &LauncherError) -> bool {
    match err {
        LauncherError::Auth { reason } => {
            let lower = reason.to_lowercase();
            lower.contains("invalid_grant")
                || lower.contains("access_denied")
                || lower.contains("expired")
                || lower.contains("unauthorized")
        }
        _ => false,
    }
}

fn build_client(
    hop: &ClientHop,
    connect: Duration,
    request: Duration,
) -> Result<reqwest::Client, LauncherError> {
    let mut builder = reqwest::Client::builder()
        .pool_max_idle_per_host(16)
        .pool_idle_timeout(Duration::from_secs(90))
        .tcp_keepalive(Duration::from_secs(20))
        .tcp_nodelay(true)
        .connect_timeout(connect)
        .timeout(request)
        .user_agent(APP_USER_AGENT)
        .gzip(true)
        .http1_only();
    match hop {
        ClientHop::System => {}
        ClientHop::Proxy(url) => {
            let proxy = reqwest::Proxy::all(url).map_err(|source| LauncherError::Network {
                url: url.clone(),
                source,
            })?;
            builder = builder.proxy(proxy);
        }
        ClientHop::Direct => {
            builder = builder.no_proxy();
        }
    }
    builder.build().map_err(|source| LauncherError::Network {
        url: "client-init".into(),
        source,
    })
}

async fn dispatch_get(
    client: &reqwest::Client,
    url: &str,
    extra_headers: &[(&str, &str)],
) -> Result<reqwest::Response, LauncherError> {
    let mut headers = HeaderMap::new();
    if let Ok(value) = HeaderValue::from_str(APP_USER_AGENT) {
        headers.insert(USER_AGENT, value);
    }
    headers.insert(ACCEPT, HeaderValue::from_static("application/json"));
    for (name, value) in extra_headers {
        if let (Ok(header_name), Ok(header_value)) = (
            HeaderName::from_bytes(name.as_bytes()),
            HeaderValue::from_str(value),
        ) {
            headers.insert(header_name, header_value);
        }
    }
    client
        .get(url)
        .headers(headers)
        .timeout(attempt_timeout(url))
        .send()
        .await
        .map_err(|source| network_err(url, source))
}

fn attempt_timeout(url: &str) -> Duration {
    if url.contains("/launcher/dl?") {
        Duration::from_secs(20)
    } else if url.contains("maven-metadata")
        || url.contains("maven.neoforged.net")
        || url.contains("maven.minecraftforge.net")
        || url.contains("files.minecraftforge.net")
        || url.contains("bmclapi2.bangbang93.com/maven")
    {
        Duration::from_secs(35)
    } else {
        API_ATTEMPT_TIMEOUT
    }
}

pub fn partial_path(dest: &Path) -> std::path::PathBuf {
    let mut name = dest
        .file_name()
        .map(|value| value.to_os_string())
        .unwrap_or_else(|| "download".into());
    name.push(".partial");
    dest.with_file_name(name)
}

fn network_err(url: &str, source: reqwest::Error) -> LauncherError {
    let mut detail = source.to_string();
    let mut walk = std::error::Error::source(&source);
    while let Some(inner) = walk {
        let piece = inner.to_string();
        if !detail.contains(&piece) {
            detail.push_str(" -> ");
            detail.push_str(&piece);
        }
        walk = inner.source();
    }
    LauncherError::Message(format!("network request to {url} failed: {detail}"))
}

fn host_of(url: &str) -> String {
    reqwest::Url::parse(url)
        .ok()
        .and_then(|parsed| parsed.host_str().map(|host| host.to_string()))
        .unwrap_or_else(|| "remote".into())
}

fn push_unique(out: &mut Vec<String>, next: String) {
    if !out.iter().any(|item| item == &next) {
        out.push(next);
    }
}

fn looks_like_json(body: &str) -> bool {
    let trimmed = body.trim_start();
    trimmed.starts_with('{') || trimmed.starts_with('[')
}

fn has_curseforge_key(extra_headers: &[(&str, &str)]) -> bool {
    extra_headers
        .iter()
        .any(|(name, value)| name.eq_ignore_ascii_case("x-api-key") && !value.trim().is_empty())
}

fn env_proxy_is_set() -> bool {
    [
        "HTTPS_PROXY",
        "https_proxy",
        "HTTP_PROXY",
        "http_proxy",
        "ALL_PROXY",
        "all_proxy",
    ]
    .iter()
    .any(|name| {
        std::env::var(name)
            .map(|value| !value.trim().is_empty())
            .unwrap_or(false)
    })
}

fn preferred_proxy_urls() -> Vec<String> {
    let mut urls = Vec::new();
    if let Some(custom) = read_settings_proxy() {
        push_unique(&mut urls, prefer_socks5h(&custom));
    }
    for name in [
        "ALL_PROXY",
        "all_proxy",
        "HTTPS_PROXY",
        "https_proxy",
        "HTTP_PROXY",
        "http_proxy",
    ] {
        if let Ok(value) = std::env::var(name) {
            let value = value.trim();
            if !value.is_empty() {
                push_unique(&mut urls, prefer_socks5h(value));
                break;
            }
        }
    }
    urls
}

fn discover_proxy_urls() -> Vec<String> {
    let mut urls = preferred_proxy_urls();

    if let Some(url) = windows_proxy_url() {
        let http = prefer_socks5h(&url);
        if let Some(sibling) = v2ray_socks_sibling(&http) {
            if proxy_listen_open(&sibling) {
                push_unique(&mut urls, sibling);
            }
        }
        push_unique(&mut urls, http);
    }

    // Common mixed/SOCKS ports: v2rayN, Clash/Meta, Hiddify, Nekoray, sing-box.
    for (url, addr) in [
        ("socks5h://127.0.0.1:10808", "127.0.0.1:10808"),
        ("http://127.0.0.1:10809", "127.0.0.1:10809"),
        ("socks5h://127.0.0.1:1080", "127.0.0.1:1080"),
        ("http://127.0.0.1:1080", "127.0.0.1:1080"),
        ("http://127.0.0.1:7890", "127.0.0.1:7890"),
        ("socks5h://127.0.0.1:7891", "127.0.0.1:7891"),
        ("http://127.0.0.1:7897", "127.0.0.1:7897"),
        ("http://127.0.0.1:12334", "127.0.0.1:12334"),
        ("socks5h://127.0.0.1:12334", "127.0.0.1:12334"),
        ("http://127.0.0.1:12335", "127.0.0.1:12335"),
        ("socks5h://127.0.0.1:2080", "127.0.0.1:2080"),
        ("http://127.0.0.1:2080", "127.0.0.1:2080"),
        ("socks5h://127.0.0.1:2081", "127.0.0.1:2081"),
        ("http://127.0.0.1:20171", "127.0.0.1:20171"),
        ("socks5h://127.0.0.1:20170", "127.0.0.1:20170"),
        ("http://127.0.0.1:6152", "127.0.0.1:6152"),
        ("socks5h://127.0.0.1:6153", "127.0.0.1:6153"),
    ] {
        if local_port_open(addr) {
            push_unique(&mut urls, url.to_string());
        }
    }
    urls
}

fn settings_proxy_in(root: &Path) -> Option<String> {
    let body = std::fs::read_to_string(root.join("winmoding.settings.json")).ok()?;
    let value: serde_json::Value = serde_json::from_str(&body).ok()?;
    let raw = value
        .get("networkProxy")
        .or_else(|| value.get("network_proxy"))
        .and_then(|v| v.as_str())?
        .trim();
    if raw.is_empty() {
        return None;
    }
    Some(normalize_proxy_url(raw))
}

fn settings_custom_dir_in(root: &Path) -> Option<PathBuf> {
    let body = std::fs::read_to_string(root.join("winmoding.settings.json")).ok()?;
    let value: serde_json::Value = serde_json::from_str(&body).ok()?;
    value
        .get("customDir")
        .or_else(|| value.get("custom_dir"))
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

fn read_settings_proxy() -> Option<String> {
    let default_root = dirs::data_local_dir()?.join("WinModing");
    let custom_root = settings_custom_dir_in(&default_root);
    if let Some(root) = custom_root.as_deref() {
        if root != default_root.as_path() {
            if let Some(proxy) = settings_proxy_in(root) {
                return Some(proxy);
            }
        }
    }
    settings_proxy_in(&default_root)
}

fn prefer_socks5h(url: &str) -> String {
    if let Some(rest) = url.strip_prefix("socks5://") {
        format!("socks5h://{rest}")
    } else {
        url.to_string()
    }
}

fn v2ray_socks_sibling(http_proxy: &str) -> Option<String> {
    let parsed = reqwest::Url::parse(http_proxy).ok()?;
    let host = parsed.host_str()?;
    match parsed.port() {
        Some(10809) => Some(format!("socks5h://{host}:10808")),
        Some(7890) => Some(format!("socks5h://{host}:7891")),
        _ => None,
    }
}

fn proxy_listen_open(proxy_url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(proxy_url) else {
        return false;
    };
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let Some(port) = parsed.port_or_known_default() else {
        return false;
    };
    local_port_open(&format!("{host}:{port}"))
}

fn local_port_open(addr: &str) -> bool {
    let Ok(addr) = addr.parse::<std::net::SocketAddr>() else {
        return false;
    };
    std::net::TcpStream::connect_timeout(&addr, Duration::from_millis(150)).is_ok()
}

fn windows_proxy_url() -> Option<String> {
    #[cfg(windows)]
    {
        read_windows_proxy_url()
    }
    #[cfg(not(windows))]
    {
        None
    }
}

#[cfg(windows)]
fn read_windows_proxy_url() -> Option<String> {
    let hkcu = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER);
    let key = hkcu
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Internet Settings")
        .ok()?;
    let enabled: u32 = key.get_value("ProxyEnable").ok()?;
    if enabled == 0 {
        return None;
    }
    let server: String = key.get_value("ProxyServer").ok()?;
    parse_windows_proxy_server(&server)
}

pub fn parse_windows_proxy_server(server: &str) -> Option<String> {
    let server = server.trim();
    if server.is_empty() {
        return None;
    }
    if !server.contains('=') {
        return Some(normalize_proxy_url(server));
    }
    let mut https = None;
    let mut http = None;
    let mut socks = None;
    for part in server.split([';', ' ', '\t']) {
        let Some((key, value)) = part.split_once('=') else {
            continue;
        };
        let value = value.trim();
        if value.is_empty() {
            continue;
        }
        match key.trim().to_ascii_lowercase().as_str() {
            "https" => https = Some(value.to_string()),
            "http" => http = Some(value.to_string()),
            "socks" | "socks5" | "socks4" => socks = Some(value.to_string()),
            _ => {}
        }
    }
    if let Some(value) = https.or(http) {
        return Some(normalize_proxy_url(&value));
    }
    socks.map(|value| {
        if value.contains("://") {
            prefer_socks5h(&value)
        } else {
            format!("socks5h://{value}")
        }
    })
}

fn normalize_proxy_url(value: &str) -> String {
    let value = value.trim();
    if value.contains("://") {
        value.to_string()
    } else if value.starts_with("socks") {
        format!("socks5://{value}")
    } else {
        format!("http://{value}")
    }
}

const MODRINTH_API_PREFIXES: &[&str] = &[
    // RF relays: Millida .net and .trade, then official Modrinth and mirrors.
    // (staging-api is not a mirror of production data, so it is intentionally excluded.)
    MILLIDA_MR,
    "https://api.millida.trade/v2/launcher/mr",
    "https://api.modrinth.com",
    "https://mod.mcimirror.top/modrinth",
    "https://modrinth.mirror.sustech.edu.cn",
    "https://modrinth.mirror.sjtu.edu.cn",
    "https://modrinth-mirror.sk1er.club",
    "https://mirror.modrinth.com",
];

// Host/base prefixes; the original path (`/v1/mods/...`) is appended to each,
// so Millida receives `/v2/launcher/cf/v1/mods/...` (the only relayed layout).
const CURSEFORGE_API_PREFIXES: &[&str] = &[
    MILLIDA_CF,
    "https://api.millida.trade/v2/launcher/cf",
    "https://api.curse.tools",
    "https://api.curseforge.com",
    "https://cfproxy.fly.dev",
    "https://mod.mcimirror.top/curseforge",
    // Additional RF-friendly mirrors
    "https://curseforge.mirrors.sustech.edu.cn/api",
    "https://cf.mirrors.sjtug.sjtu.edu.cn",
];

const MODRINTH_CDN_PREFIXES: &[&str] =
    &["https://cdn.modrinth.com", "https://cdn-alt.modrinth.com"];

const MILLIDA_FILE_HOSTS: &[&str] = &[
    "cdn.modrinth.com",
    "edge.forgecdn.net",
    "mediafilez.forgecdn.net",
    "media.forgecdn.net",
    "meta.fabricmc.net",
    "maven.fabricmc.net",
    "meta.quiltmc.org",
    "maven.quiltmc.org",
    "files.minecraftforge.net",
    "maven.minecraftforge.net",
    "maven.neoforged.net",
    "fill.papermc.io",
    "api.adoptium.net",
    "api.azul.com",
    "cdn.azul.com",
    "launchermeta.mojang.com",
    "piston-meta.mojang.com",
    "piston-data.mojang.com",
    "launcher.mojang.com",
    "libraries.minecraft.net",
    "resources.download.minecraft.net",
    "mc-heads.net",
    "crafatar.com",
    "minotar.net",
    "crafthead.net",
    "visage.surgeplay.com",
    "textures.minecraft.net",
    // Additional RF mirrors for file downloads
    "bmclapi2.bangbang93.com",
    "mcapi.sk1er.club",
    "download.mcbbs.net",
    "maven.mcbbs.net",
];

#[derive(Clone, Default, serde::Serialize, serde::Deserialize)]
struct BestRoute {
    /// Base URL of the winning mirror (e.g. `https://api.millida.trade/v2/launcher/mr`).
    #[serde(default)]
    base: String,
    #[serde(default)]
    host: String,
    /// Last successful response time in milliseconds.
    #[serde(default)]
    ms: u64,
    #[serde(default)]
    updated: u64,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
struct NetMemory {
    #[serde(default)]
    sticky: HashMap<String, String>,
    /// Persisted "best mirror" per host family: always tried first on the next launch.
    #[serde(default)]
    best: HashMap<String, BestRoute>,
    #[serde(default)]
    skip_until: HashMap<String, u64>,
}

fn routes_file() -> PathBuf {
    dirs::data_local_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("WinModing")
        .join("net-routes.json")
}

fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|value| value.as_secs())
        .unwrap_or(0)
}

fn net_memory() -> &'static Mutex<NetMemory> {
    static MEMORY: OnceLock<Mutex<NetMemory>> = OnceLock::new();
    MEMORY.get_or_init(|| {
        let loaded = std::fs::read(routes_file())
            .ok()
            .and_then(|body| serde_json::from_slice(&body).ok())
            .unwrap_or_default();
        Mutex::new(loaded)
    })
}

fn save_net_memory(memory: &NetMemory) {
    if let Some(parent) = routes_file().parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(body) = serde_json::to_vec_pretty(memory) {
        let _ = std::fs::write(routes_file(), body);
    }
}

fn demoted_families() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

fn is_millida_proxy_url(url: &str) -> bool {
    reqwest::Url::parse(url)
        .ok()
        .is_some_and(|parsed| crate::protocol::is_millida_relay(&parsed))
}

fn millida_inner_url(url: &str) -> Option<String> {
    let parsed = reqwest::Url::parse(url).ok()?;
    if !parsed.host_str().is_some_and(|host| {
        host.eq_ignore_ascii_case("api.millida.net")
            || host.eq_ignore_ascii_case("api.millida.trade")
    }) {
        return None;
    }
    if !parsed.path().starts_with("/v2/launcher/dl") {
        return None;
    }
    parsed
        .query_pairs()
        .find(|(key, _)| key == "url")
        .map(|(_, value)| value.into_owned())
}

fn millida_file_proxies(url: &str) -> Vec<String> {
    if is_millida_proxy_url(url) {
        return Vec::new();
    }
    let Some(parsed) = reqwest::Url::parse(url).ok() else {
        return Vec::new();
    };
    if parsed.scheme() != "https" {
        return Vec::new();
    }
    let Some(host) = parsed.host_str().map(|value| value.to_ascii_lowercase()) else {
        return Vec::new();
    };
    let allowed = MILLIDA_FILE_HOSTS.iter().any(|item| *item == host)
        || (host == "github.com" && parsed.path().starts_with("/adoptium/"))
        || (host == "objects.githubusercontent.com")
        || (host == "release-assets.githubusercontent.com")
        || (host == "github-releases.githubusercontent.com")
        || (host == "api.github.com")
        || (host == "raw.githubusercontent.com");
    if !allowed {
        return Vec::new();
    }
    let encoded = urlencoding::encode(url);
    MILLIDA_APIS
        .iter()
        .map(|api| format!("{api}/launcher/dl?url={encoded}"))
        .collect()
}

/// Mirror base URL used to match a candidate against the persisted best route.
fn route_base(url: &str) -> String {
    let Ok(parsed) = reqwest::Url::parse(url) else {
        return url.to_string();
    };
    let host = parsed.host_str().unwrap_or("");
    let mut base = format!("{}://{}", parsed.scheme(), host);
    let path = parsed.path();
    for prefix in [
        "/v2/launcher/mr",
        "/v2/launcher/cf",
        "/v2/launcher/dl",
        "/modrinth",
        "/curseforge",
    ] {
        if path == prefix
            || path
                .strip_prefix(prefix)
                .is_some_and(|rest| rest.starts_with('/'))
        {
            base.push_str(prefix);
            break;
        }
    }
    base
}

fn candidate_matches_base(candidate: &str, base: &str) -> bool {
    if base.is_empty() {
        return false;
    }
    candidate == base
        || candidate
            .strip_prefix(base)
            .is_some_and(|rest| rest.starts_with('/') || rest.starts_with('?'))
}

fn host_family(url: &str) -> &'static str {
    let target = millida_inner_url(url);
    let url = target.as_deref().unwrap_or(url);
    if url.contains("cdn.modrinth") || url.contains("cdn-alt.modrinth") {
        "modrinth-cdn"
    } else if url.contains("millida.net/v2/launcher/mr")
        || url.contains("millida.trade/v2/launcher/mr")
        || url.contains("api.modrinth.com")
        || url.contains("staging-api.modrinth.com")
        || url.contains("mcimirror.top/modrinth")
    {
        "modrinth-api"
    } else if url.contains("millida.net/v2/launcher/cf")
        || url.contains("millida.trade/v2/launcher/cf")
        || url.contains("curseforge.com")
        || url.contains("curse.tools")
        || url.contains("cfproxy.fly.dev")
        || url.contains("mcimirror.top/curseforge")
    {
        "curseforge-api"
    } else if url.contains("forgecdn.net") {
        "forgecdn"
    } else if url.contains("fabricmc.")
        || url.contains("quiltmc.")
        || url.contains("minecraftforge.")
        || url.contains("neoforged.")
    {
        "loader"
    } else if url.contains("mojang.com") || url.contains("minecraft.net") {
        "mojang"
    } else if url.contains("adoptium.net") || url.contains("azul.com") {
        "java"
    } else {
        "other"
    }
}

fn demote_family_of(url: &str) {
    if is_millida_proxy_url(url) {
        return;
    }
    if let Ok(mut set) = demoted_families().lock() {
        set.insert(host_family(url).to_string());
    }
}

fn catalog_uses_millida() -> bool {
    net_memory().lock().ok().is_some_and(|memory| {
        memory
            .sticky
            .values()
            .any(|host| host.contains("millida.net") || host.contains("millida.trade"))
            || memory.best.values().any(|route| {
                route.host.contains("millida.net") || route.host.contains("millida.trade")
            })
    })
}

fn with_demoted_mirror(mut candidates: Vec<String>) -> Vec<String> {
    let Some(first) = candidates.first() else {
        return candidates;
    };
    let family = host_family(first);
    let demoted = demoted_families()
        .lock()
        .ok()
        .is_some_and(|set| set.contains(family));
    if !demoted && !catalog_uses_millida() {
        return candidates;
    }
    if let Some(index) = candidates
        .iter()
        .position(|item| is_millida_proxy_url(item))
    {
        let winner = candidates.remove(index);
        candidates.insert(0, winner);
    }
    candidates
}

/// Remember a mirror that just answered successfully: its base URL, host and
/// latency are persisted to `net-routes.json` so the next request (even after
/// a launcher restart) tries it first.
fn remember_best_route(url: &str, ms: u64) {
    let Ok(parsed) = reqwest::Url::parse(url) else {
        return;
    };
    let Some(host) = parsed.host_str().map(str::to_string) else {
        return;
    };
    if let Ok(mut memory) = net_memory().lock() {
        let family = host_family(url).to_string();
        memory.best.insert(
            family.clone(),
            BestRoute {
                base: route_base(url),
                host: host.clone(),
                ms,
                updated: unix_now(),
            },
        );
        memory.sticky.insert(family, host.clone());
        memory.skip_until.remove(&host);
        save_net_memory(&memory);
    }
}

fn clear_best_route(url: &str) {
    let family = host_family(url);
    if let Ok(mut memory) = net_memory().lock() {
        memory.best.remove(family);
        memory.sticky.remove(family);
        save_net_memory(&memory);
    }
}

fn best_route_for(url: &str) -> Option<BestRoute> {
    let family = host_family(url);
    let memory = net_memory().lock().ok()?;
    if let Some(route) = memory.best.get(family) {
        if !route.base.is_empty() {
            return Some(route.clone());
        }
    }
    // Legacy `sticky` (host-only) from older versions.
    memory.sticky.get(family).map(|host| BestRoute {
        base: format!("https://{host}"),
        host: host.clone(),
        ms: 0,
        updated: 0,
    })
}

fn best_probe_timeout(route: &BestRoute) -> Duration {
    if route.ms == 0 {
        Duration::from_secs(3)
    } else {
        Duration::from_millis(route.ms.saturating_mul(4).clamp(1200, 5000))
    }
}

fn with_best_route(mut candidates: Vec<String>) -> (Vec<String>, Option<BestRoute>) {
    let Some(first) = candidates.first() else {
        return (candidates, None);
    };
    let Some(route) = best_route_for(first) else {
        return (candidates, None);
    };
    if let Some(index) = candidates
        .iter()
        .position(|item| candidate_matches_base(item, &route.base))
    {
        let winner = candidates.remove(index);
        candidates.insert(0, winner);
        return (candidates, Some(route));
    }
    (candidates, None)
}

fn is_skipped_host(url: &str) -> bool {
    let host = host_of(url);
    net_memory()
        .lock()
        .ok()
        .and_then(|memory| memory.skip_until.get(&host).copied())
        .is_some_and(|until| until > unix_now())
}

fn mark_skip_from_err(url: &str, err: &LauncherError) {
    let secs = if is_unavailable_mirror(err) {
        SKIP_UNAVAILABLE_SECS
    } else if is_connect_like(err) {
        SKIP_CONNECT_SECS
    } else {
        return;
    };
    let host = host_of(url);
    if host == "remote" || host == "127.0.0.1" || host == "localhost" {
        return;
    }
    if let Ok(mut memory) = net_memory().lock() {
        memory
            .skip_until
            .insert(host, unix_now().saturating_add(secs));
        save_net_memory(&memory);
    }
}

fn usable_candidates(candidates: Vec<String>) -> Vec<String> {
    let live: Vec<String> = candidates
        .iter()
        .filter(|url| !is_skipped_host(url))
        .cloned()
        .collect();
    if live.is_empty() {
        candidates
    } else {
        live
    }
}

fn expand_from_prefixes(url: &str, prefixes: &[&str], extras: &[String]) -> Option<Vec<String>> {
    // Find the longest matching prefix so versioned bases (e.g. `.../v2`) are not
    // stripped when a shorter host-only prefix also exists in the list.
    let prefix = prefixes
        .iter()
        .filter(|prefix| url.starts_with(**prefix))
        .max_by_key(|prefix| prefix.len())?;
    let rest = url.strip_prefix(*prefix)?;
    let mut out = Vec::new();
    for prefix in extras
        .iter()
        .map(String::as_str)
        .chain(prefixes.iter().copied())
    {
        let trimmed = prefix.trim().trim_end_matches('/');
        if trimmed.is_empty() {
            continue;
        }
        push_unique(&mut out, format!("{trimmed}{rest}"));
    }
    if !out.is_empty() {
        // Remove consecutive duplicates while preserving order
        let mut dedup = Vec::new();
        for url in out {
            if !dedup.iter().any(|existing: &String| *existing == url) {
                dedup.push(url);
            }
        }
        Some(dedup)
    } else {
        None
    }
}

fn is_connect_like(err: &LauncherError) -> bool {
    match err {
        LauncherError::Network { .. } | LauncherError::NetworkInterrupted { .. } => true,
        LauncherError::Message(text) => {
            text.contains("network request")
                || text.contains("Connect")
                || text.contains("10054")
                || text.contains("10060")
        }
        _ => false,
    }
}

fn is_unavailable_mirror(err: &LauncherError) -> bool {
    matches!(
        err,
        LauncherError::Provider {
            status: 502 | 503 | 504 | 521 | 522 | 523 | 530,
            ..
        }
    )
}

fn alternate_urls(url: &str, extra_headers: &[(&str, &str)]) -> Vec<String> {
    let url = force_https(url);
    let mut extras = Vec::new();
    if let Some(custom) = env_nonempty("WINMODING_MODRINTH_API") {
        extras.push(custom.trim_end_matches('/').to_string());
    }
    if let Some(expanded) = expand_from_prefixes(&url, MODRINTH_API_PREFIXES, &extras) {
        return expanded;
    }
    extras.clear();
    if let Some(custom) = env_nonempty("WINMODING_CURSEFORGE_API") {
        extras.push(custom.trim_end_matches('/').to_string());
    }
    if let Some(mut expanded) = expand_from_prefixes(&url, CURSEFORGE_API_PREFIXES, &extras) {
        if has_curseforge_key(extra_headers) {
            if let Some(index) = expanded
                .iter()
                .position(|item| item.starts_with("https://api.curseforge.com/v1"))
            {
                let official = expanded.remove(index);
                expanded.insert(0, official);
            }
        }
        return expanded;
    }
    let mut out = vec![url.clone()];
    if let Some(mut expanded) = expand_from_prefixes(&url, MODRINTH_CDN_PREFIXES, &[]) {
        for proxied in millida_file_proxies(&url) {
            push_unique(&mut expanded, proxied);
        }
        return expanded;
    }
    if url.contains("edge.forgecdn.net") {
        push_unique(
            &mut out,
            url.replace("edge.forgecdn.net", "mediafilez.forgecdn.net"),
        );
        push_unique(
            &mut out,
            url.replace("edge.forgecdn.net", "media.forgecdn.net"),
        );
    }
    if url.contains("mediafilez.forgecdn.net") {
        push_unique(
            &mut out,
            url.replace("mediafilez.forgecdn.net", "edge.forgecdn.net"),
        );
        push_unique(
            &mut out,
            url.replace("mediafilez.forgecdn.net", "media.forgecdn.net"),
        );
    }
    if url.contains("media.forgecdn.net") {
        push_unique(
            &mut out,
            url.replace("media.forgecdn.net", "mediafilez.forgecdn.net"),
        );
        push_unique(
            &mut out,
            url.replace("media.forgecdn.net", "edge.forgecdn.net"),
        );
    }
    if url.contains("github.com") || url.contains("githubusercontent.com") {
        // Millida relays first — RU-native, no rate limit, no third-party mirror flakiness.
        for proxied in millida_file_proxies(&url) {
            push_unique(&mut out, proxied);
        }
        push_unique(&mut out, format!("https://ghfast.top/{url}"));
        push_unique(&mut out, format!("https://gh-proxy.com/{url}"));
        push_unique(&mut out, format!("https://gh.api.99988866.xyz/{url}"));
        push_unique(&mut out, format!("https://gh.ddlc.top/{url}"));
        if let Some(rest) = url.strip_prefix("https://github.com") {
            push_unique(&mut out, format!("https://kkgithub.com{rest}"));
            push_unique(&mut out, format!("https://hub.fastgit.xyz{rest}"));
            push_unique(&mut out, format!("https://hub.gitmirror.com{rest}"));
            push_unique(&mut out, format!("https://hub.mirror.red{rest}"));
        }
        if let Some(rest) = url.strip_prefix("https://raw.githubusercontent.com") {
            push_unique(&mut out, format!("https://raw.fastgit.org{rest}"));
            push_unique(&mut out, format!("https://raw.githubmirror.com{rest}"));
            push_unique(&mut out, format!("https://raw.gitmirror.com{rest}"));
        }
        if let Some(rest) = url.strip_prefix("https://objects.githubusercontent.com") {
            push_unique(
                &mut out,
                format!("https://objects.githubusercontent.com{rest}"),
            );
        }
        if let Some(rest) = url.strip_prefix("https://release-assets.githubusercontent.com") {
            push_unique(
                &mut out,
                format!("https://release-assets.githubusercontent.com{rest}"),
            );
        }
    }
    for proxied in millida_file_proxies(&url) {
        push_unique(&mut out, proxied);
    }
    if let Some(rest) = url.strip_prefix("https://libraries.minecraft.net/") {
        push_unique(
            &mut out,
            format!("https://bmclapi2.bangbang93.com/maven/{rest}"),
        );
    }
    // Forge/NeoForge Maven and metadata mirrors (BMCLAPI + NeoForge mirror).
    if let Some(rest) = url.strip_prefix("https://maven.minecraftforge.net/") {
        push_unique(
            &mut out,
            format!("https://bmclapi2.bangbang93.com/maven/{rest}"),
        );
        push_unique(&mut out, format!("https://maven.minecraftforge.net/{rest}"));
    }
    if let Some(rest) = url.strip_prefix("https://files.minecraftforge.net/maven/") {
        push_unique(
            &mut out,
            format!("https://bmclapi2.bangbang93.com/maven/{rest}"),
        );
        push_unique(
            &mut out,
            format!("https://files.minecraftforge.net/net/minecraftforge/forge/{rest}"),
        );
    }
    if let Some(rest) =
        url.strip_prefix("https://files.minecraftforge.net/net/minecraftforge/forge/")
    {
        push_unique(
            &mut out,
            format!("https://bmclapi2.bangbang93.com/maven/net/minecraftforge/forge/{rest}"),
        );
    }
    if let Some(rest) = url.strip_prefix("https://maven.neoforged.net/releases/") {
        push_unique(
            &mut out,
            format!("https://bmclapi2.bangbang93.com/maven/{rest}"),
        );
        push_unique(
            &mut out,
            format!("https://mirror.neoforged.net/releases/{rest}"),
        );
    }
    out
}

fn trim_body(body: &str) -> String {
    let compact = body.trim();
    compact.chars().take(280).collect()
}

/// Run downloads with a shared concurrency ceiling.
pub async fn download_many(
    http: &HttpPool,
    jobs: Vec<DownloadJob>,
    concurrency: usize,
) -> Result<(), LauncherError> {
    let semaphore = std::sync::Arc::new(tokio::sync::Semaphore::new(concurrency.max(1)));
    let mut tasks = Vec::with_capacity(jobs.len());
    for job in jobs {
        let permit = semaphore.clone();
        let client = http.clone();
        tasks.push(tokio::spawn(async move {
            let _ticket = permit
                .acquire_owned()
                .await
                .map_err(|err| LauncherError::Message(err.to_string()))?;
            if let Some(hash) = &job.hash {
                client.download_verified(&job.url, &job.dest, hash).await
            } else {
                client.download_to(&job.url, &job.dest).await
            }
        }));
    }
    for task in tasks {
        match task.await {
            Ok(result) => result?,
            Err(err) => {
                return Err(LauncherError::Message(format!(
                    "download task failed: {err}"
                )))
            }
        }
    }
    Ok(())
}

#[derive(Debug, Clone)]
pub struct DownloadJob {
    pub url: String,
    pub dest: std::path::PathBuf,
    pub hash: Option<ContentHash>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partial_path_appends_suffix() {
        let dest = std::path::PathBuf::from("pack.jar");
        assert_eq!(
            partial_path(&dest)
                .file_name()
                .and_then(|name| name.to_str()),
            Some("pack.jar.partial")
        );
    }

    #[test]
    fn partial_file_renames_to_dest() {
        let dir = std::env::temp_dir().join(format!("winmoding-net-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let dest = dir.join("out.bin");
        let partial = partial_path(&dest);
        std::fs::write(&partial, b"hello").unwrap();
        std::fs::rename(&partial, &dest).unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), b"hello");
        assert!(!partial.exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn curseforge_without_key_tries_public_proxy_first() {
        let url = "https://api.curseforge.com/v1/mods/search?gameId=432";
        let order = alternate_urls(url, &[]);
        assert_eq!(
            order[0], "https://api.millida.net/v2/launcher/cf/v1/mods/search?gameId=432",
            "RF CurseForge relay must receive the relayed /v1 path"
        );
        assert!(order
            .iter()
            .any(|item| item.starts_with("https://api.curse.tools/v1/")));
        assert!(order.iter().any(|item| item.starts_with(url)));
        assert!(order
            .iter()
            .any(|item| item.contains("mod.mcimirror.top/curseforge/v1/")));
        assert!(order
            .iter()
            .any(|item| item.starts_with("https://cfproxy.fly.dev/v1/")));
    }

    #[test]
    fn curseforge_with_key_keeps_official_first() {
        let url = "https://api.curseforge.com/v1/mods/search?gameId=432";
        let order = alternate_urls(url, &[("x-api-key", "secret")]);
        assert_eq!(order[0], url);
        assert!(order
            .iter()
            .any(|item| item.starts_with("https://api.curse.tools/v1/")));
    }

    #[test]
    fn modrinth_picks_official_and_mirrors() {
        let url = "https://api.modrinth.com/v2/search?query=sodium";
        let order = alternate_urls(url, &[]);
        assert_eq!(
            order[0],
            "https://api.millida.net/v2/launcher/mr/v2/search?query=sodium"
        );
        assert!(order.iter().any(|item| item.starts_with(url)));
        assert!(order.iter().any(|item| item
            .starts_with("https://api.millida.trade/v2/launcher/mr/v2/search?query=sodium")));
        assert!(!order
            .iter()
            .any(|item| item.contains("staging-api.modrinth.com")));
        assert!(order
            .iter()
            .any(|item| item.contains("mod.mcimirror.top/modrinth/v2/search")));
    }

    #[test]
    fn best_route_matches_base_prefix() {
        assert_eq!(
            route_base("https://api.millida.trade/v2/launcher/mr/v2/search?query=x"),
            "https://api.millida.trade/v2/launcher/mr"
        );
        assert_eq!(
            route_base("https://api.millida.net/v2/launcher/dl?url=https%3A%2F%2Fcdn.modrinth.com%2Fa.webp"),
            "https://api.millida.net/v2/launcher/dl"
        );
        assert_eq!(
            route_base("https://cdn.modrinth.com/data/x/icon.webp"),
            "https://cdn.modrinth.com"
        );
        assert!(candidate_matches_base(
            "https://api.millida.trade/v2/launcher/mr/v2/project/A",
            "https://api.millida.trade/v2/launcher/mr"
        ));
        assert!(!candidate_matches_base(
            "https://api.millida.trade/v2/launcher/cf/v1/mods",
            "https://api.millida.trade/v2/launcher/mr"
        ));
    }

    #[test]
    fn millida_relays_blocked_files_only() {
        let fabric = "https://meta.fabricmc.net/v2/versions/loader";
        let order = alternate_urls(fabric, &[]);
        assert!(order.iter().any(|item| item.starts_with(fabric)));
        assert!(order
            .iter()
            .any(|item| item.starts_with("https://api.millida.net/v2/launcher/dl?url=")));
        assert!(order
            .iter()
            .any(|item| item.starts_with("https://api.millida.trade/v2/launcher/dl?url=")));
        let session = "https://sessionserver.mojang.com/session/minecraft/profile/x";
        assert_eq!(alternate_urls(session, &[]), vec![session.to_string()]);
        let evil = "https://evil.example/cdn.modrinth.com/x.jar";
        assert_eq!(alternate_urls(evil, &[]), vec![evil.to_string()]);
    }

    #[test]
    fn unavailable_mirror_is_503() {
        let err = LauncherError::Provider {
            provider: "mod.mcimirror.top".into(),
            status: 503,
            body: String::new(),
        };
        assert!(is_unavailable_mirror(&err));
        assert!(!is_connect_like(&err));
    }

    #[test]
    fn modrinth_cdn_has_alt_host() {
        let url = "https://cdn.modrinth.com/data/x/y.jar";
        let order = alternate_urls(url, &[]);
        assert_eq!(order[0], url);
        assert!(order
            .iter()
            .any(|item| item.starts_with("https://cdn-alt.modrinth.com/")));
        assert!(order
            .iter()
            .any(|item| item.contains("api.millida.net/v2/launcher/dl?url=")));
    }

    #[test]
    fn windows_proxy_server_parses_v2ray_and_clash() {
        assert_eq!(
            parse_windows_proxy_server("127.0.0.1:10809").as_deref(),
            Some("http://127.0.0.1:10809")
        );
        assert_eq!(
            parse_windows_proxy_server("http=127.0.0.1:7890;https=127.0.0.1:7890").as_deref(),
            Some("http://127.0.0.1:7890")
        );
        assert_eq!(
            parse_windows_proxy_server("socks=127.0.0.1:10808").as_deref(),
            Some("socks5h://127.0.0.1:10808")
        );
        assert_eq!(parse_windows_proxy_server("").as_deref(), None);
        assert_eq!(
            v2ray_socks_sibling("http://127.0.0.1:10809").as_deref(),
            Some("socks5h://127.0.0.1:10808")
        );
    }

    #[test]
    fn http_pool_builds() {
        HttpPool::new().expect("http client");
    }

    #[test]
    fn skipped_hosts_are_dropped_when_live_remain() {
        let err = LauncherError::Provider {
            provider: "mod.mcimirror.top".into(),
            status: 503,
            body: String::new(),
        };
        mark_skip_from_err("https://mod.mcimirror.top/modrinth/v2/search", &err);
        let kept = usable_candidates(vec![
            "https://mod.mcimirror.top/modrinth/v2/search".into(),
            "https://api.millida.net/v2/launcher/mr/v2/search".into(),
        ]);
        assert_eq!(kept.len(), 1);
        assert!(kept[0].contains("millida.net"));
    }

    #[tokio::test]
    #[ignore = "hits live Modrinth / curse.tools"]
    async fn live_modrinth_and_curse_tools_search() {
        let http = HttpPool::new().expect("http client");
        let modrinth = http
            .get_text(
                "https://api.modrinth.com/v2/search?query=sodium&limit=1",
                &[],
            )
            .await
            .expect("modrinth official search");
        assert!(
            modrinth.contains("hits") || modrinth.contains("project_id"),
            "unexpected modrinth payload"
        );
        let curse = http
            .get_text(
                "https://api.curseforge.com/v1/mods/search?gameId=432&classId=6&pageSize=1&index=0",
                &[],
            )
            .await
            .expect("curse.tools search");
        assert!(
            curse.contains("data") || curse.contains("id"),
            "unexpected curseforge payload"
        );
    }

    #[tokio::test]
    #[ignore = "hits live api.minecraftservices.com (blocked on RU)"]
    async fn live_minecraftservices_via_auth_pool() {
        let http = HttpPool::for_auth().expect("auth http client");
        let result = http
            .get_json::<serde_json::Value>(
                "https://api.minecraftservices.com/entitlements/mcstore",
                &[],
            )
            .await;
        // Must NOT be a connect/network error: RU SNI block must be bypassed
        // by the local SOCKS hop. 401/403 (Provider) means we reached Mojang.
        match result {
            Err(LauncherError::Network { .. }) | Err(LauncherError::NetworkInterrupted { .. }) => {
                panic!("api.minecraftservices.com unreachable through auth hop chain");
            }
            other => {
                println!("minecraftservices responded: {other:?}");
            }
        }
    }
}
