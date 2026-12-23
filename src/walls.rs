use super::{Parser, Result, Room};
use std::collections::{BTreeMap, BTreeSet};

struct Wall {
    horizontal: bool,
    axis: i64,
    start: i64,
    end: i64,
    sides: Vec<String>,
    id: String,
    named: bool,
    openings: Vec<Opening>,
}
struct Opening {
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

// Collect collinear edges, split at every endpoint and attach both owners
// to the same segment. All coordinates stay in millimetres.
fn derive(rooms: &[Room]) -> Vec<Wall> {
    let mut lines: BTreeMap<_, Vec<_>> = BTreeMap::new();
    for r in rooms {
        for (horizontal, axis, start, len, side) in [
            (true, r.y, r.x, r.w, "south"),
            (true, r.y + r.d, r.x, r.w, "north"),
            (false, r.x, r.y, r.d, "west"),
            (false, r.x + r.w, r.y, r.d, "east"),
        ] {
            lines.entry((horizontal, axis)).or_default().push((
                start,
                start + len,
                format!("{}.{}", r.name, side),
            ));
        }
    }
    let mut walls = vec![];
    let mut counts = BTreeMap::new();
    for ((horizontal, axis), edges) in lines {
        let points = edges
            .iter()
            .flat_map(|(a, b, _)| [*a, *b])
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect::<Vec<_>>();
        for p in points.windows(2) {
            let (start, end) = (p[0], p[1]);
            let mut sides = edges
                .iter()
                .filter(|(a, b, _)| *a <= start && *b >= end)
                .map(|(_, _, s)| s.clone())
                .collect::<Vec<_>>();
            if sides.is_empty() {
                continue;
            }
            sides.sort();
            let key = sides.join("+");
            let n = counts.entry(key.clone()).or_insert(0);
            *n += 1;
            walls.push(Wall {
                horizontal,
                axis,
                start,
                end,
                sides,
                id: format!("{key}:{n}"),
                named: false,
                openings: vec![],
            });
        }
    }
    walls
}

impl Parser {
    pub(super) fn walls(&mut self, rooms: &[Room], h: i64, t: i64) -> Result<String> {
        let mut walls = derive(rooms);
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
            self.take("}")?;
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
            if width <= 0
                || height <= 0
                || sill < 0
                || sill + height > h
                || 2 * offset < t
                || 2 * (w.end - w.start - offset - width) < t
            {
                return Err(self.error(
                    "W005",
                    &format!(
                        "{id} must fit inside {host} with half a wall thickness clear at each end"
                    ),
                ));
            }
            if w.openings
                .iter()
                .any(|o| offset < o.offset + o.width && o.offset < offset + width)
            {
                return Err(self.error("W006", &format!("{id} overlaps another opening on {host}")));
            }
            w.openings.push(Opening {
                id,
                kind,
                offset,
                width,
                height,
                sill,
            });
            self.take("}")?;
        }
        // Horizontal runs own corner squares. At a shared endpoint only
        // one horizontal segment may cover the square.
        let starts = walls
            .iter()
            .filter(|w| w.horizontal)
            .map(|w| (w.axis, w.start))
            .collect::<BTreeSet<_>>();
        let mut data = vec![];
        for mut w in walls {
            let a = m(w.start);
            let b = m(w.end);
            let half = m(t) / 2.;
            let lo = if w.horizontal { a - half } else { a + half };
            let hi = if w.horizontal && !starts.contains(&(w.axis, w.end)) {
                b + half
            } else {
                b - half
            };
            w.openings.sort_by_key(|o| o.offset);
            if w.end - w.start <= t {
                return Err(self.error("W008","Wall segment too short for this thickness. Check room alignment or reduce thickness"));
            }
            // Non-overlapping rectangles in wall-local elevation.
            let mut pieces = vec![];
            let mut block = |x: f64, end: f64, z: f64, top: f64| {
                if end - x > 1e-9 && top > z {
                    pieces.push(format!(
                        r#"{{"start":{x},"end":{end},"bottom":{z},"top":{top}}}"#
                    ));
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
            let pieces = pieces.join(",");
            let openings = w
                .openings
                .iter()
                .map(|o| {
                    format!(
                        r#"{{"id":"{}","kind":"{}","offset":{},"width":{},"height":{},"sill":{}}}"#,
                        o.id,
                        o.kind,
                        m(o.offset),
                        m(o.width),
                        m(o.height),
                        m(o.sill)
                    )
                })
                .collect::<Vec<_>>()
                .join(",");
            data.push(format!(r#"{{"id":"{}","sides":["{}"],"alongX":{},"axis":{},"start":{a},"end":{b},"solidStart":{lo},"solidEnd":{hi},"thickness":{},"solids":[{pieces}],"openings":[{openings}]}}"#,w.id,w.sides.join("\",\""),w.horizontal,m(w.axis),m(t)));
        }
        Ok(data.join(","))
    }
}
