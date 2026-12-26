use super::{Parser, Result, Room};
use crate::model;
use std::collections::{BTreeMap, BTreeSet};

struct Wall {
    ifc_id: Option<String>,
    base: i64,
    slope: [f64; 2],
    trim: [f64; 2],
    assembly: String,
    a: Point,
    b: Point,
    h: i64,
    t: i64,
    joints: Vec<(f64, String, i64)>,
    horizontal: bool,
    axis: i64,
    start: i64,
    end: i64,
    sides: Vec<String>,
    id: String,
    named: bool,
    openings: Vec<Opening>,
}
pub(super) struct LocalOpening {
    line: usize,
    side: String,
    host: String,
    opening: Opening,
}
struct Opening {
    ifc_id: Option<String>,
    swing: Option<model::Swing>,
    frame: Option<i64>,
    family: Option<model::OpeningFamily>,
    id: String,
    kind: String,
    offset: i64,
    width: i64,
    height: i64,
    sill: i64,
}
fn m(n: i64) -> f64 {
    n as f64 / 1000.
}

use crate::geometry::{cross, dist, edges, on, Point};
fn segment(a: Point, b: Point, h: i64, t: i64) -> Wall {
    let horizontal = a.1 == b.1;
    let (start, axis) = if horizontal && a < b {
        (a.0, a.1)
    } else if a.0 == b.0 && a < b {
        (a.1, a.0)
    } else {
        (0, 0)
    };
    Wall {
        ifc_id: None,
        base: 0,
        slope: [0.; 2],
        trim: [0.; 2],
        assembly: String::new(),
        a,
        b,
        h,
        t,
        joints: vec![],
        horizontal,
        axis,
        start,
        end: start + dist(a, b).round() as i64,
        sides: vec![],
        id: String::new(),
        named: false,
        openings: vec![],
    }
}
fn derive(rooms: &[Room], h: i64, t: i64) -> Vec<Wall> {
    let mut spans = BTreeMap::new();
    let vertices = rooms
        .iter()
        .filter(|r| r.kind == "room")
        .flat_map(|r| r.points.iter().copied())
        .collect::<BTreeSet<_>>();
    for room in rooms.iter().filter(|r| r.kind == "room") {
        for (i, (a, b)) in edges(&room.points).enumerate() {
            let side = if room.poly {
                format!("edge{}", i + 1)
            } else {
                ["south", "east", "north", "west"][i].to_owned()
            };
            let points = vertices
                .iter()
                .copied()
                .filter(|p| on(a, b, *p))
                .collect::<Vec<_>>();
            for pair in points.windows(2) {
                let w = spans
                    .entry((pair[0], pair[1]))
                    .or_insert_with(|| segment(pair[0], pair[1], h, t));
                w.sides.push(format!("{}.{}", room.name, side));
            }
        }
    }
    let mut counts = BTreeMap::new();
    spans
        .into_values()
        .map(|mut w| {
            w.sides.sort();
            let key = w.sides.join("+");
            let n = counts.entry(key.clone()).or_insert(0);
            *n += 1;
            w.id = format!("{key}:{n}");
            w
        })
        .collect()
}

// Only intersecting vertical interiors can form a physical junction.
// Stacked segments may share a face, including along coincident axes.
fn common_height(a: &Wall, b: &Wall) -> bool {
    a.base < b.base + b.h && b.base < a.base + a.h
}

// Distances in mm from each design endpoint towards the interior.
// A negative trim extends the through wall to the far face of its neighbour.
fn join(u: &mut Wall, v: &mut Wall, wrap: bool) -> bool {
    let Some(&(x, _, _)) = u.joints.last().filter(|j| j.1 == v.id) else {
        return true;
    };
    let y = v.joints.last().unwrap().0;
    let endpoint = |w: &Wall, d: f64| {
        if d.abs() < 1e-6 {
            Some(0)
        } else if (dist(w.a, w.b) - d).abs() < 1e-6 {
            Some(1)
        } else {
            None
        }
    };
    let (a, b) = (endpoint(u, x), endpoint(v, y));
    if a.is_some_and(|i| u.slope[i] != 0.) || b.is_some_and(|i| v.slope[i] != 0.) {
        return false;
    }
    let direction = |w: &Wall, i: Option<usize>| {
        let sign = if i == Some(1) { -1. } else { 1. };
        ((w.b.0 - w.a.0) as f64 * sign, (w.b.1 - w.a.1) as f64 * sign)
    };
    let ((dx, dy), (ex, ey)) = (direction(u, a), direction(v, b));
    let dot = dx * ex + dy * ey;
    let continuous = wrap
        && a.is_some()
        && b.is_some()
        && a != b
        && !u.assembly.is_empty()
        && u.assembly == v.assembly;
    if dot != 0. || continuous {
        let (Some(i), Some(j)) = (a, b) else {
            return false;
        };
        if u.t != v.t || u.trim[i] != 0. || v.trim[j] != 0. {
            return false;
        }
        // Bisector in each host's local frame. Both local axes flip at the end.
        let k = (dist(u.a, u.b) * dist(v.a, v.b) + dot) / (dx * ey - dy * ex);
        if !k.is_finite() || k.abs() > 10. {
            return false;
        }
        u.slope[i] = k;
        v.slope[j] = -k;
        return true;
    }
    let (tu, tv) = (u.t as f64 / 2., v.t as f64 / 2.);
    match (a, b) {
        (Some(i), Some(j)) => {
            if u.trim[i] != 0. || v.trim[j] != 0. {
                return false;
            }
            // Prefer the thicker wall. On ties choose the axis closest to X
            // (positive slope first at 45 degrees), independent of naming.
            let priority = |w: &Wall| {
                let x = w.b.0 - w.a.0;
                let y = w.b.1 - w.a.1;
                (w.t, x.abs() > y.abs(), x.signum() * y.signum())
            };
            let first = priority(u) > priority(v);
            u.trim[i] = if first { -tv } else { tv };
            v.trim[j] = if first { tu } else { -tu };
        }
        (Some(i), None) if u.trim[i] == 0. => u.trim[i] = tv,
        (None, Some(j)) if v.trim[j] == 0. => v.trim[j] = tu,
        _ => return false,
    }
    true
}

// Separating-axis test for the trimmed wall footprints, including near misses
// where the centre lines never intersect. Face contact is allowed.
fn penetrates(a: &Wall, b: &Wall) -> bool {
    fn corners(w: &Wall) -> [(f64, f64); 4] {
        let l = dist(w.a, w.b);
        let (x, y) = ((w.b.0 - w.a.0) as f64 / l, (w.b.1 - w.a.1) as f64 / l);
        let (lo, hi, r) = (w.trim[0], l - w.trim[1], w.t as f64 / 2.);
        [
            (lo + w.slope[0] * r, r),
            (hi + w.slope[1] * r, r),
            (hi - w.slope[1] * r, -r),
            (lo - w.slope[0] * r, -r),
        ]
        .map(|(s, t)| (w.a.0 as f64 + x * s - y * t, w.a.1 as f64 + y * s + x * t))
    }
    let (p, q) = (corners(a), corners(b));
    for polygon in [p, q] {
        for i in 0..4 {
            let ((x, y), (xx, yy)) = (polygon[i], polygon[(i + 1) % 4]);
            let len = (xx - x).hypot(yy - y);
            let (u, v) = ((y - yy) / len, (xx - x) / len);
            let range = |points: &[(f64, f64)]| {
                points
                    .iter()
                    .fold((f64::INFINITY, f64::NEG_INFINITY), |(lo, hi), (a, b)| {
                        let d = a * u + b * v;
                        (lo.min(d), hi.max(d))
                    })
            };
            let ((s, t), (m, n)) = (range(&p), range(&q));
            if t.min(n) - s.max(m) <= 1e-6 {
                return false;
            }
        }
    }
    true
}

// Centre-line intersections are recorded in each host's own coordinate system.
// Keep the host intact so an opening keeps its offset across a new junction.
fn link(u: &mut Wall, v: &mut Wall) -> bool {
    let (a, b, c, d) = (u.a, u.b, v.a, v.b);
    let den = cross(a, b, d) - cross(a, b, c);
    if den == 0 {
        return cross(a, b, c) != 0 || a.min(b).max(c.min(d)) >= a.max(b).min(c.max(d));
    }
    let x = cross(c, d, a) as f64 / den as f64;
    let y = -(cross(a, b, c) as f64) / den as f64;
    if (0.0..=1.).contains(&x) && (0.0..=1.).contains(&y) {
        u.joints.push((dist(a, b) * x.abs(), v.id.clone(), v.t));
        v.joints.push((dist(c, d) * y.abs(), u.id.clone(), u.t));
    }
    true
}
impl Parser {
    pub(super) fn source_ifc(&mut self) -> Result<Option<String>> {
        if self.peek() != "ifc" {
            return Ok(None);
        }
        self.take("ifc")?;
        let id = self
            .peek()
            .strip_prefix('"')
            .and_then(|s| s.strip_suffix('"'))
            .unwrap_or("")
            .to_string();
        if id.len() != 22
            || !matches!(id.as_bytes()[0], b'0'..=b'3')
            || !id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'$'))
        {
            return Err(self.error("I001", "Expected a quoted IFC GlobalId"));
        }
        if !self.ifc_ids.insert(id.clone()) {
            return Err(self.error("I002", "Duplicate IFC GlobalId"));
        }
        self.pos += 1;
        Ok(Some(id))
    }

    fn at_line(&self, line: usize, code: &str, message: &str) -> model::Diagnostic {
        model::Diagnostic {
            line,
            ..self.error(code, message)
        }
    }
    pub(super) fn read_local_openings(&mut self, name: &str) -> Result<Vec<LocalOpening>> {
        let mut openings = Vec::new();
        let mut names = BTreeSet::new();
        while matches!(self.peek(), "door" | "window") {
            let line = self.tokens[self.pos].0;
            let kind = self.name()?;
            let id = self.name()?;
            if !names.insert(id.clone()) {
                return Err(self.error("C006", "Duplicate opening in component"));
            }
            self.take("{")?;
            self.take("side")?;
            let side = self.name()?;
            if !matches!(side.as_str(), "north" | "south" | "east" | "west") {
                return Err(self.error("C007", "Expected north, south, east or west"));
            }
            let opening = self.read_opening(format!("{name}_{id}"), kind)?;
            if opening.offset < 0 || opening.width <= 0 || opening.height <= 0 || opening.sill < 0 {
                return Err(self.error("W005", "Invalid component opening dimensions"));
            }
            self.take("}")?;
            openings.push(LocalOpening {
                line,
                side: format!("{name}.{side}"),
                host: format!("{name}_{side}"),
                opening,
            });
        }
        if matches!(self.peek(), "instance" | "component") {
            return Err(self.error("C008", "Nested or recursive components are not supported"));
        }
        Ok(openings)
    }
    fn read_opening(&mut self, id: String, kind: String) -> Result<Opening> {
        self.take("offset")?;
        let offset = self.length()?;
        self.take("width")?;
        let width = self.length()?;
        self.take("height")?;
        let height = self.length()?;
        let sill = if kind == "window" {
            self.take("sill")?;
            self.length()?
        } else {
            0
        };
        let swing = if kind == "door" && self.peek() == "swing" {
            self.take("swing")?;
            let value = model::Swing::from_token(self.peek())
                .ok_or_else(|| self.error("D001", "Expected left or right"))?;
            self.pos += 1;
            Some(value)
        } else {
            None
        };
        let mut family = None;
        let frame = if self.peek() == "frame" {
            self.take("frame")?;
            let f = self.length()?;
            if self.peek() == "family" {
                self.take("family")?;
                family = Some(
                    model::OpeningFamily::from_token(&self.name()?)
                        .ok_or_else(|| self.error("D006", "Expected single or double"))?,
                );
                if kind == "door"
                    && matches!(family, Some(model::OpeningFamily::Double))
                    && swing.is_some()
                {
                    return Err(self.error(
                        "D005",
                        "Double doors use a closed pair without a swing declaration",
                    ));
                }
            }
            let mullion = kind == "window" && !matches!(family, Some(model::OpeningFamily::Single));
            let (across, up) = (
                if mullion { 3 } else { 2 },
                if kind == "window" { 2 } else { 1 },
            );
            if f <= 0 || f * across >= width || f * up >= height {
                return Err(self.error("D002", "Frame must leave positive clear dimensions"));
            }
            Some(f)
        } else {
            None
        };
        Ok(Opening {
            ifc_id: None,
            swing,
            frame,
            family,
            id,
            kind,
            offset,
            width,
            height,
            sill,
        })
    }
    fn place_opening(&self, w: &mut Wall, opening: Opening) -> Result<()> {
        let Opening {
            ref id,
            offset,
            width,
            height,
            sill,
            ..
        } = opening;
        let host = &w.id;
        let t = w.t;
        if width <= 0
            || height <= 0
            || sill < 0
            || sill + height > w.h
            || 2 * offset < t
            || dist(w.a, w.b) < (offset + width) as f64 + t as f64 / 2.
        {
            return Err(self.error(
                "W005",
                &format!(
                    "{id} must fit inside {host} with half a wall thickness clear at each end"
                ),
            ));
        }
        if w.joints.iter().any(|(x, _, th)| {
            *x > 0.
                && *x < dist(w.a, w.b)
                && *x + (*th as f64) / 2. > offset as f64
                && *x - (*th as f64) / 2. < ((offset + width) as f64)
        }) {
            return Err(self.error("W011", "Opening crosses a wall junction"));
        }
        if w.openings
            .iter()
            .any(|o| offset < o.offset + o.width && o.offset < offset + width)
        {
            return Err(self.error("W006", &format!("{id} overlaps another opening on {host}")));
        }
        w.openings.push(opening);
        Ok(())
    }
    pub(super) fn walls(
        &mut self,
        rooms: &[Room],
        h: i64,
        t: i64,
        pending: Vec<LocalOpening>,
        physical: bool,
        wrap: bool,
    ) -> Result<Vec<model::Wall>> {
        let mut walls = if physical {
            Vec::new()
        } else {
            derive(rooms, h, t)
        };
        for wall in &mut walls {
            wall.assembly = self.catalog.defaults[usize::from(wall.sides.len() == 2)].clone();
            if !wall.assembly.is_empty() {
                wall.t = self.catalog.thickness(&wall.assembly)
            }
        }
        let mut ids = rooms
            .iter()
            .map(|r| r.name.clone())
            .collect::<BTreeSet<_>>();
        while self.peek() == "wall" {
            self.take("wall")?;
            let id = self.name()?;
            if !ids.insert(id.clone()) {
                return Err(self.error("W001", "Duplicate entity name"));
            }
            self.take("{")?;
            if self.peek() == "from" {
                self.take("from")?;
                let a = self.pair()?;
                self.take("to")?;
                let b = self.pair()?;
                let mut wall = segment(a, b, h, t);
                if physical && self.peek() == "base" {
                    self.take("base")?;
                    wall.base = self.length()?;
                }
                if self.peek() == "height" {
                    self.take("height")?;
                    wall.h = self.length()?
                }
                if self.peek() == "assembly" {
                    wall.assembly = self.assembly("assembly")?;
                    wall.t = self.catalog.thickness(&wall.assembly);
                } else if self.peek() == "thickness" {
                    self.take("thickness")?;
                    wall.t = self.length()?
                }
                if a == b || wall.h <= 0 || wall.h + wall.base > h || wall.t <= 0 {
                    return Err(self.error(
                        "W009",
                        "Invalid independent wall dimensions or height exceeds floor",
                    ));
                }
                if physical {
                    wall.ifc_id = self.source_ifc()?;
                }
                wall.named = true;
                wall.id = id;
                walls.push(wall);
                self.take("}")?;
                continue;
            }
            if physical {
                return Err(self.error("B005", "Explicit walls need from and to coordinates"));
            }
            self.take("side")?;
            let room = self.name()?;
            let side = self.name()?;
            let key = format!("{room}.{side}");
            let mut matches = walls
                .iter_mut()
                .filter(|w| w.sides.contains(&key))
                .collect::<Vec<_>>();
            if self.peek() == "at" {
                self.take("at")?;
                let offset = self.length()?;
                if let Some(r) = rooms.iter().find(|r| r.name == room) {
                    matches.retain(|w| {
                        if r.poly {
                            let Some(n) = side
                                .strip_prefix("edge")
                                .and_then(|v| v.parse::<usize>().ok())
                            else {
                                return false;
                            };
                            let (a, b) = edges(&r.points).nth(n - 1).unwrap();
                            let p = a.min(b);
                            return dist(p, w.a) <= offset as f64 && (offset as f64) < dist(p, w.b);
                        }
                        let v = offset + if w.horizontal { r.x } else { r.y };
                        w.start <= v && v < w.end
                    });
                }
            }
            if matches.len() != 1 {
                return Err(self.error(
                    "W002",
                    "Expected one wall segment. Check the side or add at <length> for a split side",
                ));
            }
            let w = &mut matches[0];
            if w.named {
                return Err(self.error("W003", "This wall already has a name"));
            }
            w.id = id;
            w.named = true;
            if self.peek() == "assembly" {
                w.assembly = self.assembly("assembly")?;
                w.t = self.catalog.thickness(&w.assembly)
            } else if self.peek() == "thickness" {
                w.assembly.clear();
                self.take("thickness")?;
                w.t = self.length()?;
                if w.t <= 0 {
                    return Err(self.error("W007", "Thickness must be positive"));
                }
            }
            self.take("}")?;
        }
        // Finalize names before linking so joints always reference the public IDs.
        let mut local_hosts = BTreeMap::new();
        let mut placements = Vec::new();
        for local in pending {
            let LocalOpening {
                line,
                side,
                host,
                opening,
            } = local;
            let index = if let Some(index) = local_hosts.get(&side) {
                *index
            } else {
                let mut matches = walls
                    .iter_mut()
                    .enumerate()
                    .filter(|(_, w)| w.sides.contains(&side));
                let Some((index, w)) = matches.next() else {
                    return Err(self.at_line(line, "C005", &format!("Missing side {side}")));
                };
                if matches.next().is_some() || w.named {
                    return Err(self.at_line(
                        line,
                        "C005",
                        &format!("{side} needs a single unclaimed host wall"),
                    ));
                }
                if !ids.insert(host.clone()) {
                    return Err(self.at_line(line, "W001", "Duplicate generated wall name"));
                }
                w.id = host;
                w.named = true;
                local_hosts.insert(side.clone(), index);
                index
            };
            if !ids.insert(opening.id.clone()) {
                return Err(self.at_line(line, "W001", "Duplicate generated opening name"));
            }
            placements.push((index, line, side, opening));
        }
        for i in 0..walls.len() {
            let (before, tail) = walls.split_at_mut(i);
            for v in before {
                if physical && !common_height(&tail[0], v) {
                    continue;
                }
                if !link(&mut tail[0], v) {
                    return Err(self.error("W010", "Independent wall overlaps an existing wall"));
                }
                if physical && !join(&mut tail[0], v, wrap) {
                    return Err(self.error(
                        "B006",
                        "Use right-angle L/T or equal-width mitred L joins. Split crossings",
                    ));
                }
            }
        }
        if physical {
            for (i, w) in walls.iter().enumerate() {
                if w.trim[0] + w.trim[1] + (w.slope[1] - w.slope[0]).abs() * w.t as f64 / 2.
                    >= dist(w.a, w.b)
                {
                    return Err(self.error("B007", "Junctions consume the wall"));
                }
                if walls[..i]
                    .iter()
                    .any(|v| common_height(w, v) && penetrates(w, v))
                {
                    return Err(self.error(
                        "B008",
                        "Wall solids overlap. Align centre lines or adjust thickness",
                    ));
                }
            }
        }
        for (index, line, side, opening) in placements {
            let w = &mut walls[index];
            self.place_opening(w, opening).map_err(|mut d| {
                d.line = line;
                d.message = format!("{side}: {}", d.message);
                d
            })?;
        }
        while matches!(self.peek(), "door" | "window") {
            let kind = self.name()?;
            let id = self.name()?;
            if !ids.insert(id.clone()) {
                return Err(self.error("W001", "Duplicate entity name"));
            }
            self.take("{")?;
            self.take("host")?;
            let host = self.name()?;
            let w = walls
                .iter_mut()
                .find(|w| w.id == host)
                .ok_or_else(|| self.error("W004", "Unknown host wall"))?;
            let mut opening = self.read_opening(id, kind)?;
            if physical {
                opening.ifc_id = self.source_ifc()?;
            }
            self.place_opening(w, opening)?;
            self.take("}")?;
        }
        let mut data = vec![];
        for mut w in walls {
            let t = w.t;
            let h = w.h;
            let a = m(w.start);
            let b = a + dist(w.a, w.b) / 1000.;
            let lo = a + w.trim[0] / 1000.;
            let hi = b - w.trim[1] / 1000.;
            if w.openings.iter().any(|o| {
                (o.offset as f64) < w.trim[0] + w.slope[0].abs() * w.t as f64 / 2.
                    || ((o.offset + o.width) as f64)
                        > dist(w.a, w.b) - w.trim[1] - w.slope[1].abs() * w.t as f64 / 2.
            }) {
                return Err(self.error("B009", "Opening crosses a trimmed wall end"));
            }
            let joints = w
                .joints
                .into_iter()
                .map(|(x, wall, _)| model::Joint {
                    wall,
                    offset: x / 1000.,
                })
                .collect();
            w.openings.sort_by_key(|o| o.offset);
            if w.end - w.start <= t {
                return Err(self.error("W008","Wall segment too short for this thickness. Check room alignment or reduce thickness"));
            }
            // Non-overlapping rectangles in wall-local elevation.
            let mut pieces = vec![];
            let mut block = |x: f64, end: f64, z: f64, top: f64| {
                if end - x > 1e-9 && top > z {
                    pieces.push(model::Solid {
                        start: x,
                        end,
                        bottom: z,
                        top,
                    });
                }
            };
            let mut cursor = lo;
            for o in &w.openings {
                let x = m(w.start + o.offset);
                let end = m(w.start + o.offset + o.width);
                block(cursor, x, 0., m(h));
                block(x, end, 0., m(o.sill));
                block(x, end, m(o.sill + o.height), m(h));
                cursor = end;
            }
            block(cursor, hi, 0., m(h));
            let net = (hi - lo) * m(h)
                - w.openings
                    .iter()
                    .map(|o| m(o.width) * m(o.height))
                    .sum::<f64>();
            self.catalog
                .wall(&w.id, &w.assembly, net, (w.slope[1] - w.slope[0]) * m(h));
            let assembly = super::reference(&w.assembly);
            let openings = w
                .openings
                .into_iter()
                .map(|o| model::Opening {
                    ifc_id: o.ifc_id,
                    id: o.id,
                    kind: model::OpeningKind::from_token(&o.kind).expect("parsed opening kind"),
                    offset: m(o.offset),
                    width: m(o.width),
                    height: m(o.height),
                    sill: m(o.sill),
                    swing: o.swing,
                    frame: o.frame.map(m),
                    family: o.family,
                })
                .collect();
            data.push(model::Wall {
                ifc_id: w.ifc_id,
                base_offset: (w.base != 0).then_some(m(w.base)),
                id: w.id,
                assembly,
                net_area: net,
                sides: w.sides,
                from: [m(w.a.0), m(w.a.1)],
                to: [m(w.b.0), m(w.b.1)],
                height: m(h),
                joints,
                along_x: w.horizontal,
                axis: m(w.axis),
                start: a,
                end: b,
                mitre: (w.slope != [0.; 2]).then_some(w.slope),
                solid_start: lo,
                solid_end: hi,
                thickness: m(t),
                solids: pieces,
                openings,
            });
        }
        Ok(data)
    }
}

// Full axis-aligned envelopes, including opening voids. Half-millimetre faces
// are exact in doubled integer coordinates. Touching is permitted.
pub(super) fn clear_below(w: &model::Wall, base: i64, lower: &model::Floor) -> bool {
    fn bounds(w: &model::Wall) -> Option<[(i64, i64); 2]> {
        let mm = |x: f64| (x * 1000.).round() as i64;
        if w.ifc_id.is_none()
            || w.mitre.is_some()
            || w.solid_start != w.start
            || w.solid_end != w.end
            || (w.from[0] != w.to[0] && w.from[1] != w.to[1])
        {
            return None;
        }
        Some([0, 1].map(|i| {
            let (a, b) = (2 * mm(w.from[i]), 2 * mm(w.to[i]));
            let pad = if a == b { mm(w.thickness) } else { 0 };
            (a.min(b) - pad, a.max(b) + pad)
        }))
    }
    let Some(a) = bounds(w) else { return false };
    lower.walls.iter().all(|v| {
        let top = ((v.base_offset.unwrap_or(0.) + v.height) * 1000.).round() as i64;
        top <= base
            || bounds(v).is_some_and(|b| (0..2).any(|i| a[i].1 <= b[i].0 || b[i].1 <= a[i].0))
    })
}
