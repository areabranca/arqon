//! Shutters and blinds for windows and doors, with their boxes and motors.
use super::{geometry::inside, model, Parser, Result, Room};
use model::{Mount, PointType, ServiceSystem, ShutterType};
use std::collections::BTreeSet;

/// A motor sits at one end of the box.
const MOTOR: i64 = 80;

fn mm(v: f64) -> i64 {
    (v * 1000.).round() as i64
}
fn m(v: i64) -> f64 {
    v as f64 / 1000.
}
/// Whether the indoor side is left (1) or right (-1) of the wall. Zero when it is unclear.
pub(super) fn indoor_side(rooms: &[Room], w: &model::Wall, along: f64) -> f64 {
    let (dx, dy) = (w.to[0] - w.from[0], w.to[1] - w.from[1]);
    let length = dx.hypot(dy);
    let (dx, dy) = (dx / length, dy / length);
    let reach = w.thickness / 2. + 0.05;
    let indoors = |side: f64| {
        let x = w.from[0] + dx * along - dy * reach * side;
        let y = w.from[1] + dy * along + dx * reach * side;
        // The point test works in doubled millimetres.
        let p = ((x * 2000.).round() as i64, (y * 2000.).round() as i64);
        rooms
            .iter()
            .any(|r| r.kind == "room" && inside(p, &r.points))
    };
    match (indoors(1.), indoors(-1.)) {
        (true, false) => 1.,
        (false, true) => -1.,
        _ => 0.,
    }
}
fn defaults(kind: ShutterType) -> (Mount, i64) {
    match kind {
        ShutterType::Roller | ShutterType::Venetian => (Mount::Wall, 250),
        ShutterType::Screen => (Mount::Outside, 150),
        ShutterType::Blind => (Mount::Inside, 80),
    }
}

impl Parser {
    /// Read one shutter. The second value tells whether it has a motor, which becomes a point.
    pub(super) fn shutter(
        &mut self,
        rooms: &[Room],
        walls: &[model::Wall],
        height: i64,
        ids: &mut BTreeSet<String>,
        found: &[model::Shutter],
    ) -> Result<(model::Shutter, Option<model::Member>)> {
        self.take("shutter")?;
        let id = self.name()?;
        if !ids.insert(id.clone()) {
            return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
        }
        self.take("{")?;
        self.take("host")?;
        let host = self.peek().to_owned();
        let (w, o) = walls
            .iter()
            .find_map(|w| w.openings.iter().find(|o| o.id == host).map(|o| (w, o)))
            .ok_or_else(|| self.error("V001", "Expected a window or door on this floor"))?;
        if found.iter().any(|s| s.host == host) {
            return Err(self.error("V001", "This opening already has a shutter"));
        }
        let host_token = self.pos;
        self.pos += 1;
        self.take("type")?;
        let kind = ShutterType::from_token(self.peek())
            .ok_or_else(|| self.error("V002", "Unknown shutter type"))?;
        self.pos += 1;
        let (mut mount, mut box_height) = defaults(kind);
        if self.peek() == "mount" {
            self.take("mount")?;
            mount = Mount::from_token(self.peek())
                .ok_or_else(|| self.error("V002", "Mount in the wall, inside or outside"))?;
            self.pos += 1;
        }
        let thickness = mm(w.thickness);
        let mut box_depth = if mount == Mount::Wall {
            thickness
        } else {
            box_height
        };
        let box_token = self.pos;
        if self.peek() == "box" {
            self.take("box")?;
            box_height = self.length()?;
            if mount != Mount::Wall {
                box_depth = box_height;
            }
            if self.peek() == "depth" {
                self.take("depth")?;
                box_depth = self.length()?;
            }
        }
        let base = mm(w.base_offset.unwrap_or(0.));
        let head = mm(o.sill) + mm(o.height);
        // A box in the wall needs masonry above it. The others only need room below the ceiling.
        let limit = if mount == Mount::Wall {
            mm(w.height)
        } else {
            height - base
        };
        if box_height <= 0 || box_depth <= 0 || head + box_height > limit {
            self.pos = box_token;
            return Err(self.error("V003", "The shutter box must fit above the opening"));
        }
        let along = o.offset + o.width / 2.;
        let indoor = indoor_side(rooms, w, along);
        if indoor == 0. && (mount != Mount::Wall || box_depth > thickness) {
            self.pos = host_token;
            return Err(self.error(
                "V004",
                "The box needs an opening between a room and the outside",
            ));
        }
        let material_id = if self.peek() == "material" {
            self.take("material")?;
            Some(self.surface_material()?)
        } else {
            None
        };
        let closed = if self.peek() == "closed" {
            self.take("closed")?;
            let v = self.number()?;
            if !(0.0..=100.).contains(&v) {
                return Err(self.error("V002", "Closed is a percentage up to 100"));
            }
            v
        } else {
            0.
        };
        // Across the wall, positive towards its left side. The outer faces stay flush.
        let offset = match mount {
            Mount::Wall => indoor * m(box_depth - thickness) / 2.,
            Mount::Inside => indoor * m(thickness + box_depth) / 2.,
            Mount::Outside => -indoor * m(thickness + box_depth) / 2.,
        };
        let motor = if self.peek() == "motor" {
            self.take("motor")?;
            let id = format!("{id}_motor");
            if !ids.insert(id.clone()) {
                return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
            }
            let (dx, dy) = (w.to[0] - w.from[0], w.to[1] - w.from[1]);
            let length = dx.hypot(dy);
            let (dx, dy) = (dx / length, dy / length);
            let u = o.offset + o.width - m(MOTOR) / 2.;
            let x = w.from[0] + dx * u - dy * offset;
            let y = w.from[1] + dy * u + dx * offset;
            let z = base + head + (box_height - MOTOR.min(box_height)) / 2;
            Some(model::Member {
                kind: model::MemberKind::Point,
                id,
                along_x: false,
                x: m(mm(x) - MOTOR / 2),
                y: m(mm(y) - MOTOR / 2),
                width: m(MOTOR),
                depth: m(MOTOR),
                height: m(MOTOR.min(box_height)),
                elevation: m(z),
                systems: Some(vec![ServiceSystem::Electric]),
                box_type: None,
                point_type: Some(PointType::ShutterMotor),
                circuit: None,
                fed_from: None,
                controls: None,
                material_id: None,
                diameter: None,
                insulation: None,
                vertical: None,
                fall: None,
                downhill: None,
                starts_at: None,
                ends_at: None,
            })
        } else {
            None
        };
        Ok((
            model::Shutter {
                material_id,
                motor: motor.as_ref().map(|p| p.id.clone()),
                id,
                host,
                wall: w.id.clone(),
                shutter_type: kind,
                mount,
                width: o.width,
                height: o.height,
                box_height: m(box_height),
                box_depth: m(box_depth),
                box_offset: offset,
                indoor,
                closed,
            },
            motor,
        ))
    }
    /// Boxes in the wall replace the masonry above their opening.
    pub(super) fn recess(&mut self, walls: &mut [model::Wall], shutters: &[model::Shutter]) {
        for s in shutters.iter().filter(|s| s.mount == Mount::Wall) {
            let w = walls
                .iter_mut()
                .find(|w| w.id == s.wall)
                .expect("shutter host wall");
            let o = w
                .openings
                .iter()
                .find(|o| o.id == s.host)
                .expect("shutter host");
            let (start, head) = (w.start + o.offset, o.sill + o.height);
            for p in &mut w.solids {
                if (p.start - start).abs() < 1e-6 && (p.bottom - head).abs() < 1e-6 {
                    p.bottom = m(mm(head + s.box_height));
                }
            }
            w.solids.retain(|p| p.top - p.bottom > 1e-9);
            let area = s.width * s.box_height;
            w.net_area -= area;
            self.catalog.carve(&w.id, area);
        }
    }
}
