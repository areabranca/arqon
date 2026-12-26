use super::{
    geometry::{cross, edges, metrics, on, overlap, twice, Point},
    model, Parser, Result,
};

#[derive(Default)]
pub(super) struct Plate {
    pub outer: Vec<Point>,
    pub holes: Vec<Vec<Point>>,
}

fn intersects(a: &[Point], b: &[Point]) -> bool {
    edges(a).any(|(p, q)| {
        edges(b).any(|(r, s)| {
            on(p, q, r)
                || on(p, q, s)
                || on(r, s, p)
                || on(r, s, q)
                || (cross(p, q, r).signum() * cross(p, q, s).signum() < 0
                    && cross(r, s, p).signum() * cross(r, s, q).signum() < 0)
        })
    })
}

impl Plate {
    pub(super) fn accepts(&self, hole: &[Point]) -> bool {
        let (x, y) = hole[0];
        !self.outer.is_empty()
            && !intersects(&self.outer, hole)
            && super::geometry::inside((x * 2, y * 2), &self.outer)
            && self
                .holes
                .iter()
                .all(|other| !intersects(other, hole) && !overlap(other, hole))
    }
    fn well(s: &model::Stair) -> Vec<Point> {
        let mm = |x: f64| (x * 1000.).round() as i64;
        let (x, y, w, d) = (mm(s.x), mm(s.y), mm(s.width), mm(s.depth));
        let well = vec![(x, y), (x + w, y), (x + w, y + d), (x, y + d)];
        well
    }
    pub fn holds(&self, s: &model::Stair) -> bool {
        self.accepts(&Self::well(s))
    }
    pub fn finish(
        mut self,
        parser: &Parser,
        stair: Option<&model::Stair>,
    ) -> Result<model::Construction> {
        if let Some(s) = stair.filter(|_| !self.outer.is_empty()) {
            let well = Self::well(s);
            if !self.accepts(&well) {
                return Err(
                    parser.error("B003", "Stair well must fit the slab and avoid other voids")
                );
            }
            self.holes.push(well);
        }
        let area =
            twice(&self.outer).abs() - self.holes.iter().map(|p| twice(p).abs()).sum::<i128>();
        Ok(model::Construction {
            boundary: if self.outer.is_empty() {
                vec![]
            } else {
                metrics(&self.outer).0
            },
            voids: self.holes.iter().map(|p| metrics(p).0).collect(),
            net_area: area as f64 / 2e6,
        })
    }
}
impl Parser {
    pub(super) fn plate(&mut self, has_slab: bool) -> Result<Plate> {
        let mut plate = Plate::default();
        if has_slab {
            if self.peek() != "boundary" {
                return Err(self.error("B001", "An explicit slab requires a boundary"));
            }
            plate.outer = self.polygon()?;
            while self.peek() == "void" {
                self.take("void")?;
                let hole = self.polygon()?;
                if !plate.accepts(&hole) {
                    return Err(
                        self.error("B002", "Slab voids must be strictly inside and disjoint")
                    );
                }
                plate.holes.push(hole);
            }
        }
        Ok(plate)
    }
}
