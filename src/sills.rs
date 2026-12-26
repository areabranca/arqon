//! Sills below windows and at the foot of doors.
use super::{model, shutters::indoor_side, Parser, Result, Room};
use std::collections::BTreeSet;

const THICKNESS: i64 = 30;
/// Default projection of a window sill beyond the outer face, for the drip.
const OVERHANG: i64 = 40;

fn mm(v: f64) -> i64 {
    (v * 1000.).round() as i64
}
fn m(v: i64) -> f64 {
    v as f64 / 1000.
}
/// Area of a rectangle that lies in solid wall.
fn covered(solids: &[model::Solid], start: f64, end: f64, bottom: f64, top: f64) -> f64 {
    solids
        .iter()
        .map(|p| {
            (p.end.min(end) - p.start.max(start)).max(0.)
                * (p.top.min(top) - p.bottom.max(bottom)).max(0.)
        })
        .sum()
}
/// Remove a rectangle from wall-local pieces. Returns the area that was really there.
fn cut(solids: &mut Vec<model::Solid>, start: f64, end: f64, bottom: f64, top: f64) -> f64 {
    let mut removed = 0.;
    let mut kept = vec![];
    for p in solids.drain(..) {
        let (a, b) = (p.start.max(start), p.end.min(end));
        let (c, d) = (p.bottom.max(bottom), p.top.min(top));
        if b - a < 1e-9 || d - c < 1e-9 {
            kept.push(p);
            continue;
        }
        removed += (b - a) * (d - c);
        for (start, end, bottom, top) in [
            (p.start, a, p.bottom, p.top),
            (a, b, p.bottom, c),
            (a, b, d, p.top),
            (b, p.end, p.bottom, p.top),
        ] {
            if end - start > 1e-9 && top - bottom > 1e-9 {
                kept.push(model::Solid {
                    start,
                    end,
                    bottom,
                    top,
                });
            }
        }
    }
    *solids = kept;
    removed
}

impl Parser {
    fn measure(&mut self, key: &str) -> Result<Option<i64>> {
        if self.peek() != key {
            return Ok(None);
        }
        self.take(key)?;
        let v = self.length()?;
        if v < 0 {
            return Err(self.error("K002", "Sill dimensions cannot be negative"));
        }
        Ok(Some(v))
    }
    pub(super) fn sill(
        &mut self,
        rooms: &[Room],
        walls: &[model::Wall],
        ids: &mut BTreeSet<String>,
        found: &[model::Sill],
    ) -> Result<model::Sill> {
        self.take("sill")?;
        let id = self.name()?;
        if !ids.insert(id.clone()) {
            return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
        }
        self.take("{")?;
        self.take("host")?;
        let token = self.pos;
        let host = self.peek().to_owned();
        let (w, o) = walls
            .iter()
            .find_map(|w| w.openings.iter().find(|o| o.id == host).map(|o| (w, o)))
            .ok_or_else(|| self.error("K001", "Expected a window or door on this floor"))?;
        if found.iter().any(|s| s.host == host) {
            return Err(self.error("K001", "This opening already has a sill"));
        }
        self.pos += 1;
        let foot = mm(o.sill);
        let indoor = indoor_side(rooms, w, o.offset + o.width / 2.);
        let thickness = self.measure("thickness")?.unwrap_or(THICKNESS);
        let overhang = self
            .measure("overhang")?
            .unwrap_or(if foot > 0 && indoor != 0. {
                OVERHANG
            } else {
                0
            });
        let inside = self.measure("inside")?.unwrap_or(0);
        let ears = self.measure("ears")?.unwrap_or(0);
        let raise_token = self.pos;
        let raise = self.measure("raise")?;
        if raise.is_some() && foot > 0 {
            self.pos = raise_token;
            return Err(self.error("K002", "Only a sill at floor level can be raised"));
        }
        if thickness == 0 {
            self.pos = token;
            return Err(self.error("K002", "Sill thickness must be positive"));
        }
        if indoor == 0. && overhang + inside > 0 {
            self.pos = token;
            return Err(self.error(
                "K004",
                "A sill can project only between a room and the outside",
            ));
        }
        let material_id = if self.peek() == "material" {
            self.take("material")?;
            Some(self.material_name()?)
        } else {
            None
        };
        let embedded = foot > 0;
        let (start, width) = (o.offset - m(ears), o.width + 2. * m(ears));
        if embedded {
            // The stone needs masonry below the opening and beside it, clear of other cuts.
            let a = w.start + start;
            let (low, high) = (m(foot - thickness), m(foot));
            let there = covered(&w.solids, a, a + width, low, high);
            if foot < thickness || (there - width * m(thickness)).abs() > 1e-6 {
                self.pos = token;
                return Err(self.error(
                    "K003",
                    "The sill does not fit in the wall below the opening",
                ));
            }
        } else if start < 0. || start + width > w.end - w.start {
            self.pos = token;
            return Err(self.error("K003", "The sill is longer than its wall"));
        }
        self.take("}")?;
        Ok(model::Sill {
            material_id,
            id,
            host,
            wall: w.id.clone(),
            kind: o.kind,
            offset: m(mm(start)),
            width: m(mm(width)),
            depth: m(mm(w.thickness) + overhang + inside),
            // Across the wall, positive towards its left side.
            across: indoor * m(inside - overhang) / 2.,
            thickness: m(thickness),
            top: m(foot + raise.unwrap_or(0)),
            embedded,
        })
    }
    /// Stone in the wall replaces its masonry.
    pub(super) fn bed(&mut self, walls: &mut [model::Wall], sills: &[model::Sill]) -> Result<()> {
        for s in sills.iter().filter(|s| s.embedded) {
            let w = walls
                .iter_mut()
                .find(|w| w.id == s.wall)
                .expect("sill host wall");
            let a = w.start + s.offset;
            let area = s.width * s.thickness;
            let there = cut(&mut w.solids, a, a + s.width, s.top - s.thickness, s.top);
            if (there - area).abs() > 1e-6 {
                return Err(self.error("K003", &format!("{} overlaps another sill or box", s.id)));
            }
            w.net_area -= area;
            self.catalog.carve(&w.id, area);
        }
        Ok(())
    }
}
