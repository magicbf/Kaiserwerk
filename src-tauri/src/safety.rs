//! The one rule that must never break: Kaiserwerk does not write into a game install.
//! Every write in the app goes through `checked_write_path`, which only allows paths inside
//! the user's HOI4 mod folder (Documents\Paradox Interactive\Hearts of Iron IV\mod) and
//! refuses anything inside a known game install.
#![allow(dead_code)] // the writer arrives with the editors

use std::path::{Component, Path, PathBuf};

fn normalize(p: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for c in p.components() {
        match c {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            other => out.push(other.as_os_str()),
        }
    }
    out
}

fn lower(p: &Path) -> String {
    normalize(p).to_string_lossy().replace('/', "\\").to_lowercase()
}

fn is_inside(child: &Path, parent: &Path) -> bool {
    let c = lower(child);
    let p = lower(parent);
    let p = p.trim_end_matches('\\');
    c == p || c.starts_with(&format!("{p}\\"))
}

/// Returns the path if writing there is allowed.
pub fn checked_write_path(target: &Path, mod_root: &Path, game_installs: &[PathBuf]) -> Result<PathBuf, String> {
    for g in game_installs {
        if is_inside(target, g) {
            return Err(format!("Refusing to write inside the game install: {}", target.display()));
        }
    }
    if !is_inside(target, mod_root) {
        return Err(format!("Refusing to write outside the mod folder: {}", target.display()));
    }
    Ok(normalize(target))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_game_folder_and_escapes() {
        let game = PathBuf::from(r"E:\SteamLibrary\steamapps\common\Hearts of Iron IV");
        let mods = PathBuf::from(r"C:\Users\x\Documents\Paradox Interactive\Hearts of Iron IV\mod");
        assert!(checked_write_path(&game.join("map/definition.csv"), &mods, &[game.clone()]).is_err());
        assert!(checked_write_path(&mods.join(r"..\settings.txt"), &mods, &[game.clone()]).is_err());
        assert!(checked_write_path(&mods.join(r"my_mod\history\states\1.txt"), &mods, &[game.clone()]).is_ok());
        assert!(checked_write_path(&mods.join(r"my_mod.mod"), &mods, &[game]).is_ok());
    }
}
