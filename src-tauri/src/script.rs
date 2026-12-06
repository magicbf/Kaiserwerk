//! Paradox script (Clausewitz/Jomini) reader. Same grammar as shared/script.ts.
//! Read-only tree for now; the lossless writer comes with the editors.

#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Scalar(String),
    Block(Block),
    Tagged(String, Block),
}

#[derive(Debug, Clone, PartialEq)]
pub struct Entry {
    /// None for bare list items, like the numbers in `provinces = { 1 2 3 }`
    pub key: Option<String>,
    pub op: String,
    pub value: Value,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Block {
    pub entries: Vec<Entry>,
}

#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Word(String),
    Str(String),
    Op(&'static str),
    Open,
    Close,
}

const OPS: [&str; 8] = ["==", "<=", ">=", "!=", "?=", "=", "<", ">"];

fn tokenize(src: &str) -> Vec<Tok> {
    let s = src.strip_prefix('\u{feff}').unwrap_or(src);
    let b: Vec<char> = s.chars().collect();
    let n = b.len();
    let mut i = 0;
    let mut out = Vec::new();
    while i < n {
        let c = b[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        if c == '#' {
            while i < n && b[i] != '\n' {
                i += 1;
            }
            continue;
        }
        if c == '{' {
            out.push(Tok::Open);
            i += 1;
            continue;
        }
        if c == '}' {
            out.push(Tok::Close);
            i += 1;
            continue;
        }
        if c == '"' {
            let mut j = i + 1;
            let mut v = String::new();
            while j < n && b[j] != '"' {
                if b[j] == '\\' && j + 1 < n {
                    v.push(b[j + 1]);
                    j += 2;
                    continue;
                }
                v.push(b[j]);
                j += 1;
            }
            out.push(Tok::Str(v));
            i = j + 1;
            continue;
        }
        if let Some(op) = OPS.iter().find(|o| {
            let oc: Vec<char> = o.chars().collect();
            i + oc.len() <= n && b[i..i + oc.len()] == oc[..]
        }) {
            out.push(Tok::Op(op));
            i += op.len();
            continue;
        }
        let mut j = i;
        while j < n {
            let d = b[j];
            if d.is_whitespace() || "{}=#\"<>".contains(d) {
                break;
            }
            if (d == '!' || d == '?') && j + 1 < n && b[j + 1] == '=' {
                break;
            }
            j += 1;
        }
        if j == i {
            j += 1;
        }
        out.push(Tok::Word(b[i..j].iter().collect()));
        i = j;
    }
    out
}

struct Parser {
    toks: Vec<Tok>,
    p: usize,
}

impl Parser {
    fn value(&mut self) -> Value {
        let Some(t) = self.toks.get(self.p).cloned() else {
            return Value::Scalar(String::new());
        };
        self.p += 1;
        match t {
            Tok::Open => Value::Block(self.block(true)),
            Tok::Word(w) => {
                if matches!(self.toks.get(self.p), Some(Tok::Open)) {
                    self.p += 1;
                    Value::Tagged(w, self.block(true))
                } else {
                    Value::Scalar(w)
                }
            }
            Tok::Str(s) => Value::Scalar(s),
            Tok::Op(o) => Value::Scalar(o.to_string()),
            Tok::Close => Value::Scalar(String::new()),
        }
    }

    fn block(&mut self, nested: bool) -> Block {
        let mut entries = Vec::new();
        while self.p < self.toks.len() {
            match self.toks[self.p].clone() {
                Tok::Close => {
                    self.p += 1;
                    if nested {
                        return Block { entries };
                    }
                }
                Tok::Open => {
                    self.p += 1;
                    let b = self.block(true);
                    entries.push(Entry { key: None, op: String::new(), value: Value::Block(b) });
                }
                Tok::Op(_) => self.p += 1,
                Tok::Word(w) | Tok::Str(w) => {
                    if let Some(Tok::Op(op)) = self.toks.get(self.p + 1).cloned() {
                        self.p += 2;
                        let v = self.value();
                        entries.push(Entry { key: Some(w), op: op.to_string(), value: v });
                    } else {
                        self.p += 1;
                        entries.push(Entry { key: None, op: String::new(), value: Value::Scalar(w) });
                    }
                }
            }
        }
        Block { entries }
    }
}

pub fn parse(src: &str) -> Block {
    let mut p = Parser { toks: tokenize(src), p: 0 };
    p.block(false)
}

impl Value {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Value::Scalar(s) => Some(s),
            _ => None,
        }
    }
    pub fn as_block(&self) -> Option<&Block> {
        match self {
            Value::Block(b) | Value::Tagged(_, b) => Some(b),
            _ => None,
        }
    }
}

impl Block {
    pub fn get(&self, key: &str) -> Option<&Value> {
        self.entries
            .iter()
            .find(|e| e.key.as_deref().is_some_and(|k| k.eq_ignore_ascii_case(key)))
            .map(|e| &e.value)
    }
    pub fn get_all<'a>(&'a self, key: &'a str) -> impl Iterator<Item = &'a Value> + 'a {
        self.entries
            .iter()
            .filter(move |e| e.key.as_deref().is_some_and(|k| k.eq_ignore_ascii_case(key)))
            .map(|e| &e.value)
    }
    pub fn block(&self, key: &str) -> Option<&Block> {
        self.get(key).and_then(Value::as_block)
    }
    pub fn str(&self, key: &str) -> Option<&str> {
        self.get(key).and_then(Value::as_str)
    }
    pub fn num(&self, key: &str) -> Option<f64> {
        self.str(key).and_then(|s| s.parse().ok())
    }
    /// Bare scalar items: `{ 1 2 3 }` -> ["1","2","3"]
    pub fn items(&self) -> Vec<&str> {
        self.entries
            .iter()
            .filter(|e| e.key.is_none())
            .filter_map(|e| e.value.as_str())
            .collect()
    }
}

pub fn hsv_to_rgb(h: f64, s: f64, v: f64) -> [u8; 3] {
    let i = (h * 6.0).floor();
    let f = h * 6.0 - i;
    let p = v * (1.0 - s);
    let q = v * (1.0 - f * s);
    let t = v * (1.0 - (1.0 - f) * s);
    let (r, g, b) = match (i as i64).rem_euclid(6) {
        0 => (v, t, p),
        1 => (q, v, p),
        2 => (p, v, t),
        3 => (p, q, v),
        4 => (t, p, v),
        _ => (v, p, q),
    };
    [(r * 255.0).round() as u8, (g * 255.0).round() as u8, (b * 255.0).round() as u8]
}

/// `{ r g b }`, `rgb { r g b }`, `hsv { h s v }` (0..1)
pub fn parse_color(v: Option<&Value>) -> Option<[u8; 3]> {
    let (tag, block) = match v? {
        Value::Block(b) => ("rgb".to_string(), b),
        Value::Tagged(t, b) => (t.to_ascii_lowercase(), b),
        Value::Scalar(_) => return None,
    };
    let nums: Vec<f64> = block.items().iter().filter_map(|s| s.parse().ok()).collect();
    if nums.len() < 3 {
        return None;
    }
    if tag == "hsv" {
        return Some(hsv_to_rgb(nums[0], nums[1], nums[2]));
    }
    if tag == "hsv360" {
        return Some(hsv_to_rgb(nums[0] / 360.0, nums[1] / 100.0, nums[2] / 100.0));
    }
    if nums[..3].iter().all(|x| *x <= 1.0) && nums[..3].iter().any(|x| x.fract() != 0.0) {
        return Some([(nums[0] * 255.0).round() as u8, (nums[1] * 255.0).round() as u8, (nums[2] * 255.0).round() as u8]);
    }
    Some([nums[0] as u8, nums[1] as u8, nums[2] as u8])
}

/// Paradox localisation .yml: `  KEY:0 "Text"`
pub fn parse_localisation(src: &str, into: &mut std::collections::HashMap<String, String>) {
    for line in src.lines() {
        let l = line.trim_start_matches('\u{feff}').trim();
        let Some(colon) = l.find(':') else { continue };
        let key = &l[..colon];
        if key.is_empty() || !key.chars().all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c)) {
            continue;
        }
        let rest = &l[colon + 1..];
        let (Some(a), Some(b)) = (rest.find('"'), rest.rfind('"')) else { continue };
        if b > a {
            into.insert(key.to_string(), rest[a + 1..b].to_string());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_state_file() {
        let b = parse(
            "\u{feff}state={ id=1 name=\"STATE_1\" # Corsica\n manpower = 322900\n history={ owner = FRA victory_points = { 3838 1 } buildings = { infrastructure = 2 3838 = { naval_base = 3 } } add_core_of = COR add_core_of = FRA } provinces={ 3838 9851 11804 } }",
        );
        let s = b.block("state").unwrap();
        assert_eq!(s.num("id"), Some(1.0));
        assert_eq!(s.str("name"), Some("STATE_1"));
        let h = s.block("history").unwrap();
        assert_eq!(h.str("owner"), Some("FRA"));
        assert_eq!(h.get_all("add_core_of").count(), 2);
        assert_eq!(s.block("provinces").unwrap().items(), vec!["3838", "9851", "11804"]);
    }

    #[test]
    fn parses_colors_and_operators() {
        let b = parse("GER = { color = HSV { 0.1 0.15 0.4 } } ENG = { color = rgb { 201 56 93 } } limit = { num > 5 x >= 2 }");
        assert_eq!(parse_color(b.block("ENG").unwrap().get("color")), Some([201, 56, 93]));
        assert_eq!(parse_color(b.block("GER").unwrap().get("color")), Some([102, 96, 87]));
        let l = b.block("limit").unwrap();
        assert_eq!(l.entries[0].op, ">");
        assert_eq!(l.entries[1].op, ">=");
    }

    #[test]
    fn parses_localisation() {
        let mut m = std::collections::HashMap::new();
        parse_localisation("\u{feff}l_english:\n  STATE_1:0 \"Corsica\"\n  FRA: \"France\" # c\n", &mut m);
        assert_eq!(m.get("STATE_1").map(String::as_str), Some("Corsica"));
        assert_eq!(m.get("FRA").map(String::as_str), Some("France"));
        assert!(!m.contains_key("l_english"));
    }
}
