// Intersect each convex wall cell with the planar regions of a compound roof.
// Distances here are in metres, including the returned triangulation.
use crate::{geometry::Point, model::Form};
type XY = [f64; 2];
type Triangle = [[f64; 3]; 3];
fn clip(poly: &[XY], distance: impl Fn(XY) -> f64) -> Vec<XY> {
    let mut out = vec![];
    for (&a, &b) in poly.iter().zip(poly.iter().cycle().skip(1)) {
        let (s, t) = (distance(a), distance(b));
        if s >= -1e-10 {
            out.push(a)
        }
        if (s > 1e-10 && t < -1e-10) || (s < -1e-10 && t > 1e-10) {
            let f = s / (s - t);
            out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
        }
    }
    out
}
pub(super) fn roof_cell(g: &Form, cell: [Point; 4]) -> Option<(Vec<Triangle>, f64)> {
    let pitch = g.pitch.as_ref()?;
    let [x, y] = g.boundary[0];
    let [u, v] = g.boundary[2];
    let w = u - x;
    let d = v - y;
    let poly = cell.map(|(a, b)| [a as f64 / 1000., b as f64 / 1000.]);
    if poly.iter().any(|&[a, b]| a < x || a > u || b < y || b > v) {
        return None;
    }
    let cross = pitch.kind == "cross";
    let plane = |i: usize, [a, b]: XY| {
        [a - x, u - a, b - y, v - b][i] * 2.
            / if cross {
                if i < 2 {
                    w
                } else {
                    d
                }
            } else {
                w.min(d)
            }
    };
    let mut triangles = vec![];
    let mut net = 0.;
    for i in 0..4 {
        let mut region = clip(&poly, |p| plane(i ^ 1, p) - plane(i, p));
        if cross {
            // On the cross roof the higher of the two gables wins.
            for j in [i ^ 2, (i ^ 2) ^ 1] {
                let mut part = clip(&region, |p| plane(j ^ 1, p) - plane(j, p));
                part = clip(&part, |p| plane(i, p) - plane(j, p));
                triangulate(
                    &part,
                    |p| g.at + pitch.rise * plane(i, p),
                    &mut triangles,
                    &mut net,
                );
            }
        } else {
            for j in [i ^ 2, (i ^ 2) ^ 1] {
                region = clip(&region, |p| plane(j, p) - plane(i, p))
            }
            triangulate(
                &region,
                |p| g.at + pitch.rise * plane(i, p),
                &mut triangles,
                &mut net,
            );
        }
    }
    Some((triangles, net))
}
fn triangulate(poly: &[XY], height: impl Fn(XY) -> f64, out: &mut Vec<Triangle>, net: &mut f64) {
    for i in 2..poly.len() {
        let [a, b, c] = [poly[0], poly[i - 1], poly[i]];
        let area = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2.;
        if area <= 1e-12 {
            continue;
        }
        *net += area * (height(a) + height(b) + height(c)) / 3.;
        out.push([a, b, c].map(|p| [p[0], p[1], height(p)]));
    }
}
