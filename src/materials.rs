use super::{Parser, Result};
use crate::model;
use std::collections::{BTreeMap, BTreeSet};

struct Material {
    color: String,
    texture: String,
    roughness: f64,
    metalness: f64,
    density: Option<f64>,
    rate: Option<f64>,
    volume_rate: bool,
    linear: bool,
    tile: Option<[f64; 2]>,
    waste: Option<f64>,
}
#[derive(Default)]
pub(super) struct Catalog {
    materials: BTreeMap<String, Material>,
    pub assemblies: BTreeMap<String, Vec<(String, i64)>>,
    pub defaults: [String; 2],
    pub floor: String,
    rows: Vec<Row>,
}
struct Row {
    floor: String,
    source: String,
    kind: &'static str,
    material: String,
    area: f64,
    depth: Option<i64>,
}
pub(super) fn reference(s: &str) -> Option<String> {
    (!s.is_empty()).then(|| s.to_owned())
}
impl Parser {
    pub(super) fn catalog(&mut self) -> Result<()> {
        while self.peek() == "material" {
            self.take("material")?;
            let name = self.name()?;
            if self.catalog.materials.contains_key(&name) {
                return Err(self.error("M001", "Duplicate material"));
            }
            self.take("{")?;
            let mut m = Material {
                color: "#eeeeee".into(),
                texture: "plain".into(),
                roughness: 0.75,
                metalness: 0.,
                density: None,
                rate: None,
                volume_rate: false,
                linear: false,
                tile: None,
                waste: None,
            };
            let mut seen = BTreeSet::new();
            while self.peek() != "}" {
                let key = self.name()?;
                if !seen.insert(key.clone()) {
                    return Err(self.error("M002", "Duplicate property"));
                }
                match key.as_str() {
                    "color" => {
                        let token = self.peek();
                        let s = token
                            .strip_prefix('"')
                            .and_then(|v| v.strip_suffix('"'))
                            .unwrap_or(token);
                        if s.len() != 7
                            || !s.starts_with('#')
                            || !s[1..].bytes().all(|c| c.is_ascii_hexdigit())
                        {
                            return Err(self.error("M003", "Expected #RRGGBB colour"));
                        }
                        m.color = s.into();
                        self.pos += 1;
                    }
                    "texture" => {
                        m.texture = self.name()?;
                        if !matches!(m.texture.as_str(), "plain" | "wood" | "stone" | "tile") {
                            return Err(self.error("M004", "Expected plain, wood, stone or tile"));
                        }
                    }
                    "roughness" | "metalness" => {
                        let v = self.number()?;
                        if !(0.0..=1.).contains(&v) {
                            return Err(self.error("M005", "Expected a value between zero and one"));
                        }
                        if key == "roughness" {
                            m.roughness = v
                        } else {
                            m.metalness = v
                        }
                    }
                    "density" => {
                        let v = self.number()?;
                        if v <= 0. {
                            return Err(self.error("M006", "Density must be positive"));
                        }
                        self.take("kg")?;
                        self.take("/")?;
                        if self.peek() == "m³" {
                            self.take("m³")?
                        } else {
                            self.take("m3")?
                        }
                        m.density = Some(v)
                    }
                    "price" => {
                        m.rate = Some(self.number()?);
                        self.take("EUR")?;
                        self.take("/")?;
                        (m.linear, m.volume_rate) = match self.peek() {
                            "m" => (true, false),
                            "m2" | "m²" => (false, false),
                            "m3" | "m³" => (false, true),
                            _ => {
                                return Err(
                                    self.error("M007", "Expected EUR/m, EUR/m2 or EUR/m3")
                                )
                            }
                        };
                        self.pos += 1;
                    }
                    "tile" => {
                        let (w, h) = self.pair()?;
                        if w <= 0 || h <= 0 {
                            return Err(self.error("M014", "Tile dimensions must be positive"));
                        }
                        m.tile = Some([w as f64 / 1000., h as f64 / 1000.]);
                    }
                    "waste" => {
                        let v = self.number()?;
                        if !(0.0..=100.).contains(&v) {
                            return Err(self.error("M014", "Waste is a percentage up to 100"));
                        }
                        m.waste = Some(v);
                    }
                    _ => return Err(self.error("M008", "Unknown material property")),
                }
            }
            self.take("}")?;
            self.catalog.materials.insert(name, m);
        }
        while self.peek() == "assembly" {
            self.take("assembly")?;
            let name = self.name()?;
            if self.catalog.assemblies.contains_key(&name) {
                return Err(self.error("M009", "Duplicate assembly"));
            }
            self.take("{")?;
            self.take("layers")?;
            self.take("{")?;
            let mut layers = vec![];
            while self.peek() != "}" {
                let material = self.surface_material()?;
                let depth = self.length()?;
                if depth <= 0 || layers.len() >= 32 {
                    return Err(self.error("M010", "Use 1 to 32 layers with positive thickness"));
                }
                layers.push((material, depth))
            }
            if layers.is_empty() {
                return Err(self.error("M010", "Assembly requires layers"));
            }
            self.take("}")?;
            self.take("}")?;
            self.catalog.assemblies.insert(name, layers);
        }
        Ok(())
    }
    pub(super) fn material_name(&mut self) -> Result<String> {
        let id = self.name()?;
        if !self.catalog.materials.contains_key(&id) {
            return Err(self.error("M011", &format!("Unknown material {id}")));
        }
        Ok(id)
    }
    /// Prices per metre belong to tubes and cables.
    pub(super) fn surface_material(&mut self) -> Result<String> {
        let token = self.pos;
        let id = self.material_name()?;
        if self.catalog.materials[&id].linear {
            self.pos = token;
            return Err(self.error("M012", "Panels and layers need an area or volume price"));
        }
        Ok(id)
    }
    pub(super) fn finish(&mut self, key: &str) -> Result<String> {
        if self.peek() != key {
            return Ok(String::new());
        }
        self.take(key)?;
        let id = self.material_name()?;
        if self.catalog.materials[&id].volume_rate || self.catalog.materials[&id].linear {
            return Err(self.error("M012", "Surface finishes require an area price"));
        }
        Ok(id)
    }
    pub(super) fn assembly(&mut self, key: &str) -> Result<String> {
        if self.peek() != key {
            return Ok(String::new());
        }
        self.take(key)?;
        let id = self.name()?;
        if !self.catalog.assemblies.contains_key(&id) {
            return Err(self.error("M013", &format!("Unknown assembly {id}")));
        }
        Ok(id)
    }
}
impl Catalog {
    pub fn by_length(&self, id: &str) -> bool {
        self.materials[id].linear || self.materials[id].rate.is_none()
    }
    pub fn thickness(&self, id: &str) -> i64 {
        self.assemblies[id].iter().map(|(_, d)| d).sum()
    }
    pub fn band(&mut self, id:&str, material:&str, depth:i64, volume:f64) {
        self.rows.push(Row{floor:self.floor.clone(),source:id.into(),kind:"wall",material:material.into(),area:volume*1000./depth as f64, depth:Some(depth)});
    }
    pub fn wall(&mut self, id: &str, assembly: &str, area: f64, taper: f64) {
        if let Some(layers) = self.assemblies.get(assembly) {
            let mut offset = -layers.iter().map(|(_, d)| *d).sum::<i64>() as f64 / 2000.;
            for (material, d) in layers {
                let area = area + taper * (offset + *d as f64 / 2000.);
                offset += *d as f64 / 1000.;
                self.rows.push(Row {
                    floor: self.floor.clone(),
                    source: id.into(),
                    kind: "wall",
                    material: material.clone(),
                    area,
                    depth: Some(*d),
                })
            }
        }
    }
    pub fn surface(&mut self, id: &str, kind: &'static str, material: &str, area: f64) {
        if !material.is_empty() {
            self.rows.push(Row {
                floor: self.floor.clone(),
                source: id.into(),
                kind,
                material: material.into(),
                area,
                depth: None,
            })
        }
    }
    pub fn panel(&mut self, id: &str, material: &str, area: f64, depth: i64) {
        self.surface(id, "ceiling", material, area);
        if let Some(row) = self.rows.last_mut().filter(|r| r.source == id) {
            row.depth = Some(depth);
        }
    }
    /// Take a full-height recess out of every layer of a wall.
    pub fn carve(&mut self, wall: &str, area: f64) {
        for r in &mut self.rows {
            if r.kind == "wall" && r.source == wall && r.floor == self.floor {
                r.area -= area;
            }
        }
    }
    pub fn void(&mut self, lower: &str, room: &str, area: f64) {
        for r in &mut self.rows {
            if r.source == room
                && ((r.kind == "finish" && r.floor == self.floor)
                    || (r.kind == "ceiling" && r.floor == lower))
            {
                r.area -= area
            }
        }
    }
    pub fn model(
        &self,
    ) -> (
        Vec<model::Material>,
        Vec<model::Assembly>,
        Vec<model::Takeoff>,
    ) {
        let materials = self
            .materials
            .iter()
            .map(|(id, m)| model::Material {
                id: id.clone(),
                color: m.color.clone(),
                texture: model::Texture::from_token(&m.texture).expect("parsed texture"),
                roughness: m.roughness,
                metalness: m.metalness,
                density: m.density,
                tile_size: m.tile,
                waste: m.waste,
                price: m.rate,
                unit: if m.linear {
                    model::Unit::M
                } else if m.volume_rate {
                    model::Unit::M3
                } else {
                    model::Unit::M2
                },
            })
            .collect();
        let assemblies = self
            .assemblies
            .iter()
            .map(|(id, list)| model::Assembly {
                id: id.clone(),
                layers: list
                    .iter()
                    .map(|(name, d)| model::Layer {
                        material: name.clone(),
                        thickness: *d as f64 / 1000.,
                    })
                    .collect(),
            })
            .collect();
        let quantities = self
            .rows
            .iter()
            .map(|r| {
                let m = &self.materials[&r.material];
                let volume = r.depth.map(|d| r.area * d as f64 / 1000.);
                let mass = volume.zip(m.density).map(|(v, d)| v * d);
                let cost = m.rate.map(|price| {
                    price
                        * if m.volume_rate {
                            volume.expect("volume pricing requires thickness")
                        } else {
                            r.area
                        }
                });
                model::Takeoff {
                    floor: r.floor.clone(),
                    source: r.source.clone(),
                    kind: model::Usage::from_token(r.kind).expect("known usage"),
                    material: r.material.clone(),
                    area: r.area,
                    volume,
                    mass,
                    cost,
                }
            })
            .collect();
        (materials, assemblies, quantities)
    }
}
