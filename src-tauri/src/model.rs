//! Data contract with the UI. Keep in sync with shared/types.ts.
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GameInstall {
    pub path: String,
    /// steam | gog | msstore | paradox | manual | env
    pub source: String,
    pub raw_version: Option<String>,
    pub version_name: Option<String>,
    pub platform: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DetectResult {
    pub installs: Vec<GameInstall>,
    pub log: Vec<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DlcInfo {
    pub folder: String,
    pub name: String,
    pub steam_id: Option<String>,
    pub category: Option<String>,
    pub affects_checksum: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ModInfo {
    pub name: String,
    pub descriptor: Option<String>,
    pub path: Option<String>,
    pub remote_file_id: Option<String>,
    pub supported_version: Option<String>,
    pub enabled: bool,
    pub position: Option<i64>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Playset {
    pub name: String,
    /// launcher | dlc_load
    pub source: String,
    pub mods: Vec<ModInfo>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
    pub provinces: usize,
    pub states: usize,
    pub focus_trees: usize,
    pub common_folders: usize,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GameInfo {
    pub install: GameInstall,
    pub documents_dir: String,
    pub mod_dir: String,
    pub dlcs: Vec<DlcInfo>,
    pub integrated_dlcs: Vec<String>,
    pub disabled_dlcs: Vec<String>,
    pub local_mods: Vec<ModInfo>,
    pub playset: Option<Playset>,
    pub counts: Counts,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Province {
    pub id: u16,
    pub rgb: [u8; 3],
    /// land | sea | lake
    pub kind: String,
    pub coastal: bool,
    pub terrain: String,
    pub continent: u32,
    pub state: u32,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StateInfo {
    pub id: u32,
    pub name: String,
    pub loc_key: String,
    pub file: String,
    pub owner: Option<String>,
    pub controller: Option<String>,
    pub cores: Vec<String>,
    pub claims: Vec<String>,
    pub manpower: f64,
    pub category: Option<String>,
    pub provinces: Vec<u32>,
    pub victory_points: Vec<(u32, f64)>,
    pub buildings: BTreeMap<String, f64>,
    pub province_buildings: BTreeMap<String, BTreeMap<String, f64>>,
    pub resources: BTreeMap<String, f64>,
    pub impassable: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CountryInfo {
    pub tag: String,
    pub name: String,
    pub color: [u8; 3],
    pub file: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StrategicRegion {
    pub id: u32,
    pub name: String,
    pub provinces: Vec<u32>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct MapMeta {
    pub width: u32,
    pub height: u32,
    pub provinces: Vec<Province>,
    pub states: Vec<StateInfo>,
    pub countries: Vec<CountryInfo>,
    pub strategic_regions: Vec<StrategicRegion>,
    pub terrains: Vec<String>,
    pub continents: Vec<String>,
    pub build_ms: u64,
}
