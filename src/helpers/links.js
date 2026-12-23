const CF_SECTIONS = {
  mod: "mc-mods",
  modpack: "modpacks",
  resourcepack: "texture-packs",
  resource_pack: "texture-packs",
  shader: "shaders",
  shaderpack: "shaders",
  datapack: "mc-mods",
};

function isCurseForge(source) {
  return String(source || "").toLowerCase().includes("curse");
}

export function projectUrl(projectType, slug, source) {
  const type = String(projectType || "mod").trim() || "mod";
  const id = String(slug || "").trim();
  if (!id) return "";
  if (isCurseForge(source)) {
    const section = CF_SECTIONS[type.toLowerCase()] || CF_SECTIONS.mod;
    return `https://www.curseforge.com/minecraft/${section}/${id}`;
  }
  return `https://modrinth.com/${type}/${id}`;
}

export function versionUrl(projectType, slug, versionId, source) {
  const base = projectUrl(projectType, slug, source);
  if (!base || !versionId) return base;
  if (isCurseForge(source)) {
    return `${base}/files/${encodeURIComponent(String(versionId))}`;
  }
  return `${base}/version/${versionId}`;
}

export function userUrl(username) {
  const name = String(username || "").trim();
  if (!name) return "";
  return `https://modrinth.com/user/${name}`;
}
