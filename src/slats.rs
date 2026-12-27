//! Vertical slat screens. One statement places a repeating rhythm of upright pieces.
use super::{model, Parser, Result};
use std::collections::BTreeSet;

/// Keep a screen small enough for the browser and the IFC file.
const MAX: i64 = 256;

fn m(v: i64) -> f64 {
    v as f64 / 1000.
}

impl Parser {
    pub(super) fn slats(
        &mut self,
        height: i64,
        ids: &mut BTreeSet<String>,
    ) -> Result<model::Slats> {
        self.take("slats")?;
        let id = self.name()?;
        if !ids.insert(id.clone()) {
            return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
        }
        self.take("{")?;
        self.take("at")?;
        let (x, y) = self.pair()?;
        self.take("size")?;
        let (w, d) = self.pair()?;
        if w <= 0 || d <= 0 {
            return Err(self.error("U001", "A slat screen needs a positive size"));
        }
        let along_x = if self.peek() == "along" {
            self.take("along")?;
            let along_x = match self.peek() {
                "x" => true,
                "y" => false,
                _ => return Err(self.error("U001", "Slat direction must be x or y")),
            };
            self.pos += 1;
            along_x
        } else if w == d {
            return Err(self.error(
                "U001",
                "A square screen needs along x or along y for the rhythm",
            ));
        } else {
            w > d
        };
        self.take("slat")?;
        let slat = self.length()?;
        self.take("gap")?;
        let gap = self.length()?;
        let base = if self.peek() == "base" {
            self.take("base")?;
            self.length()?
        } else {
            0
        };
        let rise = if self.peek() == "height" {
            self.take("height")?;
            self.length()?
        } else {
            height - base
        };
        let material_id = if self.peek() == "material" {
            self.take("material")?;
            Some(self.material_name()?)
        } else {
            None
        };
        self.take("}")?;
        let (run, across) = if along_x { (w, d) } else { (d, w) };
        if slat <= 0 || gap < 0 || across <= 0 {
            return Err(self.error("U002", "Slat thickness and depth must be positive"));
        }
        if run < slat {
            return Err(self.error("U002", "The screen is shorter than one slat"));
        }
        let count = if run == slat {
            1
        } else {
            let pitch = slat + gap;
            if gap == 0 {
                if run % slat != 0 {
                    return Err(self.error(
                        "U002",
                        "The run must fit a whole number of touching slats",
                    ));
                }
                run / slat
            } else if (run - slat) % pitch != 0 {
                return Err(self.error(
                    "U002",
                    "The run must fit a whole number of slats and gaps",
                ));
            } else {
                (run - slat) / pitch + 1
            }
        };
        if count > MAX {
            return Err(self.error("U004", "A screen can have at most 256 slats"));
        }
        if base < 0 || rise <= 0 || base + rise > height {
            return Err(self.error(
                "U003",
                "Slats must fit between the floor and the ceiling",
            ));
        }
        Ok(model::Slats {
            material_id,
            id,
            x: m(x),
            y: m(y),
            width: m(w),
            depth: m(d),
            along_x,
            slat: m(slat),
            gap: m(gap),
            across: m(across),
            run: m(run),
            height: m(rise),
            base: m(base),
            count: count as u32,
            length: m(count * rise),
        })
    }
}
