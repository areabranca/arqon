use super::{Parser, Result};
pub type Point = (i64, i64);
pub fn edges(p: &[Point]) -> impl Iterator<Item = (Point, Point)> + '_ {
    p.iter().copied().zip(p.iter().copied().cycle().skip(1))
}
pub fn cross(a: Point, b: Point, c: Point) -> i128 {
    (b.0 - a.0) as i128 * (c.1 - a.1) as i128 - (b.1 - a.1) as i128 * (c.0 - a.0) as i128
}
pub fn on(a: Point, b: Point, p: Point) -> bool {
    cross(a, b, p) == 0 && a.min(b) <= p && p <= a.max(b)
}
pub fn dist(a: Point, b: Point) -> f64 {
    ((a.0 - b.0) as f64).hypot((a.1 - b.1) as f64)
}
pub fn twice(p: &[Point]) -> i128 {
    edges(p).map(|(a, b)| cross((0, 0), a, b)).sum()
}
fn proper(a: Point, b: Point, c: Point, d: Point) -> bool {
    cross(a, b, c).signum() * cross(a, b, d).signum() < 0
        && cross(c, d, a).signum() * cross(c, d, b).signum() < 0
}
// Test a midpoint in doubled coordinates without rounding to a millimetre.
fn inside(mid: Point, p: &[Point]) -> bool {
    let mut yes = false;
    for (a, b) in edges(p) {
        let (a, b) = ((a.0 * 2, a.1 * 2), (b.0 * 2, b.1 * 2));
        if on(a, b, mid) {
            return false;
        }
        if (a.1 > mid.1) != (b.1 > mid.1) && (cross(a, b, mid) > 0) == (b.1 > a.1) {
            yes = !yes
        }
    }
    yes
}
pub fn overlap(p: &[Point], q: &[Point]) -> bool {
    let same = twice(p).signum() == twice(q).signum();
    for (a, b) in edges(p) {
        for (c, d) in edges(q) {
            if proper(a, b, c, d) {
                return true;
            }
            // Collinear boundaries with interiors on the same side.
            if cross(a, b, c) == 0
                && cross(a, b, d) == 0
                && ((a < b) == (c < d)) == same
                && a.min(b).max(c.min(d)) < a.max(b).min(c.max(d))
            {
                return true;
            }
        }
    }
    for (u, v) in [(p, q), (q, p)] {
        for (a, b) in edges(u) {
            let mut points = vec![a, b];
            points.extend(v.iter().copied().filter(|x| on(a, b, *x)));
            points.sort();
            points.dedup();
            if points
                .windows(2)
                .any(|s| inside((s[0].0 + s[1].0, s[0].1 + s[1].1), v))
            {
                return true;
            }
        }
    }
    false
}
pub fn metrics(p: &[Point]) -> String {
    let mut sx = 0i128;
    let mut sy = 0i128;
    let mut perimeter = 0.;
    for (a, b) in edges(p) {
        let k = cross((0, 0), a, b);
        sx += (a.0 + b.0) as i128 * k;
        sy += (a.1 + b.1) as i128 * k;
        perimeter += dist(a, b);
    }
    let den = 3000. * twice(p) as f64;
    let coords = p
        .iter()
        .map(|&(x, y)| format!("[{},{}]", x as f64 / 1000., y as f64 / 1000.))
        .collect::<Vec<_>>()
        .join(",");
    format!(
        r#""boundary":[{coords}],"perimeter":{},"centroid":[{},{}]"#,
        perimeter / 1000.,
        sx as f64 / den,
        sy as f64 / den
    )
}
impl Parser {
    pub(super) fn polygon(&mut self) -> Result<Vec<Point>> {
        self.take("boundary")?;
        self.take("[")?;
        let mut p = vec![self.pair()?];
        while self.peek() == "," {
            self.take(",")?;
            p.push(self.pair()?);
        }
        self.take("]")?;
        if p.first() == p.last() {
            p.pop();
        }
        let n = p.len();
        if !(3..=256).contains(&n) {
            return Err(self.error("P001", "Expected 3 to 256 vertices"));
        }
        for (i, (a, b)) in edges(&p).enumerate() {
            if cross(a, b, p[(i + 2) % n]) == 0 {
                return Err(self.error("P002", "Remove duplicate or collinear vertices"));
            }
            for (j, (c, d)) in edges(&p).enumerate().skip(i + 2) {
                if i == 0 && j == n - 1 {
                    continue;
                }
                if proper(a, b, c, d) || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b) {
                    return Err(self.error("P003", "Boundary crosses or touches itself"));
                }
            }
        }
        if twice(&p) == 0 {
            return Err(self.error("P004", "Zero area"));
        }
        Ok(p)
    }
}
