use super::{
    geometry::Point,
    model::{Form, Join, Pitch},
    Parser, Result,
};
fn mm(x: f64) -> i64 {
    (x * 1000.).round() as i64
}
impl Parser {
    pub(super) fn pitch(&mut self, id: String) -> Result<Form> {
        let kind = self.name()?;
        self.take("at")?;
        let (mut x, mut y) = self.pair()?;
        self.take("size")?;
        let (mut w, mut d) = self.pair()?;
        self.take("eaves")?;
        let z = self.length()?;
        self.take("rise")?;
        let rise = self.length()?;
        self.take("depth")?;
        let t = self.length()?;
        let mut overhang = 0;
        if self.peek() == "overhang" {
            self.take("overhang")?;
            overhang = self.length()?;
            if overhang < 0 {
                return Err(self.error("G016", "Overhang must be non-negative"));
            }
        }
        let (mut gutter, mut downpipe) = (0, 0);
        if self.peek() == "gutter" {
            self.take("gutter")?;
            gutter = self.length()?;
            self.take("downpipe")?;
            downpipe = self.length()?;
            if kind != "hip"
                || downpipe <= 0
                || downpipe > gutter
                || gutter >= z
                || gutter * 2 >= w.min(d)
            {
                return Err(self.error(
                    "G016",
                    "Use a hip roof and a positive downpipe diameter within the gutter width",
                ));
            }
        }
        self.take("}")?;
        if w <= 0 || d <= 0 || rise <= 0 || t <= 0 || z < 0 {
            return Err(self.error(
                "G015",
                "Use positive roof dimensions and non-negative eaves",
            ));
        }
        let m = |v: i64| v as f64 / 1000.;
        x -= overhang;
        y -= overhang;
        w += 2 * overhang;
        d += 2 * overhang;
        let edge = (overhang > 0 || gutter > 0).then_some(crate::model::RoofEdge {
            overhang: m(overhang),
            gutter: m(gutter),
            downpipe: m(downpipe),
        });
        Ok(Form {
            id,
            role: "roof".into(),
            plane: "xy".into(),
            at: m(z),
            depth: m(t),
            boundary: vec![
                [m(x), m(y)],
                [m(x + w), m(y)],
                [m(x + w), m(y + d)],
                [m(x), m(y + d)],
            ],
            shift: [0., 0.],
            volume: m(w) * m(d) * m(t),
            pitch: Some(Pitch {
                edge,
                kind,
                rise: m(rise),
            }),
            cuts: vec![],
            ifc_id: None,
            detailing: None,
        })
    }
    // A T stops on the receiving face. The host assembly remains continuous.
    pub(super) fn join_run(
        &mut self,
        path: &mut [Point],
        width: i64,
        forms: &[Form],
    ) -> Result<Vec<Join>> {
        let mut joins = vec![];
        while self.peek() == "join" {
            self.take("join")?;
            let side = self.name()?;
            let host = self.name()?;
            if !matches!(side.as_str(), "start" | "end")
                || joins.iter().any(|j: &Join| j.side == side)
            {
                return Err(self.error("G015", "Choose each wall end at most once"));
            }
            let Some(detail) = forms
                .iter()
                .find(|f| f.id == host)
                .and_then(|f| f.detailing.as_ref())
            else {
                return Err(self.error("G015", "Declare the receiving layered wall first"));
            };
            let (i, k) = if side == "start" {
                (0, 1)
            } else {
                (path.len() - 1, path.len() - 2)
            };
            let (p, q) = (path[i], path[k]);
            let right = &detail.layers[0].stations;
            let left = &detail.layers.last().unwrap().stations;
            let vertical = mm(right[0][1]) == mm(right.last().unwrap()[1]);
            let (u, v, far) = if vertical {
                (p.0, p.1, q.1)
            } else {
                (p.1, p.0, q.0)
            };
            let (a, b) = if vertical { (0, 1) } else { (1, 0) };
            let mut face = None;
            // Accept a straight host only. Check both jambs against every aperture.
            let r = mm(right[0][b]);
            let l = mm(left[0][b + 2]);
            let min = mm(right[0][a]).min(mm(right.last().unwrap()[a]));
            let max = mm(right[0][a]).max(mm(right.last().unwrap()[a]));
            let run = if vertical { q.0 - p.0 } else { q.1 - p.1 };
            let across = far - v;
            if across == 0 || run.abs() > 3 * across.abs() {
                return Err(self.error("G016", "Branch too shallow for a clean junction"));
            }
            let target = if across > 0 { r.max(l) } else { r.min(l) };
            let u = u + ((target - v) as f64 * run as f64 / across as f64).round() as i64;
            let width = (width as f64 * (run as f64).hypot(across as f64) / across.abs() as f64)
                .ceil() as i64;
            let overlaps = |start: usize, end: usize| {
                let x = mm(right[start][a]);
                let y = mm(right[end][a]);
                2 * (u - x.max(y)) < width && 2 * (x.min(y) - u) < width
            };
            if right.iter().all(|s| mm(s[b]) == r)
                && left.iter().all(|s| mm(s[b + 2]) == l)
                && 2 * (u - min) >= width
                && 2 * (max - u) >= width
                && v >= r.min(l)
                && v <= r.max(l)
                && !detail.openings.iter().any(|o| {
                    if let Some(h) = &o.hosted {
                        overlaps(h.left, h.right)
                    } else {
                        overlaps(o.start, o.end)
                    }
                })
            {
                if far > r.max(l) {
                    face = Some(r.max(l))
                } else if far < r.min(l) {
                    face = Some(r.min(l))
                }
            }
            let Some(f) = face else {
                return Err(self.error("G015","Join needs a straight axis-aligned host, an endpoint inside it and clearance from host openings"));
            };
            path[i] = if vertical { (u, f) } else { (f, u) };
            joins.push(Join {
                side,
                host,
                setback: crate::geometry::dist(p, path[i]).round() / 1000.,
            });
        }
        Ok(joins)
    }
}
