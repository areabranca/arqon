//! Arqon alpha. Geometry uses integer millimetres until JSON export.
mod walls;
type Result<T> = std::result::Result<T, String>;
struct Parser {
    tokens: Vec<(usize, String)>,
    pos: usize,
}
struct Room {
    name: String,
    x: i64,
    y: i64,
    w: i64,
    d: i64,
}
impl Parser {
    fn new(source: &str) -> Self {
        let mut tokens = vec![];
        for (n, line) in source.lines().enumerate() {
            let mut s = String::new();
            for c in line.split("//").next().unwrap().chars() {
                if "{}(),".contains(c) {
                    s.push(' ');
                    s.push(c);
                    s.push(' ')
                } else {
                    s.push(c)
                }
            }
            tokens.extend(s.split_whitespace().map(|t| (n + 1, t.to_owned())));
        }
        tokens.push((source.lines().count().max(1), String::new()));
        Self { tokens, pos: 0 }
    }
    fn peek(&self) -> &str {
        &self.tokens[self.pos].1
    }
    fn error(&self, code: &str, message: &str) -> String {
        let line = self.tokens[self.pos].0;
        format!(
            r#"{{"success":false,"diagnostics":[{{"code":"{code}","line":{line},"message":"{message}"}}]}}"#
        )
    }
    fn take(&mut self, t: &str) -> Result<()> {
        if self.peek() != t {
            return Err(self.error("A001", &format!("Expected {t}")));
        }
        self.pos += 1;
        Ok(())
    }
    fn name(&mut self) -> Result<String> {
        let s = self.peek().to_owned();
        if !s.starts_with(|c: char| c.is_ascii_alphabetic())
            || !s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            return Err(self.error("A002", "Expected an identifier"));
        }
        self.pos += 1;
        Ok(s)
    }
    fn number(&mut self) -> Result<f64> {
        let n = self
            .peek()
            .parse::<f64>()
            .ok()
            .filter(|x| x.is_finite() && x.abs() <= 1e9)
            .ok_or_else(|| self.error("A003", "Expected a finite number within range"))?;
        self.pos += 1;
        Ok(n)
    }
    fn length(&mut self) -> Result<i64> {
        let n = self.number()?;
        let mm = n * match self.peek() {
            "m" => 1000.,
            "cm" => 10.,
            "mm" => 1.,
            _ => return Err(self.error("A004", "Expected m, cm or mm")),
        };
        if mm.abs() > 1e8 || (mm.round() - mm).abs() > 1e-7 {
            return Err(self.error("A005", "Use whole millimetres within 100 km"));
        }
        self.pos += 1;
        Ok(mm.round() as i64)
    }
    fn pair(&mut self) -> Result<(i64, i64)> {
        self.take("(")?;
        let x = self.length()?;
        self.take(",")?;
        let y = self.length()?;
        self.take(")")?;
        Ok((x, y))
    }
    fn parse(&mut self) -> Result<String> {
        self.take("building")?;
        let building = self.name()?;
        self.take("{")?;
        self.take("floor")?;
        let floor = self.name()?;
        self.take("{")?;
        self.take("height")?;
        let h = self.length()?;
        if h <= 0 {
            return Err(self.error("A006", "Height must be positive"));
        }
        let t = if self.peek() == "thickness" {
            self.take("thickness")?;
            self.length()?
        } else {
            150
        };
        if t <= 0 {
            return Err(self.error("W007", "Thickness must be positive"));
        }
        let mut rooms: Vec<Room> = vec![];
        while self.peek() == "room" {
            self.take("room")?;
            let name = self.name()?;
            if rooms.iter().any(|r| r.name == name) {
                return Err(self.error("A007", "Duplicate room name"));
            }
            self.take("{")?;
            self.take("at")?;
            let anchor = if matches!(self.peek(), "east" | "north" | "west" | "south") {
                let direction = self.name()?;
                let reference = self.name()?;
                let r = rooms
                    .iter()
                    .find(|r| r.name == reference)
                    .ok_or_else(|| self.error("A011", "Expected a previously declared room"))?;
                Some((direction, r))
            } else {
                None
            };
            let point = if anchor.is_none() {
                self.pair()?
            } else {
                (0, 0)
            };
            self.take("size")?;
            let (w, d) = self.pair()?;
            let (x, y) = match anchor {
                Some((dir, r)) => match dir.as_str() {
                    "east" => (r.x + r.w, r.y),
                    "west" => (r.x - w, r.y),
                    "north" => (r.x, r.y + r.d),
                    _ => (r.x, r.y - d),
                },
                None => point,
            };
            if w <= 0 || d <= 0 {
                return Err(self.error("A006", "Room dimensions must be positive"));
            }
            for r in &rooms {
                if x < r.x + r.w && r.x < x + w && y < r.y + r.d && r.y < y + d {
                    return Err(self.error("A008", &format!("{name} overlaps {}", r.name)));
                }
            }
            if self.peek() == "min_area" {
                self.take("min_area")?;
                let a = self.number()?;
                if a < 0. || (w * d) as f64 / 1e6 < a {
                    return Err(self.error(
                        "A009",
                        &format!("{name} requires a nonnegative minimum no larger than its area"),
                    ));
                }
                if self.peek() == "m²" {
                    self.take("m²")?
                } else {
                    self.take("m2")?
                }
            }
            self.take("}")?;
            rooms.push(Room { name, x, y, w, d });
        }
        if rooms.is_empty() {
            return Err(self.error("A010", "Expected at least one room"));
        }
        let walls = self.walls(&rooms, h, t)?;
        self.take("}")?;
        self.take("}")?;
        self.take("")?;
        let m = |v: i64| v as f64 / 1000.;
        let data = rooms
            .iter()
            .map(|r| {
                format!(
                    r#"{{"name":"{}","x":{},"y":{},"width":{},"depth":{},"area":{}}}"#,
                    r.name,
                    m(r.x),
                    m(r.y),
                    m(r.w),
                    m(r.d),
                    (r.w * r.d) as f64 / 1e6
                )
            })
            .collect::<Vec<_>>()
            .join(",");
        Ok(format!(
            r#"{{"success":true,"diagnostics":[],"model":{{"version":2,"building":"{building}","floor":"{floor}","height":{},"rooms":[{data}],"walls":[{walls}]}}}}"#,
            m(h)
        ))
    }
}
pub fn compile(source: &str) -> Result<String> {
    Parser::new(source).parse()
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    thread_local! {
    static INPUT:RefCell<Vec<u8>>=RefCell::new(Vec::new());
    static OUTPUT:RefCell<String>=RefCell::new(String::new());
    }
    #[no_mangle]
    pub extern "C" fn reserve(n: usize) -> *mut u8 {
        INPUT.with(|b| {
            let mut b = b.borrow_mut();
            b.resize(n, 0);
            b.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn run() -> *const u8 {
        let result = INPUT
            .with(|b| super::compile(&String::from_utf8_lossy(&b.borrow())).unwrap_or_else(|e| e));
        OUTPUT.with(|o| {
            o.replace(result);
            o.borrow().as_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn length() -> usize {
        OUTPUT.with(|o| o.borrow().len())
    }
}
