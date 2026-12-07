//! Kaiserwerk core. Commands mirror the dev bridge in devbridge/plugin.ts.
mod gameinfo;
mod loc;
mod locator;
mod map;
mod model;
mod modfs;
mod safety;
mod script;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::ipc::Response;

#[derive(Default)]
struct LocCache(Mutex<HashMap<(String, String), Arc<Vec<loc::LocEntry>>>>);

#[derive(Default)]
struct MapCache(Mutex<HashMap<String, Arc<(model::MapMeta, map::Raster)>>>);

fn game_dir(game: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(game);
    if locator::is_game_dir(&p) {
        Ok(p)
    } else {
        Err(format!("Not a Hearts of Iron IV folder: {game}"))
    }
}

fn cached_map(cache: &MapCache, game: &str) -> Result<Arc<(model::MapMeta, map::Raster)>, String> {
    if let Some(m) = cache.0.lock().unwrap().get(game) {
        return Ok(m.clone());
    }
    let built = Arc::new(map::build_map(&game_dir(game)?)?);
    cache.0.lock().unwrap().insert(game.to_string(), built.clone());
    Ok(built)
}

#[tauri::command]
async fn detect_installs(remembered: Vec<String>) -> model::DetectResult {
    locator::detect(&remembered)
}

#[tauri::command]
fn validate_game_dir(game: String) -> bool {
    locator::is_game_dir(&PathBuf::from(game))
}

#[tauri::command]
async fn game_info(game: String) -> Result<model::GameInfo, String> {
    gameinfo::read_game_info(&game_dir(&game)?)
}

#[tauri::command]
async fn map_meta(game: String, cache: tauri::State<'_, MapCache>) -> Result<model::MapMeta, String> {
    Ok(cached_map(&cache, &game)?.0.clone())
}

/// Raw little-endian u16 province ids, sent as binary (no JSON) for speed.
#[tauri::command]
async fn map_ids(game: String, cache: tauri::State<'_, MapCache>) -> Result<Response, String> {
    let m = cached_map(&cache, &game)?;
    let mut bytes = Vec::with_capacity(m.1.ids.len() * 2);
    for id in &m.1.ids {
        bytes.extend_from_slice(&id.to_le_bytes());
    }
    Ok(Response::new(bytes))
}

#[tauri::command]
async fn mod_create(game: String, name: String, tags: Vec<String>) -> Result<modfs::CreatedMod, String> {
    modfs::create_mod(&game_dir(&game)?, &name, &tags)
}

#[tauri::command]
async fn mod_read_files(game: String, mod_path: String, prefix: String) -> Result<Vec<modfs::ModFile>, String> {
    modfs::read_files(&game_dir(&game)?, &mod_path, &prefix)
}

#[tauri::command]
async fn mod_read_other(mod_path: String) -> Result<Vec<modfs::ModFile>, String> {
    modfs::read_other_mod(&mod_path)
}

#[tauri::command]
async fn mod_write_files(game: String, mod_path: String, files: Vec<modfs::ModFile>, deletes: Vec<String>) -> Result<usize, String> {
    modfs::write_files(&game_dir(&game)?, &mod_path, &files, &deletes)
}

#[tauri::command]
async fn export_files(game: String, files: Vec<modfs::ModFile>) -> Result<String, String> {
    modfs::write_exports(&game_dir(&game)?, &files)
}

#[tauri::command]
async fn game_read_file(game: String, rel: String) -> Result<String, String> {
    modfs::read_game_file(&game_dir(&game)?, &rel)
}

#[tauri::command]
async fn game_read_binary(game: String, rel: String) -> Result<String, String> {
    modfs::read_game_binary(&game_dir(&game)?, &rel)
}

#[tauri::command]
async fn game_list_files(game: String, rel_dir: String) -> Result<Vec<String>, String> {
    modfs::list_game_files(&game_dir(&game)?, &rel_dir)
}

#[tauri::command]
async fn loc_languages(game: String) -> Result<Vec<String>, String> {
    Ok(loc::languages(&game_dir(&game)?))
}

fn loc_entries(cache: &LocCache, game: &str, lang: &str) -> Result<Arc<Vec<loc::LocEntry>>, String> {
    let k = (game.to_string(), lang.to_string());
    if let Some(e) = cache.0.lock().unwrap().get(&k) {
        return Ok(e.clone());
    }
    let e = Arc::new(loc::load(&game_dir(game)?, lang)?);
    cache.0.lock().unwrap().insert(k, e.clone());
    Ok(e)
}

/// Search the game's own localisation for a language (indexed once, then cached).
#[tauri::command]
async fn loc_search(game: String, lang: String, query: String, limit: usize, cache: tauri::State<'_, LocCache>) -> Result<loc::LocSearch, String> {
    Ok(loc::search(&loc_entries(&cache, &game, &lang)?, &query, limit.min(1000)))
}

/// Look up many keys at once (missing keys are left out).
#[tauri::command]
async fn loc_get(game: String, lang: String, keys: Vec<String>, cache: tauri::State<'_, LocCache>) -> Result<HashMap<String, String>, String> {
    Ok(loc::get_many(&loc_entries(&cache, &game, &lang)?, &keys))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(MapCache::default())
        .manage(LocCache::default())
        .invoke_handler(tauri::generate_handler![
            detect_installs,
            validate_game_dir,
            game_info,
            map_meta,
            map_ids,
            mod_create,
            mod_read_files,
            mod_read_other,
            mod_write_files,
            export_files,
            game_read_file,
            game_read_binary,
            game_list_files,
            loc_languages,
            loc_search,
            loc_get
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kaiserwerk");
}

#[cfg(test)]
mod tests {
    /// Runs against a real install when one is found (set KW_GAME_DIR to force a path).
    #[test]
    fn real_install_smoke() {
        let found = crate::locator::detect(&[]);
        let Some(inst) = found.installs.first() else { return };
        let game = std::path::PathBuf::from(&inst.path);
        let info = crate::gameinfo::read_game_info(&game).unwrap();
        assert!(info.counts.provinces > 1000);
        let (meta, raster) = crate::map::build_map(&game).unwrap();
        assert_eq!(raster.ids.len(), (meta.width * meta.height) as usize);
        assert_eq!(raster.ids.iter().filter(|&&i| i == 0).count(), 0, "every pixel maps to a province");
        println!("{} provinces, {} states in {} ms", meta.provinces.len(), meta.states.len(), meta.build_ms);
    }
}
