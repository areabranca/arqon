use super::{model, Parser, Result, Room};
use std::collections::BTreeSet;

impl Parser {
    pub(super) fn members(
        &mut self,
        rooms: &[Room],
        walls: &[model::Wall],
        stair: Option<&model::Stair>,
        height: i64,
    ) -> Result<Vec<model::Member>> {
        let mut members = vec![];
        let mut ids = BTreeSet::new();
        for r in rooms {
            ids.insert(r.name.clone());
        }
        for w in walls {
            ids.insert(w.id.clone());
            ids.extend(w.openings.iter().map(|o| o.id.clone()));
        }
        if let Some(s) = stair {
            ids.insert(s.id.clone());
        }
        while let Some(kind) = model::MemberKind::from_token(self.peek()) {
            let pipe = self.name()? == "pipe";
            let id = self.name()?;
            if !ids.insert(id.clone()) {
                return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
            }
            self.take("{")?;
            self.take("at")?;
            let (x, y) = self.pair()?;
            let (width, depth, h, along_x) = if pipe {
                self.take("along")?;
                let along = match self.peek() {
                    "x" => true,
                    "y" => false,
                    _ => return Err(self.error("C002", "Pipe direction must be x or y")),
                };
                self.pos += 1;
                self.take("length")?;
                let length = self.length()?;
                self.take("diameter")?;
                let d = self.length()?;
                if along {
                    (length, d, d, true)
                } else {
                    (d, length, d, false)
                }
            } else {
                self.take("size")?;
                let (w, d) = self.pair()?;
                self.take("height")?;
                (w, d, self.length()?, false)
            };
            self.take("elevation")?;
            let z = self.length()?;
            if width <= 0 || depth <= 0 || h <= 0 {
                return Err(self.error("C003", "Coordination dimensions must be positive"));
            }
            if z < 0 || z + h > height {
                return Err(self.error("C004", "Element must fit between floor and ceiling"));
            }
            self.take("}")?;
            let m = |v: i64| v as f64 / 1000.;
            members.push(model::Member {
                kind,
                id,
                along_x,
                x: m(x),
                y: m(y),
                width: m(width),
                depth: m(depth),
                height: m(h),
                elevation: m(z),
            });
        }
        Ok(members)
    }
}
