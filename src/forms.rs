use super::{
    construction::Plate,
    geometry::{metrics, twice, Point},
    model::{Form, ProfileCut},
    Parser, Result,
};
use std::collections::BTreeSet;

fn oriented(mut ring: Vec<Point>) -> Vec<Point> {
    if twice(&ring) < 0 {
        ring.reverse();
    }
    ring
}
impl Parser {
    fn arc_profile(&mut self) -> Result<Vec<Point>> {
        self.take("arc")?;
        self.take("center")?;
        let (x, y) = self.pair()?;
        self.take("radius")?;
        let r = self.length()?;
        self.take("thickness")?;
        let t = self.length()?;
        self.take("start")?;
        let start = self.number()?;
        self.take("sweep")?;
        let sweep = self.number()?;
        self.take("segments")?;
        let n = self.number()?;
        if r <= 0
            || t <= 0
            || r + t > 100000000
            || sweep >= 360.
            || sweep <= 0.
            || !(2.0..=127.).contains(&n)
            || n.fract() != 0.
            || sweep / n > 90.
        {
            return Err(self.error("G013","Expected positive radii, 0 < sweep < 360 degrees and 2–127 segments of at most 90 degrees"));
        }
        let vertex = |i: usize, d: i64| {
            let a = (start + sweep * i as f64 / n).to_radians();
            (
                x + (d as f64 * a.cos()).round() as i64,
                y + (d as f64 * a.sin()).round() as i64,
            )
        };
        let steps = 0..=n as usize;
        let ring = steps
            .clone()
            .map(|i| vertex(i, r + t))
            .chain(steps.rev().map(|i| vertex(i, r)))
            .collect::<Vec<_>>();
        self.valid_ring(ring)
    }
    pub(super) fn forms(&mut self) -> Result<Vec<Form>> {
        let mut forms = vec![];
        let mut cells = 0;
        let mut ids = BTreeSet::new();
        while self.peek() == "form" {
            self.take("form")?;
            let id = self.name()?;
            if !ids.insert(id.clone()) || forms.len() >= 512 {
                return Err(self.error(
                    "G013",
                    "Use unique form IDs and at most 512 forms per floor",
                ));
            }
            self.take("{")?;
            let role = self.name()?;
            if role == "roof" && matches!(self.peek(), "hip" | "cross") {
                forms.push(self.pitch(id)?);
                continue;
            }
            if role == "wall" && matches!(self.peek(), "path" | "curve") {
                let wall = self.detailed_wall(id, &forms)?;
                if let Some(detail) = &wall.detailing {
                    cells += detail.layers.len()
                        * detail.layers[0].stations.len()
                        * (2 * detail.openings.len() + 1);
                    if cells > 100000 {
                        return Err(self.error("G014","Reduce the number of wall stations, layers or opening levels on this floor"));
                    }
                }
                forms.push(wall);
                continue;
            }
            let plane = self.name()?;
            if !matches!(role.as_str(), "wall" | "roof" | "slab")
                || !matches!(plane.as_str(), "xy" | "xz" | "yz")
            {
                return Err(self.error(
                    "G013",
                    "Expected wall, slab or roof and an xy, xz or yz profile",
                ));
            }
            self.take("at")?;
            let at = self.length()?;
            self.take("depth")?;
            let depth = self.length()?;
            if depth <= 0 {
                return Err(self.error("G013", "Expected positive extrusion depth"));
            }
            let shift = if self.peek() == "shift" {
                self.take("shift")?;
                self.pair()?
            } else {
                (0, 0)
            };
            let outer = oriented(if self.peek() == "arc" {
                self.arc_profile()?
            } else {
                self.polygon()?
            });
            let mut plate = Plate {
                outer,
                holes: vec![],
            };
            let mut vol = twice(&plate.outer) * depth as i128;
            let mut cuts = vec![];
            while matches!(self.peek(), "void" | "recess") {
                let d = if self.peek() == "void" {
                    self.take("void")?;
                    depth
                } else {
                    self.take("recess")?;
                    let d = self.length()?;
                    if d <= 0 || d >= depth {
                        return Err(self.error("G013", "Recess depth must be inside the extrusion"));
                    }
                    d
                };
                let hole = oriented(self.polygon()?);
                if cuts.len() >= 32 || !plate.accepts(&hole) {
                    return Err(self.error(
                        "G013",
                        "Use at most 32 separate cuts strictly inside the profile",
                    ));
                }
                vol -= twice(&hole) * d as i128;
                cuts.push(ProfileCut {
                    boundary: metrics(&hole).0,
                    depth: d as f64 / 1000.,
                });
                plate.holes.push(hole);
            }
            let ifc_id = self.source_ifc()?;
            self.take("}")?;
            forms.push(Form {
                pitch: None,
                detailing: None,
                id,
                role,
                plane,
                at: at as f64 / 1000.,
                depth: depth as f64 / 1000.,
                shift: [shift.0 as f64 / 1000., shift.1 as f64 / 1000.],
                boundary: metrics(&plate.outer).0,
                cuts,
                volume: vol as f64 / 2e9,
                ifc_id,
            });
        }
        Ok(forms)
    }
}
