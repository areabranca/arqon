//! Suspended ceilings and underfloor heating. Both belong to a room, not to a network run.
use super::{
    geometry::{contains, metrics, overlap, twice, Point},
    model, Parser, Result, Room,
};
use model::{PointType, ServiceSystem as System};
use std::collections::BTreeSet;

const PANEL: i64 = 13;
const MARGIN: i64 = 100;
/// Keep generated loops small enough for the browser and the IFC file.
const RUNS: i64 = 400;

/// An underfloor loop waits for its manifold, which may be declared later on the floor.
struct Pending {
    token: usize,
    manifold: String,
    area: [i64; 4],
    along_x: bool,
    spacing: i64,
    loops: model::Underfloor,
}
#[derive(Default)]
pub(super) struct Interior {
    pub ceilings: Vec<model::Ceiling>,
    pub tiling: Vec<model::Tiling>,
    finished_widths: std::collections::BTreeMap<String, Vec<i64>>,
    pub shutters: Vec<model::Shutter>,
    pub sills: Vec<model::Sill>,
    pub slats: Vec<model::Slats>,
    regions: Vec<Vec<Point>>,
    pending: Vec<Pending>,
}
pub(super) struct Shell<'a> {
    pub rooms: &'a [Room],
    pub walls: &'a [model::Wall],
    pub stair: Option<&'a model::Stair>,
    pub physical: bool,
    pub height: i64,
    pub lowest: i64,
}
fn mm(v: f64) -> i64 {
    (v * 1000.).round() as i64
}
fn m(v: i64) -> f64 {
    v as f64 / 1000.
}
// Match roomSurfaces in sdk/surfaces.ts. Intersect the inward-shifted side
// lines before rounding to millimetres, including at oblique corners.
fn finished_widths(room: &Room, walls: &[model::Wall]) -> Vec<i64> {
    type XY = [f64; 2];
    let sub = |a: XY, b: XY| [a[0] - b[0], a[1] - b[1]];
    let dot = |a: XY, b: XY| a[0] * b[0] + a[1] * b[1];
    let cross = |a: XY, b: XY| a[0] * b[1] - a[1] * b[0];
    let shift = |a: XY, v: XY, d: f64| [a[0] + d * v[0], a[1] + d * v[1]];
    let turn = twice(&room.points).signum() as f64;
    let lines: Vec<_> = super::geometry::edges(&room.points)
        .map(|(p, q)| {
            let a = [m(p.0), m(p.1)];
            let v = sub([m(q.0), m(q.1)], a);
            let len = v[0].hypot(v[1]);
            let u = [v[0] / len, v[1] / len];
            let normal = [-u[1] * turn, u[0] * turn];
            let mut inset = 0.0_f64;
            for wall in walls {
                let run = sub(wall.to, wall.from);
                let from = sub(wall.from, a);
                if cross(u, run).abs() > 1e-6 * run[0].hypot(run[1])
                    || dot(from, normal).abs() >= 0.002
                {
                    continue;
                }
                let x = dot(from, u);
                let y = dot(sub(wall.to, a), u);
                if x.max(y).min(len) - x.min(y).max(0.) >= 0.01 {
                    inset = inset.max(wall.thickness / 2.);
                }
            }
            (shift(a, normal, inset), u)
        })
        .collect();
    let n = lines.len();
    let corners: Vec<_> = (0..n)
        .map(|i| {
            let (a, u) = lines[(i + n - 1) % n];
            let (b, v) = lines[i];
            shift(a, u, cross(sub(b, a), v) / cross(u, v))
        })
        .collect();
    (0..n)
        .map(|i| mm(dot(sub(corners[(i + 1) % n], corners[i]), lines[i].1).max(0.)))
        .collect()
}
fn rectangle([x, y, w, d]: [i64; 4]) -> Vec<Point> {
    vec![(x, y), (x + w, y), (x + w, y + d), (x, y + d)]
}
fn meets(a: [i64; 4], b: [i64; 4]) -> bool {
    a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]
}
/// A serpentine that starts at the corner nearest to the manifold.
fn serpentine(area: [i64; 4], along_x: bool, spacing: i64, from: Point) -> Vec<Point> {
    let [x, y, w, d] = area;
    let (length, span) = if along_x { (w, d) } else { (d, w) };
    let runs = span / spacing + 1;
    let first = (span - (runs - 1) * spacing) / 2;
    let path = |flip_run: bool, flip_span: bool| -> Vec<Point> {
        (0..runs)
            .flat_map(|i| {
                let across = first + i * spacing;
                let across = if flip_span { span - across } else { across };
                let ends = if (i % 2 == 0) == flip_run {
                    [length, 0]
                } else {
                    [0, length]
                };
                ends.map(|along| {
                    if along_x {
                        (x + along, y + across)
                    } else {
                        (x + across, y + along)
                    }
                })
            })
            .collect()
    };
    [(false, false), (true, false), (false, true), (true, true)]
        .into_iter()
        .map(|(a, b)| path(a, b))
        .min_by_key(|p| (p[0].0 - from.0).abs() + (p[0].1 - from.1).abs())
        .expect("four serpentines")
}

impl Parser {
    fn region(&mut self) -> Result<[i64; 4]> {
        self.take("at")?;
        let (x, y) = self.pair()?;
        self.take("size")?;
        let (w, d) = self.pair()?;
        Ok([x, y, w, d])
    }
    fn indoor<'a>(&mut self, shell: &Shell<'a>, code: &str) -> Result<&'a Room> {
        self.take("room")?;
        let name = self.peek();
        let room = shell
            .rooms
            .iter()
            .find(|r| r.name == name && r.kind == "room")
            .ok_or_else(|| self.error(code, "Expected an indoor room on this floor"))?;
        self.pos += 1;
        Ok(room)
    }
    /// Read one ceiling or underfloor statement. The caller has checked the keyword.
    pub(super) fn interior(
        &mut self,
        shell: &Shell,
        ids: &mut BTreeSet<String>,
        found: &mut Interior,
    ) -> Result<()> {
        let kind = self.peek().to_owned();
        self.pos += 1;
        let id = self.name()?;
        if !ids.insert(id.clone()) {
            return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
        }
        self.take("{")?;
        match kind.as_str() {
            "underfloor" => self.underfloor(shell, id, found)?,
            "tiling" => self.tiled(shell, id, found)?,
            _ => self.suspended(shell, id, found)?,
        }
        self.take("}")
    }
    /// Rectangles in the interior elevation, measured from its lower left.
    fn tiled(&mut self, shell: &Shell, id: String, found: &mut Interior) -> Result<()> {
        let room = self.indoor(shell, "T004")?;
        let mut edges: Vec<u32> = vec![];
        let start = self.pos + 1;
        if self.peek() == "side" {
            self.take("side")?;
            for token in self.items()? {
                self.pos = token;
                let name = self.peek();
                let index = if room.poly {
                    name.strip_prefix("edge")
                        .and_then(|n| n.parse::<usize>().ok())
                        .filter(|n| (1..=room.points.len()).contains(n))
                        .map(|n| n - 1)
                } else {
                    ["south", "east", "north", "west"]
                        .iter()
                        .position(|s| *s == name)
                };
                let index = index
                    .map(|i| i as u32)
                    .filter(|i| !edges.contains(i))
                    .ok_or_else(|| self.error("T004", "Unknown or repeated side of the room"))?;
                edges.push(index);
                self.pos += 1;
            }
            self.close_items(start)?;
        } else {
            edges = (0..room.points.len() as u32).collect();
        }
        let offset = if self.peek() == "offset" {
            self.take("offset")?;
            Some(self.length()?)
        } else {
            None
        };
        let width = if self.peek() == "width" {
            self.take("width")?;
            Some(self.length()?)
        } else {
            None
        };
        let left = offset.unwrap_or(0);
        let right = width.map_or(i64::MAX, |w| left + w);
        if offset.is_some() || width.is_some() {
            let lengths = found
                .finished_widths
                .entry(room.name.clone())
                .or_insert_with(|| finished_widths(room, shell.walls));
            if left < 0
                || right <= left
                || edges.iter().any(|&i| {
                    let end = lengths[i as usize];
                    left >= end || (width.is_some() && right > end)
                })
            {
                return Err(
                    self.error("T007", "Finish offset and width must fit the finished wall")
                );
            }
        }
        let base = if self.peek() == "base" {
            self.take("base")?;
            self.length()?
        } else {
            0
        };
        let height = if self.peek() == "height" {
            self.take("height")?;
            self.length()?
        } else {
            shell.height - base
        };
        if base < 0 || height <= 0 || base + height > shell.height {
            return Err(self.error("T005", "Tiles must fit between the floor and the ceiling"));
        }
        let clash = found.tiling.iter().any(|t| {
            let other_left = t.offset.map_or(0, mm);
            t.room == room.name
                && t.edges.iter().any(|e| edges.contains(e))
                && other_left < right
                && left < t.width.map_or(i64::MAX, |w| other_left + mm(w))
                && base < mm(t.base) + mm(t.height)
                && mm(t.base) < base + height
        });
        if clash {
            return Err(self.error("T006", "Tiles overlap on one side of the room"));
        }
        self.take("material")?;
        let material = self.surface_material()?;
        found.tiling.push(model::Tiling {
            id,
            room: room.name.clone(),
            edges,
            offset: offset.map(m),
            width: width.map(m),
            base: m(base),
            height: m(height),
            material,
        });
        Ok(())
    }
    fn suspended(&mut self, shell: &Shell, id: String, found: &mut Interior) -> Result<()> {
        let room = self.indoor(shell, "T001")?;
        let start = self.pos;
        let region = match self.peek() {
            "boundary" => self.polygon()?,
            "at" => rectangle(self.region()?),
            _ => room.points.clone(),
        };
        if twice(&region) == 0 || !contains(&room.points, &region) {
            self.pos = start;
            return Err(self.error("T001", "The ceiling must lie inside its room"));
        }
        if found.regions.iter().any(|r| overlap(r, &region)) {
            self.pos = start;
            return Err(self.error("T003", "Suspended ceilings overlap"));
        }
        self.take("height")?;
        let height = self.length()?;
        let thickness = if self.peek() == "thickness" {
            self.take("thickness")?;
            self.length()?
        } else {
            PANEL
        };
        if height <= 0 || thickness <= 0 || height + thickness > shell.height {
            return Err(self.error("T002", "The ceiling must hang below the storey height"));
        }
        let material_id = if self.peek() == "material" {
            self.take("material")?;
            Some(self.surface_material()?)
        } else {
            None
        };
        let area = twice(&region).abs() as f64 / 2e6;
        if let Some(material) = &material_id {
            self.catalog.panel(&id, material, area, thickness);
        }
        found.ceilings.push(model::Ceiling {
            material_id,
            id,
            room: room.name.clone(),
            boundary: metrics(&region).0,
            area,
            height: m(height),
            thickness: m(thickness),
        });
        found.regions.push(region);
        Ok(())
    }
    fn underfloor(&mut self, shell: &Shell, id: String, found: &mut Interior) -> Result<()> {
        let room = self.indoor(shell, "H001")?;
        let start = self.pos;
        // Room outlines follow wall axes unless construction is explicit.
        let (zone, wall) = if self.peek() == "at" {
            (self.region()?, 0)
        } else if room.poly {
            return Err(self.error("H001", "Give at and size inside a polygon room"));
        } else {
            let side = format!("{}.", room.name);
            let wall = shell
                .walls
                .iter()
                .filter(|w| !shell.physical && w.sides.iter().any(|s| s.starts_with(&side)))
                .map(|w| (mm(w.thickness) + 1) / 2)
                .max()
                .unwrap_or(0);
            ([room.x, room.y, room.w, room.d], wall)
        };
        if zone[2] <= 0 || zone[3] <= 0 || !contains(&room.points, &rectangle(zone)) {
            self.pos = start;
            return Err(self.error("H001", "The heated zone must lie inside its room"));
        }
        self.take("from")?;
        let token = self.pos;
        let manifold = self.name()?;
        let material_id = if self.peek() == "material" {
            self.take("material")?;
            Some(self.material_name()?)
        } else {
            None
        };
        let direction = if self.peek() == "along" {
            self.take("along")?;
            let along_x = match self.peek() {
                "x" => true,
                "y" => false,
                _ => return Err(self.error("C002", "Pipe direction must be x or y")),
            };
            self.pos += 1;
            Some(along_x)
        } else {
            None
        };
        self.take("diameter")?;
        let diameter = self.length()?;
        self.take("spacing")?;
        let spacing = self.length()?;
        let margin = if self.peek() == "margin" {
            self.take("margin")?;
            self.length()?
        } else {
            MARGIN
        };
        self.take("elevation")?;
        let elevation = self.length()?;
        let inset = wall + margin;
        let area = [
            zone[0] + inset,
            zone[1] + inset,
            zone[2] - 2 * inset,
            zone[3] - 2 * inset,
        ];
        let along_x = direction.unwrap_or(area[2] >= area[3]);
        let (length, span) = if along_x {
            (area[2], area[3])
        } else {
            (area[3], area[2])
        };
        if diameter <= 0
            || margin < 0
            || spacing <= diameter
            || length < 2 * spacing
            || span < spacing
            || span / spacing >= RUNS
        {
            return Err(self.error("H002", "The pipe spacing does not fit the heated zone"));
        }
        if elevation + diameter > 0 || elevation < shell.lowest {
            return Err(self.error("H002", "Place the pipes in the build-up below the floor"));
        }
        let well = shell
            .stair
            .is_some_and(|s| meets(area, [mm(s.x), mm(s.y), mm(s.width), mm(s.depth)]));
        if well || found.pending.iter().any(|p| meets(area, p.area)) {
            self.pos = start;
            return Err(self.error(
                "H003",
                "The heated zone overlaps another zone or a stairwell",
            ));
        }
        let runs = span / spacing + 1;
        // Each turn is a semicircle that starts half a spacing before the end of the run.
        let turns = (runs - 1) as f64 * spacing as f64 * (std::f64::consts::FRAC_PI_2 - 1.);
        found.pending.push(Pending {
            token,
            manifold,
            area,
            along_x,
            spacing,
            loops: model::Underfloor {
                material_id,
                id,
                room: room.name.clone(),
                manifold: String::new(),
                pipe_diameter: m(diameter),
                spacing: m(spacing),
                elevation: m(elevation),
                area: (area[2] as i128 * area[3] as i128) as f64 / 1e6,
                length: m(runs * length + turns.round() as i64),
                path: vec![],
            },
        });
        Ok(())
    }
    /// Lay the loops once every manifold on the floor is known.
    pub(super) fn lay(
        &mut self,
        found: &mut Interior,
        floor: &str,
        members: &[model::Member],
    ) -> Result<Vec<model::Underfloor>> {
        let resume = self.pos;
        let mut result = vec![];
        for p in std::mem::take(&mut found.pending) {
            self.pos = p.token;
            let source = members
                .iter()
                .find(|x| x.id == p.manifold && x.point_type == Some(PointType::Manifold))
                .filter(|x| {
                    x.systems.as_ref().is_some_and(|s| {
                        s.contains(&System::HeatingFlow) && s.contains(&System::HeatingReturn)
                    })
                })
                .ok_or_else(|| self.error("H004", "Expected a heating manifold on this floor"))?;
            let centre = (
                mm(source.x) + mm(source.width) / 2,
                mm(source.y) + mm(source.depth) / 2,
            );
            let mut loops = p.loops;
            loops.manifold = format!("{floor}.{}", source.id);
            loops.path = serpentine(p.area, p.along_x, p.spacing, centre)
                .into_iter()
                .map(|(x, y)| [m(x), m(y)])
                .collect();
            result.push(loops);
        }
        self.pos = resume;
        Ok(result)
    }
}
