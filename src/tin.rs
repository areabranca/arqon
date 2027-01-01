//! An elevation field over one simple, possibly concave, polygon.
//! Oppositely directed interior edges cancel. With positive triangles and
//! one simple boundary, the winding number is exactly the coverage count.
use super::{
    geometry::{cross, on, Point},
    model::{BuildingPad, PadSlope, PadWall, TerrainTin},
    Parser, Result,
};
use std::collections::{BTreeMap, BTreeSet};

impl Parser {
    fn pad_ratios(&mut self) -> Result<(f64, f64)> {
        self.take("cut")?;
        let cut = self.number()?;
        self.take("fill")?;
        let fill = self.number()?;
        if ![cut, fill].iter().all(|v| (0.01..=100.0).contains(v)) {
            return Err(self.error(
                "P073",
                "Use cut/fill ratios from 0.01 to 100 horizontal per vertical",
            ));
        }
        Ok((cut, fill))
    }
    fn pad_percent(&mut self) -> Result<f64> {
        let negative = self.peek() == "-";
        if negative {
            self.take("-")?;
        }
        let n = self.number()?;
        if n > 100. {
            return Err(self.error("P073", "Pad slope must be within -100 to 100 percent"));
        }
        Ok(if negative { -n } else { n })
    }
    pub(super) fn building_pads(
        &mut self,
        tin: Option<&TerrainTin>,
        xs: &[i64],
        ys: &[i64],
    ) -> Result<Option<Vec<BuildingPad>>> {
        if self.peek() != "pad" {
            return Ok(None);
        }
        let mut pads: Vec<BuildingPad> = Vec::new();
        let ring = tin.map(outline);
        let mut footprints: Vec<Vec<Point>> = Vec::new();
        let mut ids = BTreeSet::new();
        while self.peek() == "pad" {
            let line = self.tokens[self.pos].0;
            self.take("pad")?;
            let id = self.name()?;
            if !ids.insert(id.clone()) || pads.len() >= 16 {
                return Err(self.error("P073", "Use up to 16 distinct pad names"));
            }
            let polygon = self.peek() == "boundary";
            let footprint = if polygon {
                let poly = self.polygon()?;
                if poly.len() > 64 {
                    return Err(self.error("P073", "Use up to 64 pad vertices"));
                }
                poly
            } else {
                self.take("at")?;
                let [x, y] = self.xy()?;
                self.take("size")?;
                let [w, d] = self.xy()?;
                if w <= 0 || d <= 0 {
                    return Err(self.error("P073", "Use positive pad dimensions"));
                }
                vec![(x, y), (x + w, y), (x + w, y + d), (x, y + d)]
            };
            let at = [
                footprint.iter().map(|p| p.0).min().unwrap(),
                footprint.iter().map(|p| p.1).min().unwrap(),
            ];
            let size = [
                footprint.iter().map(|p| p.0).max().unwrap() - at[0],
                footprint.iter().map(|p| p.1).max().unwrap() - at[1],
            ];
            let level = self.dim("level")?;
            let slope = if self.peek() == "slope" {
                self.take("slope")?;
                self.take("(")?;
                let x = self.pad_percent()?;
                self.take(",")?;
                let y = self.pad_percent()?;
                self.take(")")?;
                Some([x, y])
            } else {
                None
            };
            let (cut, fill) = self.pad_ratios()?;
            if footprints
                .iter()
                .any(|other| super::geometry::overlap(&footprint, other))
            {
                return Err(self.error("P073", "Overlapping building pads"));
            }
            if !xs.is_empty()
                && (at[0] < xs[0]
                    || at[1] < ys[0]
                    || at[0] + size[0] > *xs.last().unwrap()
                    || at[1] + size[1] > *ys.last().unwrap())
            {
                return Err(self.error("P073", "Pad outside proposed grid"));
            }
            if let Some(ring) = &ring {
                if !super::geometry::contains(ring, &footprint) {
                    return Err(self.error("P073", "Pad outside surveyed TIN"));
                }
            }
            let n = footprint.len();
            let sign = super::geometry::twice(&footprint).signum();
            let convex = (0..n).all(|i| {
                cross(footprint[i], footprint[(i + 1) % n], footprint[(i + 2) % n]).signum() == sign
            });
            let mut walls = Vec::new();
            let mut overrides = Vec::new();
            let mut seen = BTreeSet::new();
            while self.peek() == "edge" || self.peek() == "retain" {
                let retain = self.peek() == "retain";
                if retain {
                    self.take("retain")?;
                }
                let side = if polygon {
                    self.take("edge")?;
                    let edge = self.physical_index()?;
                    if edge >= n {
                        return Err(self.error("P073", "Pad edge index outside boundary"));
                    }
                    if !retain {
                        if !convex {
                            return Err(
                                self.error("P073", "Use common cut and fill on a concave pad")
                            );
                        }
                        if !seen.insert(format!("edge{edge}")) {
                            return Err(self.error("P073", "Duplicate pad edge"));
                        }
                        let (cut, fill) = self.pad_ratios()?;
                        overrides.push(PadSlope { edge, cut, fill });
                        continue;
                    }
                    if footprint
                        .iter()
                        .any(|&p| cross(footprint[edge], footprint[(edge + 1) % n], p) * sign < 0)
                    {
                        return Err(self
                            .error("P073", "Place a retaining wall on an outer supporting edge"));
                    }
                    format!("edge{edge}")
                } else {
                    if !retain {
                        return Err(self.error("P073", "Use boundary for numbered pad edges"));
                    }
                    let side = self.name()?;
                    if !matches!(side.as_str(), "west" | "east" | "south" | "north") {
                        return Err(self.error("P073", "Unknown pad side"));
                    }
                    side
                };
                let thickness = self.dim("thickness")?;
                if !seen.insert(side.clone()) || thickness <= 0 {
                    return Err(self.error(
                        "P073",
                        "Use a distinct pad side and positive retaining wall thickness",
                    ));
                }
                walls.push(PadWall { side, thickness });
            }
            let boundary = polygon.then(|| footprint.iter().map(|&(x, y)| [x, y]).collect());
            footprints.push(footprint);
            pads.push(BuildingPad {
                boundary,
                slope,
                edge_slopes: (!overrides.is_empty()).then_some(overrides),
                id,
                line,
                end_line: self.tokens[self.pos - 1].0,
                at,
                size,
                level,
                cut,
                fill,
                walls,
            });
        }
        Ok(Some(pads))
    }
    pub(super) fn terrain_tin(&mut self) -> Result<TerrainTin> {
        self.take("tin")?;
        self.take("{")?;
        self.take("points")?;
        let points = self.physical_list(10000, Self::xy)?;
        let n = points.len();
        if n < 3 || points.iter().collect::<BTreeSet<_>>().len() != n {
            return Err(self.error(
                "P072",
                "Use at least three distinct TIN positions without duplicate XY",
            ));
        }
        let xy = |i: usize| (points[i][0], points[i][1]);
        self.take("faces")?;
        let mut edges = BTreeSet::new();
        let mut used = BTreeSet::new();
        let faces = self.physical_list(20000, |s| {
            s.take("(")?;
            let a = s.physical_index()?;
            s.take(",")?;
            let mut b = s.physical_index()?;
            s.take(",")?;
            let mut c = s.physical_index()?;
            s.take(")")?;
            if a.max(b).max(c) >= n {
                return Err(s.error("P072", "TIN face index out of bounds"));
            }
            let area = cross(xy(a), xy(b), xy(c));
            if area == 0 {
                return Err(s.error("P072", "Degenerate TIN face"));
            }
            if area < 0 {
                std::mem::swap(&mut b, &mut c);
            }
            for edge in [(a, b), (b, c), (c, a)] {
                if !edges.insert(edge) {
                    return Err(s.error("P072", "Overlapping or non-manifold TIN faces"));
                }
                used.insert(edge.0);
            }
            Ok([a, b, c])
        })?;
        let mut boundary = BTreeMap::new();
        for &(a, b) in &edges {
            if !edges.contains(&(b, a)) && boundary.insert(a, b).is_some() {
                return Err(self.error("P072", "Branching TIN boundary"));
            }
        }
        if used.len() != n || boundary.is_empty() || faces.len() + boundary.len() + 2 != 2 * n {
            return Err(self.error("P072", "Use a connected TIN without holes or unused points"));
        }
        let start = *boundary.keys().next().unwrap();
        let mut i = start;
        let mut ring = Vec::new();
        while let Some(next) = boundary.remove(&i) {
            ring.push(xy(i));
            i = next;
        }
        if i != start || !boundary.is_empty() || !simple_outline(&ring) {
            return Err(self.error("P072", "Expected one simple TIN boundary without crossings"));
        }
        let mut contours = Vec::new();
        let mut breaklines = Vec::new();
        let mut marked = BTreeSet::new();
        while matches!(self.peek(), "contour" | "breakline") {
            let contour = self.peek() == "contour";
            self.pos += 1;
            let path = self.physical_list(10001, Self::physical_index)?;
            if path.len() < 2
                || path.windows(2).any(|p| {
                    let (a, b) = (p[0], p[1]);
                    !(edges.contains(&(a, b)) || edges.contains(&(b, a)))
                        || !marked.insert((contour, a.min(b), a.max(b)))
                })
            {
                return Err(self.error(
                    "P072",
                    "Trace distinct TIN edges in each contour or breakline",
                ));
            }
            if contour {
                contours.push(path)
            } else {
                breaklines.push(path)
            }
        }
        self.take("}")?;
        Ok(TerrainTin {
            points,
            faces,
            contours,
            breaklines,
        })
    }
}

// Permit straight boundary subdivisions, including surveyed intermediate points.
fn simple_outline(ring: &[Point]) -> bool {
    let n = ring.len();
    let mut segments = Vec::with_capacity(n);
    for i in 0..n {
        let (a, b, c) = (ring[i], ring[(i + 1) % n], ring[(i + 2) % n]);
        if on(a, b, c) || on(b, c, a) {
            return false;
        }
        segments.push((a.min(b), a.max(b)));
    }
    segments.sort_unstable();
    for (i, &(a, b)) in segments.iter().enumerate() {
        for &(c, d) in &segments[i + 1..] {
            if c.0 > b.0 {
                break;
            }
            if a == c || b == c || b == d {
                continue;
            }
            if on(a, b, c)
                || on(a, b, d)
                || on(c, d, a)
                || on(c, d, b)
                || (cross(a, b, c).signum() * cross(a, b, d).signum() < 0
                    && cross(c, d, a).signum() * cross(c, d, b).signum() < 0)
            {
                return false;
            }
        }
    }
    true
}

// Faces have already passed the single-boundary validation above.
fn outline(t: &TerrainTin) -> Vec<Point> {
    let mut edges = BTreeSet::new();
    for &[a, b, c] in &t.faces {
        for (i, j) in [(a, b), (b, c), (c, a)] {
            if !edges.remove(&(j, i)) {
                edges.insert((i, j));
            }
        }
    }
    let mut next: BTreeMap<_, _> = edges.into_iter().collect();
    let mut i = *next.keys().next().unwrap();
    let mut ring = Vec::new();
    while let Some(j) = next.remove(&i) {
        let [x, y] = t.points[i];
        ring.push((x, y));
        i = j;
    }
    ring
}
