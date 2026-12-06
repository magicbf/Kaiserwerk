//! Province-ID raster and map metadata from the game files. Only reads.
use crate::model::{CountryInfo, MapMeta, Province, StateInfo, StrategicRegion};
use crate::script::{parse, parse_color, parse_localisation, Block, Value};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::Path;
use std::time::Instant;

pub struct Raster {
    pub width: u32,
    pub height: u32,
    /// province id per pixel, rows top to bottom
    pub ids: Vec<u16>,
}

fn read(p: &Path) -> String {
    fs::read(p).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default()
}

fn txt_files(dir: &Path) -> Vec<std::path::PathBuf> {
    let mut v: Vec<_> = fs::read_dir(dir)
        .map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "txt")).collect())
        .unwrap_or_default();
    v.sort();
    v
}

pub fn read_definitions(game: &Path) -> (Vec<Province>, Vec<String>) {
    let mut provinces = Vec::new();
    let mut terrains = std::collections::BTreeSet::new();
    for line in read(&game.join("map").join("definition.csv")).lines() {
        let f: Vec<&str> = line.split(';').collect();
        if f.len() < 8 {
            continue;
        }
        let Ok(id) = f[0].parse::<u16>() else { continue };
        if id == 0 {
            continue;
        }
        let kind = match f[4] {
            "sea" => "sea",
            "lake" => "lake",
            _ => "land",
        };
        terrains.insert(f[6].to_string());
        provinces.push(Province {
            id,
            rgb: [f[1].parse().unwrap_or(0), f[2].parse().unwrap_or(0), f[3].parse().unwrap_or(0)],
            kind: kind.into(),
            coastal: f[5] == "true",
            terrain: f[6].to_string(),
            continent: f[7].trim().parse().unwrap_or(0),
            state: 0,
        });
    }
    (provinces, terrains.into_iter().collect())
}

pub fn build_raster(game: &Path, provinces: &[Province]) -> Result<Raster, String> {
    let path = game.join("map").join("provinces.bmp");
    let buf = fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    if buf.len() < 54 || &buf[0..2] != b"BM" {
        return Err("provinces.bmp is not a BMP file".into());
    }
    let u32le = |o: usize| u32::from_le_bytes([buf[o], buf[o + 1], buf[o + 2], buf[o + 3]]);
    let offset = u32le(10) as usize;
    let width = u32le(18) as i32;
    let raw_h = u32le(22) as i32;
    let bpp = u16::from_le_bytes([buf[28], buf[29]]);
    if bpp != 24 {
        return Err(format!("provinces.bmp: expected 24-bit, got {bpp}-bit"));
    }
    let (w, h) = (width as usize, raw_h.unsigned_abs() as usize);
    let top_down = raw_h < 0;
    let stride = (w * 3).div_ceil(4) * 4;
    if buf.len() < offset + stride * h {
        return Err("provinces.bmp is truncated".into());
    }
    // 24-bit colour -> id: a flat table is fastest (16M entries * 2 bytes).
    let mut lut = vec![0u16; 1 << 24];
    for p in provinces {
        lut[((p.rgb[0] as usize) << 16) | ((p.rgb[1] as usize) << 8) | p.rgb[2] as usize] = p.id;
    }
    let mut ids = vec![0u16; w * h];
    for (y, row) in ids.chunks_exact_mut(w).enumerate() {
        let src_row = if top_down { y } else { h - 1 - y };
        let src = &buf[offset + src_row * stride..offset + src_row * stride + w * 3];
        for (x, px) in src.chunks_exact(3).enumerate() {
            row[x] = lut[((px[2] as usize) << 16) | ((px[1] as usize) << 8) | px[0] as usize];
        }
    }
    Ok(Raster { width: w as u32, height: h as u32, ids })
}

fn load_localisation(game: &Path) -> HashMap<String, String> {
    let mut loc = HashMap::new();
    let dir = game.join("localisation").join("english");
    for f in ["state_names_l_english.yml", "countries_l_english.yml"] {
        parse_localisation(&read(&dir.join(f)), &mut loc);
    }
    loc
}

fn num_map(b: Option<&Block>) -> BTreeMap<String, f64> {
    let mut out = BTreeMap::new();
    if let Some(b) = b {
        for e in &b.entries {
            if let (Some(k), Value::Scalar(v)) = (&e.key, &e.value) {
                if !k.chars().all(|c| c.is_ascii_digit()) {
                    if let Ok(n) = v.parse() {
                        out.insert(k.clone(), n);
                    }
                }
            }
        }
    }
    out
}

fn strings(b: Option<&Block>, key: &str) -> Vec<String> {
    b.map(|b| b.get_all(key).filter_map(Value::as_str).map(String::from).collect()).unwrap_or_default()
}

pub fn read_states(game: &Path, loc: &HashMap<String, String>) -> Vec<StateInfo> {
    let mut states = Vec::new();
    for file in txt_files(&game.join("history").join("states")) {
        let root = parse(&read(&file));
        let fname = file.file_name().unwrap_or_default().to_string_lossy().into_owned();
        for sv in root.get_all("state") {
            let Some(s) = sv.as_block() else { continue };
            let Some(id) = s.num("id") else { continue };
            let id = id as u32;
            let hist = s.block("history");
            let loc_key = s.str("name").map(String::from).unwrap_or_else(|| format!("STATE_{id}"));
            let mut vps = Vec::new();
            for v in hist.map(|h| h.get_all("victory_points").collect::<Vec<_>>()).unwrap_or_default() {
                if let Some(b) = v.as_block() {
                    let n: Vec<f64> = b.items().iter().filter_map(|x| x.parse().ok()).collect();
                    for pair in n.chunks_exact(2) {
                        vps.push((pair[0] as u32, pair[1]));
                    }
                }
            }
            let buildings = hist.and_then(|h| h.block("buildings"));
            let mut province_buildings = BTreeMap::new();
            if let Some(b) = buildings {
                for e in &b.entries {
                    if let (Some(k), Value::Block(pb)) = (&e.key, &e.value) {
                        if k.chars().all(|c| c.is_ascii_digit()) {
                            province_buildings.insert(k.clone(), num_map(Some(pb)));
                        }
                    }
                }
            }
            states.push(StateInfo {
                id,
                name: loc.get(&loc_key).cloned().unwrap_or_else(|| loc_key.clone()),
                loc_key,
                file: format!("history/states/{fname}"),
                owner: hist.and_then(|h| h.str("owner")).map(String::from),
                controller: hist.and_then(|h| h.str("controller")).map(String::from),
                cores: strings(hist, "add_core_of"),
                claims: strings(hist, "add_claim_by"),
                manpower: s.num("manpower").unwrap_or(0.0),
                category: s.str("state_category").map(String::from),
                provinces: s.block("provinces").map(|b| b.items().iter().filter_map(|x| x.parse().ok()).collect()).unwrap_or_default(),
                victory_points: vps,
                buildings: num_map(buildings),
                province_buildings,
                resources: num_map(s.block("resources")),
                impassable: s.str("impassable") == Some("yes"),
            });
        }
    }
    states.sort_by_key(|s| s.id);
    states
}

pub fn read_countries(game: &Path, loc: &HashMap<String, String>) -> Vec<CountryInfo> {
    let mut tags: BTreeMap<String, String> = BTreeMap::new();
    for f in txt_files(&game.join("common").join("country_tags")) {
        for e in parse(&read(&f)).entries {
            if let (Some(k), Value::Scalar(v)) = (e.key, e.value) {
                if k.len() == 3 && k.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()) {
                    tags.insert(k, v);
                }
            }
        }
    }
    let mut colors = HashMap::new();
    for e in parse(&read(&game.join("common").join("countries").join("colors.txt"))).entries {
        if let (Some(k), Some(b)) = (&e.key, e.value.as_block()) {
            if let Some(c) = parse_color(b.get("color")) {
                colors.insert(k.clone(), c);
            }
        }
    }
    tags.into_iter()
        .map(|(tag, rel)| {
            let color = colors
                .get(&tag)
                .copied()
                .or_else(|| parse_color(parse(&read(&game.join("common").join(&rel))).get("color")))
                .unwrap_or([128, 128, 128]);
            let name = loc.get(&tag).or_else(|| loc.get(&format!("{tag}_DEF"))).cloned().unwrap_or_else(|| tag.clone());
            CountryInfo { file: Some(format!("common/{rel}")), tag, name, color }
        })
        .collect()
}

fn read_regions(game: &Path) -> Vec<StrategicRegion> {
    let mut out = Vec::new();
    for f in txt_files(&game.join("map").join("strategicregions")) {
        let root = parse(&read(&f));
        for v in root.get_all("strategic_region") {
            let Some(b) = v.as_block() else { continue };
            out.push(StrategicRegion {
                id: b.num("id").unwrap_or(0.0) as u32,
                name: b.str("name").unwrap_or_default().to_string(),
                provinces: b.block("provinces").map(|p| p.items().iter().filter_map(|x| x.parse().ok()).collect()).unwrap_or_default(),
            });
        }
    }
    out.sort_by_key(|r| r.id);
    out
}

fn read_continents(game: &Path) -> Vec<String> {
    parse(&read(&game.join("map").join("continent.txt")))
        .block("continents")
        .map(|b| b.items().iter().map(|s| s.to_string()).collect())
        .unwrap_or_default()
}

pub fn build_map(game: &Path) -> Result<(MapMeta, Raster), String> {
    let t0 = Instant::now();
    let loc = load_localisation(game);
    let (mut provinces, terrains) = read_definitions(game);
    let raster = build_raster(game, &provinces)?;
    let states = read_states(game, &loc);
    let index: HashMap<u16, usize> = provinces.iter().enumerate().map(|(i, p)| (p.id, i)).collect();
    for s in &states {
        for pid in &s.provinces {
            if let Some(&i) = u16::try_from(*pid).ok().and_then(|p| index.get(&p)) {
                provinces[i].state = s.id;
            }
        }
    }
    let meta = MapMeta {
        width: raster.width,
        height: raster.height,
        provinces,
        states,
        countries: read_countries(game, &loc),
        strategic_regions: read_regions(game),
        terrains,
        continents: read_continents(game),
        build_ms: t0.elapsed().as_millis() as u64,
    };
    Ok((meta, raster))
}
