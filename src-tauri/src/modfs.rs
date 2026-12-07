//! Mod folder access. Every write goes through `safety::checked_write_path`, so files can
//! only land inside Documents\Paradox Interactive\Hearts of Iron IV\mod and never inside a
//! game install. Mirrors devbridge/modfs.ts.
use crate::locator::{hoi4_user_dir, read_install};
use crate::safety::checked_write_path;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ModFile {
    /// path relative to the mod folder, forward slashes
    pub path: String,
    pub content: String,
    /// content is base64 (images such as flags)
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub base64: bool,
}

const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

pub fn b64_encode(data: &[u8]) -> String {
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for c in data.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            if i <= c.len() {
                out.push(B64[(n >> (18 - 6 * i) & 63) as usize] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

pub fn b64_decode(s: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(s.len() * 3 / 4);
    let (mut acc, mut bits) = (0u32, 0u32);
    for ch in s.bytes() {
        if ch == b'=' || ch.is_ascii_whitespace() {
            continue;
        }
        let v = B64.iter().position(|&b| b == ch).ok_or("invalid base64")? as u32;
        acc = acc << 6 | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits & 0xff) as u8);
        }
    }
    Ok(out)
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CreatedMod {
    pub path: String,
    pub descriptor: String,
}

pub fn mod_root() -> PathBuf {
    hoi4_user_dir().join("mod")
}

fn guard(target: &Path, game: &Path) -> Result<PathBuf, String> {
    checked_write_path(target, &mod_root(), &[game.to_path_buf()])
}

/// The mod folder must itself live inside the mod root (not the root itself).
fn mod_dir(mod_path: &str, game: &Path) -> Result<PathBuf, String> {
    let p = guard(Path::new(mod_path), game)?;
    if p == crate::safety::normalized(&mod_root()) {
        return Err("Pick a mod folder, not the mod root".into());
    }
    Ok(p)
}

fn rel_ok(rel: &str) -> Result<(), String> {
    if rel.is_empty() || rel.contains("..") || rel.contains(':') || rel.starts_with('/') || rel.starts_with('\\') {
        return Err(format!("Invalid mod file path: {rel}"));
    }
    Ok(())
}

pub fn sanitize_folder(name: &str) -> String {
    let s: String = name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    let s = s.trim_matches('_').to_string();
    if s.is_empty() { "my_mod".into() } else { s }
}

fn quote(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

pub fn descriptor_text(name: &str, version: &str, supported: &str, tags: &[String], path: Option<&str>) -> String {
    let mut t = format!("version=\"{}\"\n", quote(version));
    if !tags.is_empty() {
        t.push_str("tags={\n");
        for tag in tags {
            t.push_str(&format!("\t\"{}\"\n", quote(tag)));
        }
        t.push_str("}\n");
    }
    t.push_str(&format!("name=\"{}\"\nsupported_version=\"{}\"\n", quote(name), quote(supported)));
    if let Some(p) = path {
        t.push_str(&format!("path=\"{}\"\n", quote(p)));
    }
    t
}

fn atomic_write(target: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("{}: {e}", parent.display()))?;
    }
    let tmp = target.with_extension("kwtmp");
    fs::write(&tmp, bytes).map_err(|e| format!("{}: {e}", tmp.display()))?;
    fs::rename(&tmp, target).map_err(|e| format!("{}: {e}", target.display()))
}

pub fn create_mod(game: &Path, name: &str, tags: &[String]) -> Result<CreatedMod, String> {
    let folder = sanitize_folder(name);
    let root = mod_root();
    let dir = root.join(&folder);
    let outer = root.join(format!("{folder}.mod"));
    if dir.exists() || outer.exists() {
        return Err(format!("A mod folder named \"{folder}\" already exists"));
    }
    let raw = read_install(game, "manual").raw_version.unwrap_or_else(|| "1.20.1".into());
    let mut parts: Vec<&str> = raw.split('.').take(2).collect();
    parts.push("*");
    let supported = parts.join(".");
    let fwd = dir.to_string_lossy().replace('\\', "/");
    let inner = descriptor_text(name, "0.1.0", &supported, tags, None);
    let outer_text = descriptor_text(name, "0.1.0", &supported, tags, Some(&fwd));
    atomic_write(&guard(&dir.join("descriptor.mod"), game)?, inner.as_bytes())?;
    atomic_write(&guard(&outer, game)?, outer_text.as_bytes())?;
    Ok(CreatedMod { path: dir.to_string_lossy().into_owned(), descriptor: outer.to_string_lossy().into_owned() })
}

/// Read all text files under `prefix` (relative, "" for the whole mod).
pub fn read_files(game: &Path, mod_path: &str, prefix: &str) -> Result<Vec<ModFile>, String> {
    let dir = mod_dir(mod_path, game)?;
    let start = if prefix.is_empty() { dir.clone() } else { rel_ok(prefix)?; dir.join(prefix) };
    let mut out = Vec::new();
    let mut stack = vec![start];
    while let Some(d) = stack.pop() {
        let Ok(rd) = fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
                continue;
            }
            let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            let binary = ["tga", "dds", "png", "ogg", "mesh", "bmp", "wav"].contains(&ext.as_str());
            if !binary && !["txt", "yml", "mod", "csv", "gui", "gfx", "asset", "json", "sfx", "lua"].contains(&ext.as_str()) {
                continue;
            }
            let bytes = fs::read(&p).map_err(|e| format!("{}: {e}", p.display()))?;
            let rel = p.strip_prefix(&dir).unwrap_or(&p).to_string_lossy().replace('\\', "/");
            let content = if binary { b64_encode(&bytes) } else { String::from_utf8_lossy(&bytes).into_owned() };
            out.push(ModFile { path: rel, content, base64: binary });
        }
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(out)
}

/// Read another mod of the playset (Documents or the Steam Workshop), read only: text files with their text,
/// every other file by name alone. Nothing is ever written there.
pub fn read_other_mod(mod_path: &str) -> Result<Vec<ModFile>, String> {
    let dir = PathBuf::from(mod_path);
    if !dir.is_dir() || !dir.join("descriptor.mod").is_file() {
        return Err("That folder is not a mod".into());
    }
    let mut out = Vec::new();
    let mut stack = vec![dir.clone()];
    while let Some(d) = stack.pop() {
        let Ok(rd) = fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
                continue;
            }
            let ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
            let text = ["txt", "yml", "csv", "gui", "gfx", "asset", "sfx", "lua"].contains(&ext.as_str());
            let rel = p.strip_prefix(&dir).unwrap_or(&p).to_string_lossy().replace('\\', "/");
            let content = if text { fs::read(&p).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default() } else { String::new() };
            out.push(ModFile { path: rel, content, base64: false });
        }
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(out)
}

pub fn write_files(game: &Path, mod_path: &str, files: &[ModFile], deletes: &[String]) -> Result<usize, String> {
    let dir = mod_dir(mod_path, game)?;
    // Check every path first so nothing is written if one is bad.
    let mut targets = Vec::new();
    for f in files {
        rel_ok(&f.path)?;
        let bytes = if f.base64 { b64_decode(&f.content)? } else { f.content.clone().into_bytes() };
        targets.push((guard(&dir.join(&f.path), game)?, bytes));
    }
    let mut dels = Vec::new();
    for d in deletes {
        rel_ok(d)?;
        dels.push(guard(&dir.join(d), game)?);
    }
    for (t, bytes) in &targets {
        atomic_write(t, bytes)?;
    }
    for d in dels {
        if d.is_file() {
            fs::remove_file(&d).map_err(|e| format!("{}: {e}", d.display()))?;
        }
    }
    if files.iter().any(|f| f.path == "descriptor.mod") {
        sync_outer_descriptor(game, &dir)?;
    }
    Ok(targets.len())
}

/// Shared copies of a mod (zip, Workshop files) go to `<mod root>/Kaiserwerk exports/<path>`: inside the mod root, never in a mod folder or the game.
pub fn write_exports(game: &Path, files: &[ModFile]) -> Result<String, String> {
    let base = mod_root().join("Kaiserwerk exports");
    let mut targets = Vec::new();
    for f in files {
        rel_ok(&f.path)?;
        let bytes = if f.base64 { b64_decode(&f.content)? } else { f.content.clone().into_bytes() };
        targets.push((guard(&base.join(&f.path), game)?, bytes));
    }
    for (t, bytes) in &targets {
        atomic_write(t, bytes)?;
    }
    Ok(base.to_string_lossy().into_owned())
}

/// The launcher reads `<mod root>/<folder>.mod`: the mod's descriptor plus a `path` line.
fn sync_outer_descriptor(game: &Path, dir: &Path) -> Result<(), String> {
    let inner = fs::read(dir.join("descriptor.mod")).map_err(|e| e.to_string())?;
    let inner = String::from_utf8_lossy(&inner);
    let mut text: String = inner
        .lines()
        .filter(|l| !l.trim_start().starts_with("path"))
        .map(|l| format!("{l}\n"))
        .collect();
    text.push_str(&format!("path=\"{}\"\n", quote(&dir.to_string_lossy().replace('\\', "/"))));
    let folder = dir.file_name().ok_or("bad mod folder")?.to_string_lossy().into_owned();
    atomic_write(&guard(&mod_root().join(format!("{folder}.mod")), game)?, text.as_bytes())
}

/// Read one file from the game install (read only), for copying vanilla files into a mod.
pub fn read_game_file(game: &Path, rel: &str) -> Result<String, String> {
    rel_ok(rel)?;
    let p = game.join(rel);
    fs::read(&p).map(|b| String::from_utf8_lossy(&b).into_owned()).map_err(|e| format!("{}: {e}", p.display()))
}

/// A game file as base64 (images, sounds), read only.
pub fn read_game_binary(game: &Path, rel: &str) -> Result<String, String> {
    rel_ok(rel)?;
    let p = game.join(rel);
    fs::read(&p).map(|b| b64_encode(&b)).map_err(|e| format!("{}: {e}", p.display()))
}

/// List game files under a folder (relative paths), read only.
pub fn list_game_files(game: &Path, rel_dir: &str) -> Result<Vec<String>, String> {
    rel_ok(rel_dir)?;
    let base = game.join(rel_dir);
    let mut v: Vec<String> = fs::read_dir(&base)
        .map_err(|e| format!("{}: {e}", base.display()))?
        .flatten()
        .filter(|e| e.path().is_file())
        .map(|e| format!("{}/{}", rel_dir.trim_end_matches('/'), e.file_name().to_string_lossy()))
        .collect();
    v.sort();
    Ok(v)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn base64_roundtrip() {
        for n in 0..20usize {
            let data: Vec<u8> = (0..n as u8).map(|i| i.wrapping_mul(37)).collect();
            assert_eq!(b64_decode(&b64_encode(&data)).unwrap(), data);
        }
        assert_eq!(b64_encode(b"Man"), "TWFu");
        assert_eq!(b64_encode(b"Ma"), "TWE=");
    }
    #[test]
    fn descriptor_and_names() {
        assert_eq!(sanitize_folder("Der Große Krieg!"), "der_gro_e_krieg");
        let t = descriptor_text("My \"Mod\"", "0.1.0", "1.20.*", &["Alternative History".into()], Some("C:/x/mod/my"));
        assert!(t.contains("name=\"My \\\"Mod\\\"\""));
        assert!(t.contains("supported_version=\"1.20.*\""));
        assert!(t.contains("path=\"C:/x/mod/my\""));
        assert!(rel_ok("../x").is_err() && rel_ok("C:/x").is_err() && rel_ok("history/states/1.txt").is_ok());
    }
}
