//! Localisation index of the game's own files (read only), searchable by key or text.
//! Mirrors devbridge/loc.ts.
use serde::Serialize;
use std::fs;
use std::path::Path;

#[derive(Serialize, Clone, Debug)]
pub struct LocEntry {
    pub key: String,
    pub value: String,
    /// game-relative path, forward slashes
    pub file: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LocSearch {
    pub total: usize,
    pub entries: Vec<LocEntry>,
}

pub fn languages(game: &Path) -> Vec<String> {
    let mut out: Vec<String> = fs::read_dir(game.join("localisation"))
        .map(|rd| rd.flatten().filter(|e| e.path().is_dir()).map(|e| e.file_name().to_string_lossy().into_owned()).collect())
        .unwrap_or_default();
    out.sort();
    out
}

/// Parse one .yml file into (key, value) pairs; values keep their escapes as written.
pub fn parse_lines(src: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for line in src.lines() {
        let l = line.trim_start_matches('\u{feff}').trim();
        if l.starts_with('#') {
            continue;
        }
        let Some(colon) = l.find(':') else { continue };
        let key = &l[..colon];
        if key.is_empty() || !key.chars().all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c)) {
            continue;
        }
        let rest = &l[colon + 1..];
        let (Some(a), Some(b)) = (rest.find('"'), rest.rfind('"')) else { continue };
        if b > a {
            out.push((key.to_string(), rest[a + 1..b].to_string()));
        }
    }
    out
}

pub fn load(game: &Path, lang: &str) -> Result<Vec<LocEntry>, String> {
    if lang.is_empty() || !lang.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        return Err(format!("Invalid language: {lang}"));
    }
    let root = game.join("localisation").join(lang);
    let mut out = Vec::new();
    let mut stack = vec![root];
    while let Some(d) = stack.pop() {
        let Ok(rd) = fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
                continue;
            }
            if p.extension().map(|x| x != "yml").unwrap_or(true) {
                continue;
            }
            let Ok(bytes) = fs::read(&p) else { continue };
            let text = String::from_utf8_lossy(&bytes);
            let rel = p.strip_prefix(game).unwrap_or(&p).to_string_lossy().replace('\\', "/");
            for (key, value) in parse_lines(&text) {
                out.push(LocEntry { key, value, file: rel.clone() });
            }
        }
    }
    out.sort_by(|a, b| a.key.cmp(&b.key));
    Ok(out)
}

/// Case-insensitive search over keys and text; an exact key match comes first.
pub fn search(entries: &[LocEntry], query: &str, limit: usize) -> LocSearch {
    let q = query.trim().to_lowercase();
    let mut exact = Vec::new();
    let mut hits = Vec::new();
    let mut total = 0;
    for e in entries {
        let k = e.key.to_lowercase();
        if q.is_empty() || k.contains(&q) || e.value.to_lowercase().contains(&q) {
            total += 1;
            if k == q {
                exact.push(e.clone());
            } else if hits.len() < limit {
                hits.push(e.clone());
            }
        }
    }
    exact.extend(hits);
    exact.truncate(limit);
    LocSearch { total, entries: exact }
}

/// Values for many keys; entries are sorted by key, and a later file wins over an earlier one.
pub fn get_many(entries: &[LocEntry], keys: &[String]) -> std::collections::HashMap<String, String> {
    let mut out = std::collections::HashMap::new();
    for k in keys {
        let i = entries.partition_point(|e| e.key.as_str() < k.as_str());
        let mut j = i;
        while j < entries.len() && entries[j].key == *k {
            j += 1;
        }
        if j > i {
            out.insert(k.clone(), entries[j - 1].value.clone());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parses_and_searches() {
        let es: Vec<LocEntry> = parse_lines("\u{feff}l_english:\n GER:0 \"Germany\"\n # GER_X:0 \"x\"\n GER_ADJ:0 \"German \\\"x\\\"\" # c\n")
            .into_iter()
            .map(|(key, value)| LocEntry { key, value, file: "f".into() })
            .collect();
        assert_eq!(es.len(), 2);
        assert_eq!(es[1].value, "German \\\"x\\\"");
        let r = search(&es, "ger", 10);
        assert_eq!(r.total, 2);
        assert_eq!(r.entries[0].key, "GER");
    }
}
