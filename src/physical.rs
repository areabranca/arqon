//! Native physical declarations follow the floors. The SDK performs mesh and clash checks.
use super::{model::*, Parser, Result};
use std::collections::BTreeSet;

impl Parser {
    pub(super) fn physical_index(&mut self) -> Result<usize> {
        let v = self
            .peek()
            .parse()
            .map_err(|_| self.error("P065", "Expected zero-based index"))?;
        self.pos += 1;
        Ok(v)
    }
    pub(super) fn physical_list<T>(
        &mut self,
        limit: usize,
        mut item: impl FnMut(&mut Self) -> Result<T>,
    ) -> Result<Vec<T>> {
        self.take("[")?;
        let mut v = vec![];
        while self.peek() != "]" {
            if v.len() >= limit {
                return Err(self.error("P065", "Physical list exceeds limit"));
            }
            if !v.is_empty() {
                self.take(",")?;
            }
            v.push(item(self)?);
        }
        self.take("]")?;
        Ok(v)
    }
    pub(super) fn xy(&mut self) -> Result<[i64; 2]> {
        let (x, y) = self.pair()?;
        Ok([x, y])
    }
    pub(super) fn dim(&mut self, field: &str) -> Result<i64> {
        self.take(field)?;
        self.length()
    }
    pub(super) fn physical_end(&mut self) -> Result<usize> {
        let line = self.tokens[self.pos].0;
        self.take("}")?;
        Ok(line)
    }
    pub(super) fn physical(&mut self, floors: &[Floor]) -> Result<Option<PhysicalMm>> {
        if !matches!(self.peek(),"siteBoundary"|"catchment"|"siteWall"|"skylight") {
            return Ok(None);
        }
        let mut p = PhysicalMm {
            site_boundary: vec![],
            skylights: vec![],
            site_walls: vec![],
            catchments: vec![],
        };
        let mut ids = BTreeSet::new();
        if self.peek() == "siteBoundary" {
            self.take("siteBoundary")?;
            let b = self.physical_list(256, Self::xy)?;
            self.valid_ring(b.iter().map(|p| (p[0], p[1])).collect())?;
            p.site_boundary = b;
        }
        while matches!(self.peek(), "catchment" | "siteWall" | "skylight") {
            let line = self.tokens[self.pos].0;
            let tag = self.name()?;
            let id = self.name()?;
            if !ids.insert((tag.clone(), id.clone()))
                || id.len() > if tag == "catchment" { 48 } else { 40 }
            {
                return Err(self.error("P065", "Duplicate or oversized physical ID"));
            }
            self.take("{")?;
            if tag == "skylight" {
                self.take("host")?;
                let mut roof = self.name()?;
                if self.peek() == "/" {
                    self.take("/")?;
                    let room = self.name()?;
                    if !floors.iter().any(|f| {
                        f.name == roof
                            && f.roof_thickness.unwrap_or_default() > 0.
                            && f.rooms.iter().any(|r| r.name == room)
                    }) {
                        return Err(self.error("P065", "Unknown roof room"));
                    }
                    roof.push('/');
                    roof.push_str(&room);
                } else if !p.catchments.iter().any(|c| c.spec.id == roof) {
                    return Err(
                        self.error("P065", "Declare the native catchment before its skylight")
                    );
                }
                self.take("at")?;
                let (x, y) = self.pair()?;
                self.take("size")?;
                let (width, length) = self.pair()?;
                let curb = self.dim("curb")?;
                let insulation = self.dim("insulation")?;
                let flashing = self.dim("flashing")?;
                let open = match self.peek() {
                    "open" => {
                        self.take("open")?;
                        Some(true)
                    }
                    "fixed" => {
                        self.take("fixed")?;
                        Some(false)
                    }
                    _ => None,
                };
                if p.skylights.len() >= 64
                    || width.min(length) <= 120
                    || !(10..=2000).contains(&curb)
                    || insulation.min(flashing) < 1
                {
                    return Err(self.error("P065", "Invalid skylight dimensions or limit"));
                }
                p.skylights.push(NativeSkylight {
                    line,
                    end_line: self.physical_end()?,
                    spec: RoofOpeningSpec {
                        id,
                        roof,
                        x,
                        y,
                        width,
                        length,
                        curb,
                        insulation,
                        flashing,
                        open,
                    },
                });
                continue;
            }
            self.take("floor")?;
            let floor = self.name()?;
            if !floors.iter().any(|f| f.name == floor) {
                return Err(self.error("P065", "Unknown physical floor"));
            }
            if tag == "catchment" {
                let mm = self.dim("thickness")?;
                self.take("points")?;
                let points = self.physical_list(128, |s| {
                    s.take("(")?;
                    let x = s.length()?;
                    s.take(",")?;
                    let y = s.length()?;
                    s.take(",")?;
                    let z = s.length()?;
                    s.take(")")?;
                    Ok([x, y, z])
                })?;
                self.take("faces")?;
                let faces = self.physical_list(192, |s| {
                    s.take("(")?;
                    let a = s.physical_index()?;
                    s.take(",")?;
                    let b = s.physical_index()?;
                    s.take(",")?;
                    let c = s.physical_index()?;
                    s.take(")")?;
                    Ok([a, b, c])
                })?;
                self.take("outlets")?;
                let outlets = self.physical_list(128, Self::physical_index)?;
                if p.catchments.len() >= 16
                    || !(1..=1000).contains(&mm)
                    || faces.is_empty()
                    || faces
                        .iter()
                        .flatten()
                        .chain(&outlets)
                        .any(|&i| i >= points.len())
                    || points
                        .iter()
                        .map(|p| (p[0], p[1]))
                        .collect::<BTreeSet<_>>()
                        .len()
                        != points.len()
                    || faces.iter().flatten().collect::<BTreeSet<_>>().len() != points.len()
                    || outlets.iter().collect::<BTreeSet<_>>().len() != outlets.len()
                    || faces.iter().any(|[a, b, c]| {
                        let xy = |i: usize| (points[i][0], points[i][1]);
                        super::geometry::cross(xy(*a), xy(*b), xy(*c)) <= 0
                    })
                {
                    return Err(
                        self.error("P065", "Invalid catchment dimensions, limits or indices")
                    );
                }
                p.catchments.push(NativeCatchment {
                    line,
                    end_line: self.physical_end()?,
                    spec: CatchmentSpec {
                        id,
                        floor,
                        mm,
                        points,
                        faces,
                        outlets,
                    },
                });
                continue;
            }
            self.take("kind")?;
            let kind = SiteKind::from_token(&self.name()?)
                .ok_or_else(|| self.error("P065", "Unknown wall or fence type"))?;
            let (edge, inset, axis) = if self.peek() == "edge" {
                self.take("edge")?;
                let e = self.physical_index()?;
                if e >= p.site_boundary.len() {
                    return Err(self.error("P065", "Unknown siteBoundary edge"));
                }
                (Some(e), Some(self.dim("inset")?), None)
            } else {
                self.take("from")?;
                let a = self.xy()?;
                self.take("to")?;
                let b = self.xy()?;
                if a == b {
                    return Err(self.error("P065", "Zero wall length"));
                }
                (None, None, Some([a, b]))
            };
            let trim = self.dim("trim")?;
            self.take("levels")?;
            let levels = self.physical_list(128, Self::length)?;
            let height = self.dim("height")?;
            let width = self.dim("thickness")?;
            let post = self.dim("post")?;
            let spacing = self.dim("spacing")?;
            self.take("footing")?;
            let footing = self.xy()?;
            let cap = self.dim("cap")?;
            let retained = if self.peek() == "retained" {
                Some(self.dim("retained")?)
            } else {
                None
            };
            let mut gates = vec![];
            while self.peek() == "gate" {
                self.take("gate")?;
                let k = GateKind::from_token(&self.name()?)
                    .ok_or_else(|| self.error("P065", "Unknown gate type"))?;
                let at = self.dim("at")?;
                let w = self.dim("width")?;
                if at < 0 || w <= 0 || gates.len() >= 32 {
                    return Err(self.error("P065", "Invalid gate or limit"));
                }
                gates.push(SiteGate {
                    kind: k,
                    at,
                    width: w,
                });
            }
            if p.site_walls.len() >= 64
                || (retained.unwrap_or_default() > 0
                    && (!gates.is_empty()
                        || matches!(kind, SiteKind::Metal | SiteKind::Wood | SiteKind::Mesh)))
                || levels.len() < 2
                || height <= 80
                || width.min(post).min(footing[1]) <= 0
                || spacing <= post
                || footing[0] < post.max(width)
                || trim.min(cap).min(inset.unwrap_or_default()) < 0
                || !(0..=height).contains(&retained.unwrap_or_default())
            {
                return Err(self.error("P065", "Invalid wall profile or limit"));
            }
            p.site_walls.push(NativeSiteWall {
                line,
                end_line: self.physical_end()?,
                spec: SiteWallSpec {
                    id,
                    floor,
                    kind,
                    edge,
                    inset,
                    line: axis,
                    trim,
                    levels,
                    height,
                    width,
                    post,
                    spacing,
                    footing,
                    cap,
                    retained,
                    gates,
                },
            });
        }
        Ok(Some(p))
    }
}

#[cfg(test)]
mod tests {
    use crate::compile_model;
    #[test]
    fn native_models_retain_geometry_without_directives() {
        let walls = include_str!("../examples/native-site-walls.arq");
        let text = walls
            .lines()
            .filter(|s| !s.trim_start().starts_with("//"))
            .collect::<Vec<_>>()
            .join("\n");
        let model = compile_model(&text).unwrap().physical_mm.unwrap();
        assert_eq!(model.site_walls.len(), 4);
        assert_eq!(model.site_walls[0].spec.gates.len(), 2);
        assert_eq!(model.site_boundary[0], [-3000, -5000]);
        assert!(compile_model(&text.replace("edge 0", "edge 6")).is_err());
        assert!(compile_model(&text.replace("siteWall East", "siteWall Front")).is_err());
    }
    #[test]
    fn invalid_hosts_and_faces_fail_before_meshing() {
        let sky = include_str!("../examples/native-skylights.arq");
        let p = compile_model(sky).unwrap().physical_mm.unwrap();
        assert_eq!(p.skylights[0].spec.roof, p.catchments[0].spec.id);
        for bad in [
            sky.replace("host Twin", "host Missing"),
            sky.replace("(0, 1, 6)", "(0, 1, 99)"),
            sky.replace("1200 mm", "1 mm"),
        ] {
            assert!(compile_model(&bad).is_err());
        }
    }
}
