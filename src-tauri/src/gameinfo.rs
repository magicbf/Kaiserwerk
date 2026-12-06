//! Version, DLCs, mods and the active playset. Only reads.
use crate::locator::{hoi4_user_dir, read_install};
use crate::model::{Counts, DlcInfo, GameInfo, ModInfo, Playset};
use crate::script::parse;
use std::fs;
use std::path::Path;

fn read_lossy(p: &Path) -> Option<String> {
    fs::read(p).ok().map(|b| String::from_utf8_lossy(&b).into_owned())
}

fn subdirs(p: &Path) -> Vec<String> {
    let mut v: Vec<String> = fs::read_dir(p)
        .map(|rd| rd.flatten().filter(|e| e.path().is_dir()).map(|e| e.file_name().to_string_lossy().into_owned()).collect())
        .unwrap_or_default();
    v.sort();
    v
}

fn count_files(p: &Path, ext: &str) -> usize {
    fs::read_dir(p)
        .map(|rd| rd.flatten().filter(|e| e.path().extension().is_some_and(|x| x == ext)).count())
        .unwrap_or(0)
}

pub fn read_dlcs(game: &Path) -> Vec<DlcInfo> {
    let mut out = Vec::new();
    for folder in subdirs(&game.join("dlc")) {
        let dir = game.join("dlc").join(&folder);
        let Some(desc) = fs::read_dir(&dir).ok().and_then(|rd| rd.flatten().find(|e| e.path().extension().is_some_and(|x| x == "dlc"))) else {
            continue;
        };
        let b = parse(&read_lossy(&desc.path()).unwrap_or_default());
        out.push(DlcInfo {
            name: b.str("name").unwrap_or(&folder).to_string(),
            steam_id: b.str("steam_id").map(String::from),
            category: b.str("category").map(String::from),
            affects_checksum: b.str("affects_checksum") == Some("yes"),
            folder,
        });
    }
    out
}

fn read_mod_descriptor(file: &Path, user_dir: &Path) -> Option<ModInfo> {
    let b = parse(&read_lossy(file)?);
    Some(ModInfo {
        name: b.str("name").map(String::from).unwrap_or_else(|| file.file_name().unwrap_or_default().to_string_lossy().into_owned()),
        descriptor: file.strip_prefix(user_dir).ok().map(|p| p.to_string_lossy().replace('\\', "/")),
        path: b.str("path").or(b.str("archive")).map(String::from),
        remote_file_id: b.str("remote_file_id").map(String::from),
        supported_version: b.str("supported_version").map(String::from),
        enabled: false,
        position: None,
    })
}

fn read_launcher_playset(user_dir: &Path) -> Option<Playset> {
    let db = user_dir.join("launcher-v2.sqlite");
    if !db.is_file() {
        return None;
    }
    let conn = rusqlite::Connection::open_with_flags(&db, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).ok()?;
    let (id, name): (String, String) = conn
        .query_row("select id, name from playsets where isActive = 1 and isRemoved = 0 limit 1", [], |r| Ok((r.get(0)?, r.get(1)?)))
        .ok()?;
    let mut st = conn
        .prepare(
            "select m.displayName, m.dirPath, m.steamId, m.requiredVersion, pm.enabled, pm.position
             from playsets_mods pm join mods m on m.id = pm.modId where pm.playsetId = ?1 order by pm.position",
        )
        .ok()?;
    let mods = st
        .query_map([&id], |r| {
            Ok(ModInfo {
                name: r.get::<_, Option<String>>(0)?.unwrap_or_default(),
                descriptor: None,
                path: r.get(1)?,
                remote_file_id: r.get(2)?,
                supported_version: r.get(3)?,
                enabled: r.get::<_, Option<bool>>(4)?.unwrap_or(false),
                position: r.get(5)?,
            })
        })
        .ok()?
        .flatten()
        .collect();
    Some(Playset { name, source: "launcher".into(), mods })
}

fn read_dlc_load_playset(user_dir: &Path, local: &[ModInfo]) -> Option<Playset> {
    let j: serde_json::Value = serde_json::from_str(&read_lossy(&user_dir.join("dlc_load.json"))?).ok()?;
    let mods = j["enabled_mods"]
        .as_array()?
        .iter()
        .filter_map(|v| v.as_str())
        .enumerate()
        .map(|(i, d)| {
            let mut m = local.iter().find(|m| m.descriptor.as_deref() == Some(d)).cloned().unwrap_or(ModInfo {
                name: d.to_string(),
                descriptor: Some(d.to_string()),
                path: None,
                remote_file_id: None,
                supported_version: None,
                enabled: true,
                position: None,
            });
            m.enabled = true;
            m.position = Some(i as i64);
            m
        })
        .collect();
    Some(Playset { name: "Last launch".into(), source: "dlc_load".into(), mods })
}

pub fn read_game_info(game: &Path) -> Result<GameInfo, String> {
    let install = read_install(game, "manual");
    let user_dir = hoi4_user_dir();
    let mod_dir = user_dir.join("mod");
    let mut local_mods: Vec<ModInfo> = fs::read_dir(&mod_dir)
        .map(|rd| {
            rd.flatten()
                .filter(|e| e.path().extension().is_some_and(|x| x == "mod"))
                .filter_map(|e| read_mod_descriptor(&e.path(), &user_dir))
                .collect()
        })
        .unwrap_or_default();
    local_mods.sort_by(|a, b| a.name.cmp(&b.name));

    let disabled_dlcs = read_lossy(&user_dir.join("dlc_load.json"))
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|j| j["disabled_dlcs"].as_array().map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect()))
        .unwrap_or_default();

    let definition = read_lossy(&game.join("map").join("definition.csv")).ok_or("map/definition.csv is missing")?;
    let provinces = definition
        .lines()
        .filter(|l| l.split(';').next().is_some_and(|f| f.parse::<u32>().is_ok_and(|n| n > 0)))
        .count();

    let playset = read_launcher_playset(&user_dir).or_else(|| read_dlc_load_playset(&user_dir, &local_mods));

    Ok(GameInfo {
        install,
        documents_dir: user_dir.to_string_lossy().into_owned(),
        mod_dir: mod_dir.to_string_lossy().into_owned(),
        dlcs: read_dlcs(game),
        integrated_dlcs: subdirs(&game.join("integrated_dlc")),
        disabled_dlcs,
        local_mods,
        playset,
        counts: Counts {
            provinces,
            states: count_files(&game.join("history").join("states"), "txt"),
            focus_trees: count_files(&game.join("common").join("national_focus"), "txt"),
            common_folders: subdirs(&game.join("common")).len(),
        },
    })
}
