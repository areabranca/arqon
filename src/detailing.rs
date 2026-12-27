// Sweep an assembly along a centre line. All layers share station indices.
use super::{
    geometry::{cross, dist, metrics, Point},
    model::{Aperture, Detailing, Form, Hosted, WallBand},
    Parser, Result,
};

fn normal(a: Point, b: Point) -> (f64, f64) {
    let n = dist(a, b);
    ((a.1 - b.1) as f64 / n, (b.0 - a.0) as f64 / n)
}
fn interpolate(a: Point, b: Point, t: f64) -> Point {
    (
        (a.0 as f64 + (b.0 - a.0) as f64 * t).round() as i64,
        (a.1 as f64 + (b.1 - a.1) as f64 * t).round() as i64,
    )
}
fn mm(x: f64) -> i64 {
    (x * 1000.).round() as i64
}
fn m(x: i64) -> f64 {
    x as f64 / 1000.
}
fn underside(ring: &[Point], x: i64) -> Option<i64> {
    crate::geometry::edges(ring)
        .filter(|(a, b)| a.0 != b.0 && (a.0.min(b.0)..=a.0.max(b.0)).contains(&x))
        .map(|(a, b)| interpolate(a, b, (x - a.0) as f64 / (b.0 - a.0) as f64).1)
        .min()
}

impl Parser {
    fn centerline(&mut self) -> Result<Vec<Point>> {
        if self.peek() == "path" {
            self.take("path")?;
            self.take("[")?;
            let mut points = vec![self.pair()?];
            while self.peek() == "," {
                self.take(",")?;
                points.push(self.pair()?);
            }
            self.take("]")?;
            return Ok(points);
        }
        self.take("curve")?;
        self.take("center")?;
        let (x, y) = self.pair()?;
        self.take("radius")?;
        let r = self.length()?;
        self.take("start")?;
        let a = self.number()?;
        self.take("sweep")?;
        let sweep = self.number()?;
        self.take("segments")?;
        let n = self.number()?;
        if r <= 0
            || !(2.0..=127.).contains(&n)
            || n.fract() != 0.
            || sweep <= 0.
            || sweep >= 360.
            || sweep / n > 90.
        {
            return Err(self.error(
                "G014",
                "Use positive radius, sweep below 360 and 2–127 segments up to 90 degrees each",
            ));
        }
        Ok((0..=n as usize)
            .map(|i| {
                let t = (a + sweep * i as f64 / n).to_radians();
                (
                    x + (r as f64 * t.cos()).round() as i64,
                    y + (r as f64 * t.sin()).round() as i64,
                )
            })
            .collect())
    }
    pub(super) fn detailed_wall(&mut self, id: String, forms: &[Form]) -> Result<Form> {
        let mut path = self.centerline()?;
        if !(2..=128).contains(&path.len()) || path.windows(2).any(|p| p[0] == p[1]) {
            return Err(self.error("G014", "Use 2–128 distinct successive centre line points"));
        }
        let assembly = self.assembly("assembly")?;
        if assembly.is_empty() {
            return Err(self.error("G014", "Specify a wall assembly"));
        }
        let width = self.catalog.thickness(&assembly);
        self.take("height")?;
        let h = self.length()?;
        if h <= 0 {
            return Err(self.error("G014", "Expected positive wall height"));
        }
        let joins = self.join_run(&mut path, width, forms)?;
        let mut distances = vec![0];
        for p in path.windows(2) {
            distances.push(distances.last().unwrap() + dist(p[0], p[1]).round() as i64);
        }
        let length = *distances.last().unwrap();
        let mut stops = distances.clone();
        let mut trim = None;
        let mut roof = vec![];
        let mut compound = None;
        if self.peek() == "trim" {
            self.take("trim")?;
            let key = self.name()?;
            let Some(g) = forms.iter().find(|f| f.id == key && f.role == "roof") else {
                return Err(self.error("G014", "Declare the trimming roof first"));
            };
            if g.pitch.is_some() {
                compound = Some(g)
            } else {
                let (u, v) = if g.plane == "xz" {
                    (path[0].0, path[0].1)
                } else {
                    (path[0].1, path[0].0)
                };
                if path.len() != 2
                    || !matches!(g.plane.as_str(), "xz" | "yz")
                    || g.shift != [0., 0.]
                    || !g.cuts.is_empty()
                    || (if g.plane == "xz" {
                        path[1].1
                    } else {
                        path[1].0
                    }) != v
                    || 2 * (v - mm(g.at)) < width
                    || 2 * (mm(g.at + g.depth) - v) < width
                {
                    return Err(self.error("G014","Trim needs a straight wall parallel to and fully beneath an unshifted, uncut XZ or YZ roof"));
                }
                let sign = if (if g.plane == "xz" {
                    path[1].0
                } else {
                    path[1].1
                }) > u
                {
                    1
                } else {
                    -1
                };
                roof = g
                    .boundary
                    .iter()
                    .map(|p| ((mm(p[0]) - u) * sign, mm(p[1])))
                    .collect();
                for &(x, _) in &roof {
                    if x > 0 && x < length {
                        stops.push(x)
                    }
                }
                stops.sort();
                stops.dedup();
                for pair in stops.windows(2) {
                    let mid = pair[0] + pair[1];
                    if crate::geometry::edges(&roof)
                        .filter(|(a, b)| 2 * a.0.min(b.0) < mid && 2 * a.0.max(b.0) > mid)
                        .count()
                        != 2
                    {
                        return Err(self.error(
                            "G014",
                            "Roof must cover each wall station with one continuous section",
                        ));
                    }
                }
                if crate::geometry::edges(&roof).any(|(a, b)| a.0 == b.0 && a.0 > 0 && a.0 < length)
                {
                    return Err(self.error("G014", "Stepped roofs need separate walls"));
                }
            }
            trim = Some(key);
        }
        let mut holes = vec![];
        let mut fills = std::collections::BTreeMap::new();
        while self.peek() == "opening" {
            self.take("opening")?;
            let name = self.name()?;
            self.take("at")?;
            let start = self.length()?
                - joins
                    .iter()
                    .find(|j| j.side == "start")
                    .map_or(0, |j| mm(j.setback));
            self.take("width")?;
            let end = start + self.length()?;
            self.take("sill")?;
            let sill = self.length()?;
            self.take("height")?;
            let head = sill + self.length()?;
            let mut margin = 0;
            if self.peek() == "fill" {
                self.take("fill")?;
                let kind = self.name()?;
                self.take("frame")?;
                let frame = self.length()?;
                self.take("depth")?;
                let depth = self.length()?;
                let swing = if self.peek() == "swing" {
                    self.take("swing")?;
                    let hand = self.name()?;
                    if kind != "door"
                        || !matches!(hand.as_str(), "left" | "right")
                        || distances.iter().any(|&s| s > start && s < end)
                    {
                        return Err(self.error(
                            "G016",
                            "Swing needs a door on one straight segment and left or right",
                        ));
                    }
                    crate::model::Swing::from_token(&hand)
                } else {
                    None
                };
                let mut lintel = 0;
                if self.peek() == "lintel" {
                    self.take("lintel")?;
                    lintel = self.length()?;
                    self.take("bearing")?;
                    margin = self.length()?;
                    if lintel <= 0 || margin <= 0 {
                        return Err(self.error("G015", "Use positive lintel height and bearing"));
                    }
                }
                if !matches!(kind.as_str(), "door" | "window")
                    || (kind == "door" && sill != 0)
                    || frame <= 0
                    || frame * 2 >= end - start
                    || frame * 2 >= head - sill
                    || depth <= 0
                    || depth > width
                {
                    return Err(self.error(
                        "G015",
                        "Check fill kind, door sill, frame clearance and depth",
                    ));
                }
                stops.extend([start + frame, end - frame, start - margin, end + margin]);
                fills.insert(name.clone(), (kind, frame, depth, lintel, margin, swing));
            }
            if holes.len() >= 32
                || start - margin <= 0
                || end <= start
                || end + margin >= length
                || sill < 0
                || head <= sill
                || holes.iter().any(|(k, a, b, _, _, m)| {
                    *k == name || (start - margin <= *b + *m && end + margin >= *a - *m)
                })
            {
                return Err(self.error(
                    "G014",
                    "Use up to 32 named, separate openings inside the path",
                ));
            }
            stops.extend([start, end]);
            holes.push((name, start, end, sill, head, margin));
        }
        self.take("}")?;
        stops.sort();
        stops.dedup();
        let mut openings = vec![];
        let mut highest = 0;
        for (name, a, b, sill, head, _) in holes {
            let at = |d| stops.binary_search(&d).unwrap();
            let hosted = fills.remove(&name).map(|(kind, f, d, h, e, swing)| {
                highest = highest.max(head + h);
                Hosted {
                    swing,
                    kind,
                    width: m(b - a),
                    frame: m(f),
                    depth: m(d),
                    inner_start: at(a + f),
                    inner_end: at(b - f),
                    lintel: m(h),
                    bearing: m(e),
                    left: at(a - e),
                    right: at(b + e),
                }
            });
            highest = highest.max(head);
            openings.push(Aperture {
                hosted,
                id: name,
                start: stops.binary_search(&a).unwrap(),
                end: stops.binary_search(&b).unwrap(),
                sill: m(sill),
                head: m(head),
            });
        }
        let mut heights = vec![];
        for &d in &stops {
            let top = if compound.is_some() {
                h
            } else if trim.is_some() {
                underside(&roof, d).unwrap_or(0)
            } else {
                h
            };
            if top <= highest || top > h {
                return Err(self.error("G014","Wall stock must cover the roof and every opening head must clear the lowest soffit"));
            }
            heights.push(top);
        }
        // Intersect successive offset lines at each joint. Limit acute spikes.
        let mut bisectors = vec![];
        for (i, &p) in path.iter().enumerate() {
            let a = if i == 0 {
                normal(p, path[1])
            } else {
                normal(path[i - 1], p)
            };
            let b = if i + 1 == path.len() {
                a
            } else {
                normal(p, path[i + 1])
            };
            let denom = 1. + a.0 * b.0 + a.1 * b.1;
            if denom < 0.125 {
                return Err(self.error("G014", "Mitre exceeds four times the offset"));
            }
            bisectors.push(((a.0 + b.0) / denom, (a.1 + b.1) / denom));
        }
        // Intersect each offset edge with the host face at an angled end.
        for join in &joins {
            let i = if join.side == "start" {
                0
            } else {
                path.len() - 1
            };
            let j = if i == 0 { 1 } else { i - 1 };
            let (a, b) = bisectors[i];
            let host = forms
                .iter()
                .find(|f| f.id == join.host)
                .unwrap()
                .detailing
                .as_ref()
                .unwrap();
            let line = &host.layers[0].stations;
            let horizontal = line[0][1] == line.last().unwrap()[1];
            let dx = (path[j].0 - path[i].0) as f64;
            let dy = (path[j].1 - path[i].1) as f64;
            bisectors[i] = if horizontal {
                (a - b * dx / dy, 0.)
            } else {
                (0., b - a * dy / dx)
            };
        }
        let offset = |d: f64| {
            path.iter()
                .zip(&bisectors)
                .map(|(&(x, y), &(a, b))| (x + (a * d).round() as i64, y + (b * d).round() as i64))
                .collect::<Vec<_>>()
        };
        let mut pos = -(width as f64 / 2.).floor();
        let mut right = offset(pos);
        let outline = self.valid_ring(
            right
                .iter()
                .copied()
                .chain(offset(pos + width as f64).into_iter().rev())
                .collect(),
        )?;
        let sample = |line: &[Point], d: i64| {
            let i = distances.partition_point(|&v| v < d).max(1);
            interpolate(
                line[i - 1],
                line[i],
                (d - distances[i - 1]) as f64 / (distances[i] - distances[i - 1]) as f64,
            )
        };
        let mut layers = vec![];
        let mut volume = 0.;
        for (material, depth) in self.catalog.assemblies[&assembly].clone() {
            pos += depth as f64;
            let left = offset(pos);
            let points: Vec<_> = stops
                .iter()
                .map(|&d| (sample(&right, d), sample(&left, d)))
                .collect();
            let mut net = 0.;
            let mut caps = vec![];
            for (i, pair) in points.windows(2).enumerate() {
                let [(a, d), (b, c)] = [pair[0], pair[1]];
                let s = cross(a, b, c);
                let t = cross(a, c, d);
                if s <= 0 || t <= 0 || cross(b, c, d) <= 0 || cross(d, a, b) <= 0 {
                    return Err(self.error(
                        "G014",
                        "Wall layer folds or collapses at this bend or opening",
                    ));
                }
                let cut = openings
                    .iter()
                    .find(|o| o.start <= i && i < o.end)
                    .map_or(0, |o| mm(o.head - o.sill));
                let cut = cut
                    + openings
                        .iter()
                        .filter_map(|o| o.hosted.as_ref())
                        .find(|f| f.left <= i && i < f.right)
                        .map_or(0, |f| mm(f.lintel));
                if let Some(g) = compound {
                    let Some((triangles, gross)) = crate::crown::roof_cell(g, [a, b, c, d]) else {
                        return Err(self.error("G016", "Roof footprint must cover every wall layer"));
                    };
                    if triangles.is_empty()
                        || triangles
                            .iter()
                            .flatten()
                            .any(|p| p[2] <= m(highest) || p[2] > m(h) + 1e-9)
                    {
                        return Err(self.error(
                            "G016",
                            "Check stock height and aperture clearance under the roof",
                        ));
                    }
                    net += gross - (s + t) as f64 * cut as f64 / 2e9;
                    caps.push(triangles);
                    continue;
                }
                let u = heights[i] - cut;
                let v = heights[i + 1] - cut;
                net += (s * (u + 2 * v) as i128 + t * (2 * u + v) as i128) as f64 / 6e9;
            }
            let stations = points
                .iter()
                .zip(&heights)
                .map(|(&((x, y), (u, v)), &h)| [m(x), m(y), m(u), m(v), m(h)])
                .collect();
            self.catalog.band(&id, &material, depth, net);
            layers.push(WallBand {
                crown: compound.map(|_| caps),
                material,
                thickness: m(depth),
                volume: net,
                stations,
            });
            volume += net;
            right = left;
        }
        Ok(Form {
            pitch: None,
            id,
            role: "wall".into(),
            plane: "xy".into(),
            at: 0.,
            depth: m(h),
            shift: [0., 0.],
            boundary: metrics(&outline).0,
            cuts: vec![],
            volume,
            ifc_id: None,
            detailing: Some(Detailing {
                chainage: Some(stops.iter().map(|&s| m(s)).collect()),
                joins: (!joins.is_empty()).then_some(joins),
                assembly,
                trim,
                layers,
                openings,
            }),
        })
    }
}
