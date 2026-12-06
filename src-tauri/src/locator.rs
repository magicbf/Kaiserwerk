//! Finds Hearts of Iron IV installs: Steam (every library, any drive), GOG, Microsoft Store /
//! Game Pass, Paradox standalone, then folders the user picked. Only reads.
use crate::model::{DetectResult, GameInstall};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

const APP_ID: &str = "394360";
const FOLDER: &str = "Hearts of Iron IV";

pub fn is_game_dir(dir: &Path) -> bool {
    dir.join("hoi4.exe").is_file() && dir.join("map").join("definition.csv").is_file()
}

pub fn read_install(dir: &Path, source: &str) -> GameInstall {
    let mut raw_version = None;
    let mut version_name = None;
    let mut platform = None;
    if let Ok(txt) = fs::read_to_string(dir.join("launcher-settings.json")) {
        if let Ok(j) = serde_json::from_str::<serde_json::Value>(txt.trim_start_matches('\u{feff}')) {
            raw_version = j["rawVersion"].as_str().map(String::from);
            version_name = j["version"].as_str().map(String::from);
            platform = j["distPlatform"].as_str().map(String::from);
        }
    }
    GameInstall {
        path: dir.to_string_lossy().into_owned(),
        source: source.to_string(),
        raw_version,
        version_name,
        platform,
    }
}

/// Every library path in Steam's libraryfolders.vdf, plus the Steam root itself.
pub fn steam_libraries(steam_root: &Path) -> Vec<PathBuf> {
    let mut libs = vec![steam_root.to_path_buf()];
    for rel in ["steamapps/libraryfolders.vdf", "config/libraryfolders.vdf"] {
        let Ok(txt) = fs::read_to_string(steam_root.join(rel)) else { continue };
        for line in txt.lines() {
            let t = line.trim();
            if let Some(rest) = t.strip_prefix("\"path\"") {
                let v = rest.trim().trim_matches('"').replace("\\\\", "\\");
                let p = PathBuf::from(v);
                if !libs.contains(&p) {
                    libs.push(p);
                }
            }
        }
    }
    libs
}

fn steam_install_dir(lib: &Path) -> PathBuf {
    let manifest = lib.join("steamapps").join(format!("appmanifest_{APP_ID}.acf"));
    if let Ok(acf) = fs::read_to_string(manifest) {
        for line in acf.lines() {
            let t = line.trim();
            if let Some(rest) = t.strip_prefix("\"installdir\"") {
                return lib.join("steamapps").join("common").join(rest.trim().trim_matches('"'));
            }
        }
    }
    lib.join("steamapps").join("common").join(FOLDER)
}

#[cfg(windows)]
fn steam_roots() -> Vec<PathBuf> {
    use winreg::enums::*;
    use winreg::RegKey;
    let mut out = Vec::new();
    if let Ok(k) = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Valve\\Steam") {
        if let Ok(p) = k.get_value::<String, _>("SteamPath") {
            out.push(PathBuf::from(p));
        }
    }
    for sub in ["SOFTWARE\\WOW6432Node\\Valve\\Steam", "SOFTWARE\\Valve\\Steam"] {
        if let Ok(k) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(sub) {
            if let Ok(p) = k.get_value::<String, _>("InstallPath") {
                out.push(PathBuf::from(p));
            }
        }
    }
    out
}

#[cfg(windows)]
fn gog_paths() -> Vec<PathBuf> {
    use winreg::enums::*;
    use winreg::RegKey;
    let mut out = Vec::new();
    for base in ["SOFTWARE\\WOW6432Node\\GOG.com\\Games", "SOFTWARE\\GOG.com\\Games"] {
        let Ok(games) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(base) else { continue };
        for name in games.enum_keys().flatten() {
            let Ok(k) = games.open_subkey(&name) else { continue };
            let game: String = k.get_value("gameName").unwrap_or_default();
            if game.to_lowercase().contains("hearts of iron iv") {
                if let Ok(p) = k.get_value::<String, _>("path") {
                    out.push(PathBuf::from(p));
                }
            }
        }
    }
    out
}

#[cfg(not(windows))]
fn steam_roots() -> Vec<PathBuf> {
    dirs::home_dir().map(|h| vec![h.join(".steam/steam"), h.join(".local/share/Steam")]).unwrap_or_default()
}
#[cfg(not(windows))]
fn gog_paths() -> Vec<PathBuf> {
    Vec::new()
}

fn drives() -> Vec<PathBuf> {
    if cfg!(windows) {
        ('C'..='Z').map(|d| PathBuf::from(format!("{d}:\\"))).filter(|p| p.exists()).collect()
    } else {
        Vec::new()
    }
}

pub fn detect(remembered: &[String]) -> DetectResult {
    let mut log = Vec::new();
    let mut seen = HashSet::new();
    let mut installs = Vec::new();
    let mut add = |dir: PathBuf, source: &str, log: &mut Vec<String>| {
        let key = dir.to_string_lossy().to_lowercase();
        if seen.contains(&key) || !is_game_dir(&dir) {
            return;
        }
        seen.insert(key);
        log.push(format!("found {source}: {}", dir.display()));
        installs.push(read_install(&dir, source));
    };

    if let Ok(p) = std::env::var("KW_GAME_DIR") {
        add(PathBuf::from(p), "env", &mut log);
    }

    for root in steam_roots() {
        log.push(format!("steam root: {}", root.display()));
        for lib in steam_libraries(&root) {
            log.push(format!("steam library: {}", lib.display()));
            add(steam_install_dir(&lib), "steam", &mut log);
        }
    }

    for p in gog_paths() {
        add(p, "gog", &mut log);
    }
    log.push("checked GOG Galaxy registry".into());

    let ds = drives();
    for d in &ds {
        for base in ["XboxGames", "Program Files\\ModifiableWindowsApps"] {
            let Ok(rd) = fs::read_dir(d.join(base)) else { continue };
            for e in rd.flatten() {
                if e.file_name().to_string_lossy().to_lowercase().contains("hearts of iron iv") {
                    add(e.path().join("Content"), "msstore", &mut log);
                    add(e.path(), "msstore", &mut log);
                }
            }
        }
    }
    log.push(format!("checked Xbox app folders on {} drives", ds.len()));

    let mut pf: Vec<PathBuf> = ["ProgramFiles", "ProgramFiles(x86)"].iter().filter_map(|v| std::env::var(v).ok()).map(PathBuf::from).collect();
    if let Some(local) = dirs::data_local_dir() {
        pf.push(local.join("Programs"));
    }
    for p in pf {
        add(p.join("Paradox Interactive").join(FOLDER), "paradox", &mut log);
    }
    log.push("checked Paradox standalone folders".into());

    for r in remembered {
        add(PathBuf::from(r), "manual", &mut log);
    }
    DetectResult { installs, log }
}

/// Documents\Paradox Interactive\Hearts of Iron IV, found through Windows (works with
/// OneDrive-redirected or moved Documents folders).
pub fn hoi4_user_dir() -> PathBuf {
    dirs::document_dir()
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("Documents"))
        .join("Paradox Interactive")
        .join(FOLDER)
}
