//! Arqon alpha. Geometry uses integer millimetres until JSON export.
mod components;
mod construction;
mod connections;
mod crown;
mod detailing;
mod coordination;
mod expressions;
mod forms;
mod geometry;
mod installation;
mod interior;
mod materials;
pub mod model;
mod physical;
mod routing;
mod tin;
mod shutters;
mod sills;
mod slats;
mod stairs;
mod walls;
use expressions::Quantity;
use materials::reference;
use std::collections::BTreeMap;
type Result<T> = std::result::Result<T, model::Diagnostic>;
struct Parser {
    ifc_ids: std::collections::BTreeSet<String>,
    references: Vec<coordination::Reference>,
    circuits: Vec<installation::Named>,
    catalog: materials::Catalog,
    tokens: Vec<(usize, String)>,
    pos: usize,
    values: BTreeMap<String, Quantity>,
}
struct Room {
    finish: String,
    ceiling: String,
    kind: String,
    poly: bool,
    points: Vec<geometry::Point>,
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
                if "{}[](),=+-*/".contains(c) {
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
        Self {
            ifc_ids: Default::default(),
            references: Default::default(),
            circuits: Default::default(),
            catalog: Default::default(),
            tokens,
            pos: 0,
            values: BTreeMap::new(),
        }
    }
    fn peek(&self) -> &str {
        &self.tokens[self.pos].1
    }
    fn error(&self, code: &str, message: &str) -> model::Diagnostic {
        model::Diagnostic {
            line: self.tokens[self.pos].0,
            code: code.into(),
            message: message.into(),
        }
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
    fn pair(&mut self) -> Result<(i64, i64)> {
        self.take("(")?;
        let x = self.length()?;
        self.take(",")?;
        let y = self.length()?;
        self.take(")")?;
        Ok((x, y))
    }
    fn parse(&mut self) -> Result<model::Model> {
        self.bindings()?;
        self.catalog()?;
        self.take("building")?;
        let building = self.name()?;
        self.take("{")?;
        self.bindings()?;
        self.catalog()?;
        let components = self.components()?;
        let installations = self.installations()?;
        let globals = self.values.clone();
        let mut floors = Vec::new();
        let mut names = std::collections::BTreeSet::new();
        let mut previous = String::new();
        let mut ceiling = 0;
        let mut lower = vec![];
        let mut lower_z = 0;
        let mut lower_t = 0;
        let mut bare_reference = false;
        while self.peek() == "floor" {
            self.values = globals.clone();
            self.take("floor")?;
            let floor = self.name()?;
            if !names.insert(floor.clone()) {
                return Err(self.error("F001", "Duplicate floor name"));
            }
            self.take("{")?;
            let explicit = if self.peek() == "elevation" {
                self.take("elevation")?;
                Some(self.length()?)
            } else if self.peek() == "above" {
                self.take("above")?;
                if self.name()? != previous {
                    return Err(self.error("F002", "Expected the preceding floor name"));
                }
                None
            } else if floors.is_empty() {
                Some(0)
            } else {
                None
            };
            self.take("height")?;
            let h = self.length()?;
            if h <= 0 {
                return Err(self.error("A006", "Height must be positive"));
            }
            let physical = self.peek() == "construction";
            if physical {
                self.take("construction")?;
                self.take("explicit")?;
            }
            let reference_floor = physical && self.peek() == "reference";
            if reference_floor {
                self.take("reference")?;
            }
            let interleaved = reference_floor && self.peek() == "interleaved";
            if interleaved {
                self.take("interleaved")?;
            }
            let has_slab = self.peek() == "slab";
            let slab = if has_slab {
                self.take("slab")?;
                self.length()?
            } else if physical {
                0
            } else {
                120
            };
            let plate = if physical {
                Some(self.plate(has_slab)?)
            } else {
                None
            };
            if has_slab && slab <= 0 {
                return Err(self.error("F003", "Slab thickness must be positive"));
            }
            let mut plates = Vec::new();
            let mut depth = slab;
            if let Some(first) = plate.as_ref() {
                while self.peek() == "slab" {
                    self.take("slab")?;
                    let thickness = self.length()?;
                    if thickness <= 0 {
                        return Err(self.error("F003", "Slab thickness must be positive"));
                    }
                    depth = depth.max(thickness);
                    let next = self.plate(true)?;
                    if std::iter::once(first)
                        .chain(plates.iter().map(|(_, p)| p))
                        .any(|p| geometry::overlap(&p.outer, &next.outer))
                    {
                        return Err(self.error("B010", "Slab outlines must not overlap"));
                    }
                    plates.push((thickness, next));
                }
            }
            let envelope = if physical && self.peek() == "envelope" {
                self.take("envelope")?;
                Some(geometry::metrics(&self.polygon()?).0)
            } else {
                None
            };
            let wrap = physical && self.peek() == "wrap";
            if wrap {
                self.take("wrap")?;
            }
            let elevation = explicit.unwrap_or(ceiling + depth);
            if !floors.is_empty() && elevation - depth < ceiling {
                return Err(self.error("F004", "Slab overlaps the preceding storey"));
            }
            let min_base = if floors.is_empty() {
                i64::MIN
            } else {
                ceiling - elevation
            };
            ceiling = elevation + h;
            self.catalog.floor = floor.clone();
            let t = if self.peek() == "thickness" {
                self.take("thickness")?;
                self.length()?
            } else {
                150
            };
            if t <= 0 {
                return Err(self.error("W007", "Thickness must be positive"));
            }
            if physical && matches!(self.peek(), "exterior" | "interior") {
                return Err(self.error("B004", "Assign assemblies to individual explicit walls"));
            }
            self.catalog.defaults = [self.assembly("exterior")?, self.assembly("interior")?];
            let mut rooms: Vec<Room> = vec![];
            let mut pending = Vec::new();
            while matches!(self.peek(), "room" | "terrace" | "pool" | "instance") {
                let mut kind = self.name()?;
                let name = self.name()?;
                if rooms.iter().any(|r| r.name == name) {
                    return Err(self.error("A007", "Duplicate room name"));
                }
                let template =
                    if kind == "instance" {
                        self.take("of")?;
                        let key = self.name()?;
                        kind = "room".into();
                        Some(components.get(&key).ok_or_else(|| {
                            self.error("C004", &format!("Unknown component {key}"))
                        })?)
                    } else {
                        None
                    };
                self.take("{")?;
                let poly = template.is_none() && self.peek() == "boundary";
                let (x, y, w, d, points) = if poly {
                    let pts = self.polygon()?;
                    let x = pts.iter().map(|a| a.0).min().unwrap();
                    let y = pts.iter().map(|a| a.1).min().unwrap();
                    let w = pts.iter().map(|a| a.0).max().unwrap() - x;
                    let d = pts.iter().map(|a| a.1).max().unwrap() - y;
                    (x, y, w, d, pts)
                } else {
                    self.take("at")?;
                    let anchor = if matches!(self.peek(), "east" | "north" | "west" | "south") {
                        let direction = self.name()?;
                        let reference = self.name()?;
                        let r = rooms.iter().find(|r| r.name == reference).ok_or_else(|| {
                            self.error("A011", "Expected a previously declared room")
                        })?;
                        Some((direction, r))
                    } else {
                        None
                    };
                    let point = if anchor.is_none() {
                        self.pair()?
                    } else {
                        (0, 0)
                    };
                    let (w, d) = if let Some(def) = template {
                        self.instantiate(def, &name, &mut pending)?
                    } else {
                        self.take("size")?;
                        self.pair()?
                    };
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
                    (
                        x,
                        y,
                        w,
                        d,
                        vec![(x, y), (x + w, y), (x + w, y + d), (x, y + d)],
                    )
                };
                let area = geometry::twice(&points).abs() as f64 / 2e6;
                for r in &rooms {
                    if x < r.x + r.w
                        && r.x < x + w
                        && y < r.y + r.d
                        && r.y < y + d
                        && geometry::overlap(&r.points, &points)
                    {
                        return Err(self.error("A008", &format!("{name} overlaps {}", r.name)));
                    }
                }
                if self.peek() == "min_area" {
                    self.take("min_area")?;
                    let a = self.number()?;
                    if a < 0. || area < a {
                        return Err(self.error(
                            "A009",
                            &format!(
                                "{name} requires a nonnegative minimum no larger than its area"
                            ),
                        ));
                    }
                    if self.peek() == "m²" {
                        self.take("m²")?
                    } else {
                        self.take("m2")?
                    }
                }
                let finish = if let Some(def) = template {
                    def.finish.clone()
                } else {
                    self.finish("finish")?
                };
                let ceiling = if let Some(def) = template {
                    def.ceiling.clone()
                } else if kind == "room" {
                    self.finish("ceiling")?
                } else {
                    String::new()
                };
                self.catalog.surface(&name, "finish", &finish, area);
                self.catalog.surface(&name, "ceiling", &ceiling, area);
                self.take("}")?;
                for (field, v) in [("width", w), ("depth", d), ("x", x), ("y", y)] {
                    self.values
                        .insert(format!("{name}.{field}"), Quantity(v as f64, 1));
                }
                rooms.push(Room {
                    finish,
                    ceiling,
                    kind,
                    poly,
                    points,
                    name,
                    x,
                    y,
                    w,
                    d,
                });
            }
            if rooms.is_empty()
                && self.peek() != "wall"
                && !(physical && self.peek() == "form")
                && !(physical && has_slab)
                && !reference_floor
            {
                return Err(self.error("A010", "Expected a space or independent wall"));
            }
            let mut walls = self.walls(&rooms, h, t, pending, physical, wrap)?;
            for w in &walls {
                let base = elevation + (w.base_offset.unwrap_or(0.) * 1000.).round() as i64;
                if !floors.is_empty()
                    && base - elevation < min_base
                    && !(interleaved
                        && bare_reference
                        && base >= lower_z
                        && walls::clear_below(w, base - lower_z, floors.last().unwrap()))
                {
                    return Err(self.error("B011", "Wall base crosses preceding storey"));
                }
            }
            let stair = self.stair(
                &previous,
                &lower,
                &rooms,
                elevation - lower_z,
                (t.max(lower_t) + 1) / 2,
            )?;
            let mut extras = Vec::new();
            let mut well = stair.as_ref();
            for (thickness, p) in plates {
                let cut = if well.is_some_and(|s| p.holds(s)) {
                    well.take()
                } else {
                    None
                };
                extras.push(model::Slab {
                    thickness: thickness as f64 / 1000.,
                    geometry: p.finish(self, cut)?,
                });
            }
            let construction = plate.map(|p| p.finish(self, well)).transpose()?;
            let mut interior = interior::Interior::default();
            let members = self.members(
                &rooms,
                &walls,
                stair.as_ref(),
                coordination::Level {
                    name: &floor,
                    elevation,
                    height: h,
                    // Typed services may sit in the ground or the floor build-up.
                    lowest: min_base.max(coordination::DEEPEST).min(0),
                    index: floors.len(),
                    below: floors.last(),
                },
                physical,
                &mut interior,
            )?;
            self.recess(&mut walls, &interior.shutters);
            self.bed(&mut walls, &interior.sills)?;
            let underfloor = self.lay(&mut interior, &floor, &members)?;
            let forms = if physical { self.forms()? } else { vec![] };
            for form in &forms {
                let key = &form.id;
                if rooms.iter().any(|r| &r.name == key)
                    || walls
                        .iter()
                        .any(|w| &w.id == key || w.openings.iter().any(|o| &o.id == key))
                    || members.iter().any(|m| &m.id == key)
                    || stair.as_ref().is_some_and(|s| &s.id == key)
                    || underfloor.iter().any(|u| &u.id == key)
                    || interior.ceilings.iter().any(|c| &c.id == key)
                    || interior.shutters.iter().any(|v| &v.id == key)
                    || interior.sills.iter().any(|v| &v.id == key)
                    || interior.slats.iter().any(|v| &v.id == key)
                    || interior.tiling.iter().any(|c| &c.id == key)
                {
                    return Err(self.error("G013", "Form ID already used on this floor"));
                }
            }
            let roof_thickness = if self.peek() == "roof" {
                self.take("roof")?;
                self.take("flat")?;
                self.take("thickness")?;
                let thickness = self.length()?;
                if thickness <= 0 || !rooms.iter().any(|r| r.kind == "room") {
                    return Err(self.error(
                        "D003",
                        "A flat roof needs positive thickness and indoor rooms",
                    ));
                }
                Some(thickness as f64 / 1000.)
            } else {
                None
            };
            self.take("}")?;
            if roof_thickness.is_some() && self.peek() == "floor" {
                return Err(self.error("D004", "Only the final floor can have a roof"));
            }
            let m = |v: i64| v as f64 / 1000.;
            let spaces = rooms
                .iter()
                .map(|r| {
                    let (boundary, perimeter, centroid) = geometry::metrics(&r.points);
                    model::Room {
                        name: r.name.clone(),
                        x: m(r.x),
                        y: m(r.y),
                        width: m(r.w),
                        depth: m(r.d),
                        area: geometry::twice(&r.points).abs() as f64 / 2e6,
                        kind: model::SpaceKind::from_token(&r.kind).expect("parsed space kind"),
                        finish: reference(&r.finish),
                        ceiling: reference(&r.ceiling),
                        boundary,
                        perimeter,
                        centroid,
                    }
                })
                .collect();
            bare_reference = reference_floor
                && !has_slab
                && rooms.is_empty()
                && members.is_empty()
                && stair.is_none()
                && roof_thickness.is_none()
                && underfloor.is_empty()
                && interior.tiling.is_empty()
                && interior.ceilings.is_empty()
                && interior.slats.is_empty();
            if interleaved && !bare_reference {
                return Err(self.error("B011", "Interleaved references require a wall-only floor"));
            }
            floors.push(model::Floor {
                forms: (!forms.is_empty()).then_some(forms),
                slats: (!interior.slats.is_empty()).then_some(interior.slats),
                sills: (!interior.sills.is_empty()).then_some(interior.sills),
                shutters: (!interior.shutters.is_empty()).then_some(interior.shutters),
                tiling: (!interior.tiling.is_empty()).then_some(interior.tiling),
                ceilings: (!interior.ceilings.is_empty()).then_some(interior.ceilings),
                underfloor: (!underfloor.is_empty()).then_some(underfloor),
                construction,
                envelope,
                extra_slabs: (!extras.is_empty()).then_some(extras),
                members: (!members.is_empty()).then_some(members),
                roof_thickness,
                name: floor.clone(),
                elevation: m(elevation),
                stair,
                slab: m(slab),
                height: m(h),
                rooms: spaces,
                walls,
            });
            previous = floor.clone();
            lower = rooms;
            lower_z = elevation;
            lower_t = t;
        }
        if floors.is_empty() {
            return Err(self.error("F005", "Expected a floor"));
        }
        self.resolve_references(&mut floors)?;
        self.check_circuits(&floors)?;
        self.values = globals;
        let physical_mm = self.physical(&floors)?;
        let routing_mm = self.routing(&floors, physical_mm.as_ref())?;
        self.take("}")?;
        self.take("")?;
        let (materials, assemblies, quantities) = self.catalog.model();
        Ok(model::Model {
            physical_mm,
            routing_mm,
            installations: (!installations.is_empty()).then_some(installations),
            version: model::Version,
            building,
            materials,
            assemblies,
            quantities,
            floors,
        })
    }
}
/// Compile without a JSON round trip for native callers.
pub fn compile_model(source: &str) -> std::result::Result<model::Model, model::Diagnostic> {
    if source.len() > 262144 {
        return Err(model::Diagnostic {
            line: 1,
            code: "L003".into(),
            message: "Maximum source size is 256 KiB".into(),
        });
    }
    let mut declared = false;
    for (i, line) in source.lines().enumerate() {
        let Some(comment) = line.trim_start().strip_prefix("//") else {
            continue;
        };
        let mut words = comment.split_whitespace();
        if words.next() != Some("@arqon") {
            continue;
        }
        if declared || words.next() != Some("1") || words.next().is_some() {
            return Err(model::Diagnostic {
                line: i + 1,
                code: if declared { "L002" } else { "L001" }.into(),
                message: if declared {
                    "Duplicate @arqon declaration"
                } else {
                    "Unsupported language edition. Expected // @arqon 1"
                }
                .into(),
            });
        }
        declared = true;
    }
    Parser::new(source).parse()
}
/// Preserve the existing CLI and WASM result envelopes.
pub fn compile(source: &str) -> std::result::Result<String, String> {
    use model::Compilation;
    let serialize =
        |value: Compilation| serde_json::to_string(&value).expect("serializable compiler output");
    match compile_model(source) {
        Ok(model) => Ok(serialize(Compilation::Valid {
            success: model::Success,
            diagnostics: [],
            model,
        })),
        Err(error) => Err(serialize(Compilation::Invalid {
            success: model::Failure,
            diagnostics: vec![error],
        })),
    }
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
