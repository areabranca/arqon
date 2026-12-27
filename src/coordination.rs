use super::{
    interior::{Interior, Shell},
    model, Parser, Result, Room,
};
use model::{BoxType, Downhill, MemberKind, PointType, ServiceSystem as System};
use std::collections::BTreeSet;

/// Lowest underside of a typed service below the first floor, in millimetres.
pub(super) const DEEPEST: i64 = -10_000;

/// How far a typed service may rise above the ceiling of the last floor, in millimetres.
const ROOFTOP: i64 = 5_000;

pub(super) struct Level<'a> {
    pub name: &'a str,
    pub elevation: i64,
    pub height: i64,
    pub lowest: i64,
    pub index: usize,
    pub below: Option<&'a model::Floor>,
}
#[derive(Clone, Copy)]
enum Run {
    X,
    Y,
    Up,
}
struct Link {
    member: usize,
    token: usize,
    end: bool,
    floor: Option<String>,
    target: String,
}
/// A circuit or control reference. It may name an element on any floor.
pub(super) struct Reference {
    floor: usize,
    member: usize,
    token: usize,
    circuit: bool,
}
/// Nominal outer size in millimetres and the usual systems of a point.
fn point_defaults(t: PointType) -> ([i64; 3], &'static [System]) {
    use System::{
        Audio, BlackWater, ColdWater, Condensate, Electric, Ethernet, Fibre, FireAlarm, FloodAlarm,
        Flue, Gas, GreyWater, HeatingFlow, HeatingReturn, HotWater, IntrusionAlarm, Knx,
        Refrigerant, SolarElectric, SolarHeating,
    };
    match t {
        PointType::Socket | PointType::Switch => ([80, 80, 80], &[Electric]),
        PointType::Light => ([200, 200, 80], &[Electric]),
        PointType::Sensor | PointType::Actuator => ([80, 80, 80], &[Knx]),
        PointType::Toilet => ([380, 650, 420], &[ColdWater, BlackWater]),
        PointType::Basin => ([600, 450, 850], &[ColdWater, HotWater, GreyWater]),
        PointType::Bidet => ([360, 550, 400], &[ColdWater, HotWater, GreyWater]),
        PointType::Shower => ([900, 900, 1200], &[ColdWater, HotWater, GreyWater]),
        PointType::Bath => ([1700, 700, 700], &[ColdWater, HotWater, GreyWater]),
        PointType::KitchenSink => ([800, 600, 900], &[ColdWater, HotWater, GreyWater]),
        PointType::LaundrySink => ([600, 500, 900], &[ColdWater, HotWater, GreyWater]),
        PointType::WashingMachine | PointType::Dishwasher => {
            ([600, 600, 850], &[ColdWater, GreyWater])
        }
        PointType::Tap => ([100, 100, 100], &[ColdWater]),
        PointType::Irrigation => ([100, 100, 200], &[ColdWater]),
        PointType::FloorDrain => ([150, 150, 100], &[GreyWater]),
        PointType::DataSocket => ([80, 80, 80], &[Ethernet]),
        PointType::FibreSocket => ([80, 80, 80], &[Fibre]),
        PointType::AccessPoint => ([200, 200, 50], &[Ethernet]),
        PointType::Camera => ([120, 120, 120], &[Ethernet]),
        PointType::Speaker => ([200, 200, 100], &[Audio]),
        PointType::MotionDetector => ([80, 80, 120], &[IntrusionAlarm]),
        PointType::OpeningContact => ([80, 30, 30], &[IntrusionAlarm]),
        PointType::Keypad => ([120, 120, 150], &[IntrusionAlarm]),
        PointType::Siren => ([200, 200, 200], &[IntrusionAlarm]),
        PointType::SmokeDetector | PointType::HeatDetector => ([120, 120, 60], &[FireAlarm]),
        PointType::CallPoint => ([100, 100, 100], &[FireAlarm]),
        PointType::FloodDetector => ([80, 80, 40], &[FloodAlarm]),
        PointType::ShutoffValve => ([100, 100, 100], &[ColdWater]),
        PointType::SolarPanel => ([1134, 1762, 40], &[SolarElectric]),
        PointType::SolarCollector => ([1200, 2000, 100], &[SolarHeating]),
        PointType::Inverter => ([400, 200, 500], &[SolarElectric, Electric]),
        PointType::WaterHeater => ([350, 250, 650], &[ColdWater, HotWater, Gas, Flue]),
        PointType::HotWaterTank => ([600, 600, 1600], &[ColdWater, HotWater]),
        PointType::HeatPump => ([1000, 400, 900], &[HeatingFlow, HeatingReturn, Electric]),
        PointType::Boiler => ([450, 350, 750], &[HeatingFlow, HeatingReturn, Gas, Flue]),
        PointType::BiomassBoiler => ([700, 800, 1400], &[HeatingFlow, HeatingReturn, Flue]),
        PointType::Stove => ([500, 500, 1000], &[Flue]),
        PointType::Radiator => ([800, 100, 600], &[HeatingFlow, HeatingReturn]),
        PointType::AcIndoor => ([800, 200, 300], &[Refrigerant, Condensate, Electric]),
        PointType::AcOutdoor => ([800, 300, 600], &[Refrigerant, Electric]),
        PointType::FanCoil => (
            [1000, 600, 250],
            &[HeatingFlow, HeatingReturn, Condensate, Electric],
        ),
        PointType::Manifold => ([600, 120, 500], &[HeatingFlow, HeatingReturn]),
        PointType::Thermostat => ([80, 80, 80], &[Electric]),
        PointType::Oven => ([600, 600, 600], &[Electric]),
        PointType::Hob => ([600, 520, 60], &[Electric]),
        PointType::Refrigerator => ([600, 650, 1850], &[Electric]),
        PointType::Hood => ([600, 500, 300], &[Electric]),
        PointType::Dryer => ([600, 600, 850], &[Electric]),
        PointType::EvCharger => ([300, 150, 450], &[Electric]),
        PointType::ShutterMotor => ([80, 80, 80], &[Electric]),
        PointType::Urinal => ([350, 350, 600], &[ColdWater, BlackWater]),
    }
}
/// Data, sound and alarm devices.
fn signal(t: PointType) -> bool {
    matches!(
        t,
        PointType::DataSocket
            | PointType::FibreSocket
            | PointType::AccessPoint
            | PointType::Camera
            | PointType::Speaker
            | PointType::MotionDetector
            | PointType::OpeningContact
            | PointType::Keypad
            | PointType::Siren
            | PointType::SmokeDetector
            | PointType::HeatDetector
            | PointType::CallPoint
            | PointType::FloodDetector
    )
}
/// Heating, cooling, hot water, solar and kitchen equipment, and the valves that isolate it.
fn plant(t: PointType) -> bool {
    matches!(
        t,
        PointType::ShutoffValve
            | PointType::SolarPanel
            | PointType::SolarCollector
            | PointType::Inverter
            | PointType::WaterHeater
            | PointType::HotWaterTank
            | PointType::HeatPump
            | PointType::Boiler
            | PointType::BiomassBoiler
            | PointType::Stove
            | PointType::Radiator
            | PointType::AcIndoor
            | PointType::AcOutdoor
            | PointType::FanCoil
            | PointType::Manifold
            | PointType::Thermostat
            | PointType::Oven
            | PointType::Hob
            | PointType::Refrigerator
            | PointType::Hood
            | PointType::Dryer
            | PointType::EvCharger
            | PointType::ShutterMotor
    )
}
/// Systems carried by cables, in conduit or trunking.
pub(super) fn cable(s: System) -> bool {
    matches!(
        s,
        System::Electric
            | System::Knx
            | System::Ethernet
            | System::Fibre
            | System::Audio
            | System::IntrusionAlarm
            | System::FireAlarm
            | System::FloodAlarm
            | System::SolarElectric
    )
}
fn accepts(t: PointType, s: System) -> bool {
    let drainage = matches!(
        s,
        System::BlackWater | System::GreyWater | System::RainWater
    );
    if electrical(t) {
        matches!(s, System::Electric | System::Knx)
    } else if signal(t) {
        cable(s) && s != System::SolarElectric
    } else if plant(t) {
        !drainage && !matches!(s, System::Fibre | System::Audio)
    } else {
        drainage
            || matches!(
                s,
                System::ColdWater | System::HotWater | System::HotWaterReturn
            )
    }
}
/// A panel feeds points that share one of its cable systems. An electric panel also feeds
/// appliances and KNX devices. An inverter collects its solar panels.
fn feeds(source: &model::Member, point: &model::Member) -> bool {
    let (Some(from), Some(to), Some(t)) = (&source.systems, &point.systems, point.point_type)
    else {
        return false;
    };
    if source.point_type == Some(PointType::Inverter) {
        return t == PointType::SolarPanel;
    }
    source.box_type == Some(BoxType::Panel)
        && (from.iter().any(|s| cable(*s) && to.contains(s))
            || (from.contains(&System::Electric) && !signal(t) && !plant(t)))
}
fn controller(t: PointType) -> bool {
    matches!(
        t,
        PointType::Switch
            | PointType::Sensor
            | PointType::Actuator
            | PointType::Thermostat
            | PointType::Keypad
            | PointType::MotionDetector
            | PointType::OpeningContact
            | PointType::SmokeDetector
            | PointType::HeatDetector
            | PointType::CallPoint
            | PointType::FloodDetector
    )
}
fn controllable(t: PointType) -> bool {
    matches!(
        t,
        PointType::Light
            | PointType::Socket
            | PointType::Actuator
            | PointType::Irrigation
            | PointType::Siren
            | PointType::ShutoffValve
            | PointType::WaterHeater
            | PointType::HeatPump
            | PointType::Boiler
            | PointType::BiomassBoiler
            | PointType::Stove
            | PointType::Radiator
            | PointType::AcIndoor
            | PointType::FanCoil
            | PointType::Manifold
            | PointType::ShutterMotor
    )
}
fn electrical(t: PointType) -> bool {
    matches!(
        t,
        PointType::Socket
            | PointType::Switch
            | PointType::Light
            | PointType::Sensor
            | PointType::Actuator
    )
}
fn mm(v: f64) -> i64 {
    (v * 1000.).round() as i64
}
fn air(s: System) -> bool {
    matches!(
        s,
        System::SupplyAir | System::ReturnAir | System::ExhaustAir
    )
}
/// Grey water may discharge into a black water run. Other systems stay separate.
fn joins(a: &[System], b: &[System]) -> bool {
    a.iter().any(|x| {
        b.iter().any(|y| {
            x == y
                || matches!(
                    (x, y),
                    (System::GreyWater, System::BlackWater)
                        | (System::BlackWater, System::GreyWater)
                )
        })
    })
}
/// Centre of one pipe end in half millimetres, relative to its floor.
fn end_point(p: &model::Member, end: bool) -> [i64; 3] {
    let (x, y, z) = (2 * mm(p.x), 2 * mm(p.y), 2 * mm(p.elevation));
    let d = mm(p.diameter.unwrap_or(p.height));
    if p.vertical == Some(true) {
        return [x + d, y + d, z + if end { 2 * mm(p.height) } else { 0 }];
    }
    let high_start = matches!(p.downhill, Some(Downhill::East | Downhill::North));
    let raised = if p.downhill.is_some() && high_start != end {
        2 * mm(p.fall.unwrap_or(0.))
    } else {
        0
    };
    let z = z + d + raised;
    if p.along_x {
        [x + if end { 2 * mm(p.width) } else { 0 }, y + d, z]
    } else {
        [x + d, y + if end { 2 * mm(p.depth) } else { 0 }, z]
    }
}
fn reaches(p: [i64; 3], m: &model::Member, shift: i64) -> bool {
    [
        (mm(m.x), mm(m.width)),
        (mm(m.y), mm(m.depth)),
        (mm(m.elevation) + shift, mm(m.height)),
    ]
    .iter()
    .zip(p)
    .all(|(&(start, size), v)| v >= 2 * start && v <= 2 * (start + size))
}

impl Parser {
    pub(super) fn system(&mut self) -> Result<System> {
        let s = System::from_token(self.peek())
            .ok_or_else(|| self.error("N001", "Unknown service system"))?;
        self.pos += 1;
        Ok(s)
    }
    fn systems(&mut self, kind: MemberKind) -> Result<Option<Vec<System>>> {
        if self.peek() != "system" {
            return Ok(None);
        }
        self.take("system")?;
        let start = self.pos;
        let mut all = vec![];
        if matches!(kind, MemberKind::Box | MemberKind::Point) && self.peek() == "[" {
            self.take("[")?;
            loop {
                let s = self.system()?;
                if all.contains(&s) {
                    self.pos -= 1;
                    return Err(self.error("N001", "Repeated service system"));
                }
                all.push(s);
                if self.peek() != "," {
                    break;
                }
                self.take(",")?;
            }
            self.take("]")?;
        } else {
            all.push(self.system()?);
        }
        let s = all[0];
        let message = match kind {
            MemberKind::Pipe if air(s) => "Use a duct for an air system",
            MemberKind::Duct if !air(s) && !cable(s) => "A duct carries air or cables",
            _ => return Ok(Some(all)),
        };
        self.pos = start;
        Err(self.error("N001", message))
    }
    fn link(&mut self, word: &str, member: usize) -> Result<Option<Link>> {
        if self.peek() != word {
            return Ok(None);
        }
        self.take(word)?;
        let token = self.pos;
        let (floor, target) = match self.peek().split_once('.') {
            Some((f, t)) => (Some(f.to_owned()), t.to_owned()),
            None => (None, self.peek().to_owned()),
        };
        if target.is_empty() || target == "}" {
            return Err(self.error("A002", "Expected an identifier"));
        }
        self.pos += 1;
        Ok(Some(Link {
            member,
            token,
            end: word == "end",
            floor,
            target,
        }))
    }
    fn connect(&mut self, link: &Link, members: &[model::Member], level: &Level) -> Result<String> {
        self.pos = link.token;
        let pipe = &members[link.member];
        let (floor, pool, shift) = match &link.floor {
            Some(f) if f != level.name => match level.below.filter(|b| b.name == *f) {
                Some(b) => (
                    b.name.as_str(),
                    b.members.as_deref().unwrap_or(&[]),
                    mm(b.elevation) - level.elevation,
                ),
                None => {
                    return Err(self.error(
                        "N003",
                        "Connect to this floor or the immediately preceding floor",
                    ))
                }
            },
            _ => (level.name, members, 0),
        };
        let other = pool
            .iter()
            .find(|m| {
                m.id == link.target
                    && matches!(
                        m.kind,
                        MemberKind::Pipe | MemberKind::Box | MemberKind::Point
                    )
            })
            .filter(|m| !std::ptr::eq(*m, pipe))
            .ok_or_else(|| {
                self.error("N003", "Expected another pipe, box or point to connect to")
            })?;
        match (&pipe.systems, &other.systems) {
            (Some(a), Some(b)) if joins(a, b) => {}
            (Some(_), Some(_)) => {
                return Err(self.error("N005", "Connected elements carry different systems"))
            }
            _ => return Err(self.error("N005", "Declare a system on both connected elements")),
        }
        if !reaches(end_point(pipe, link.end), other, shift) {
            return Err(self.error(
                "N004",
                &format!(
                    "The {} of {} does not reach {}",
                    if link.end { "end" } else { "start" },
                    pipe.id,
                    other.id
                ),
            ));
        }
        Ok(format!("{floor}.{}", other.id))
    }
    fn reference(&mut self, floor: usize, member: usize, circuit: bool) -> Result<()> {
        let word = self.peek();
        if !word.starts_with(|c: char| c.is_ascii_alphabetic()) {
            return Err(self.error("A002", "Expected an identifier"));
        }
        self.references.push(Reference {
            floor,
            member,
            token: self.pos,
            circuit,
        });
        self.pos += 1;
        Ok(())
    }
    /// Resolve circuits and controls once every floor is known.
    pub(super) fn resolve_references(&mut self, floors: &mut [model::Floor]) -> Result<()> {
        let resume = self.pos;
        for r in std::mem::take(&mut self.references) {
            self.pos = r.token;
            let (name, id) = match self.peek().split_once('.') {
                Some((f, id)) => (f.to_owned(), id.to_owned()),
                None => (floors[r.floor].name.clone(), self.peek().to_owned()),
            };
            let target = floors
                .iter()
                .position(|f| f.name == name)
                .and_then(|i| {
                    let j = floors[i]
                        .members
                        .as_ref()?
                        .iter()
                        .position(|m| m.id == id || m.id == format!("{id}_motor"))?;
                    Some((i, j))
                })
                .filter(|t| *t != (r.floor, r.member))
                .map(|(i, j)| &floors[i].members.as_ref().expect("resolved floor")[j]);
            let key = format!("{name}.{}", target.map_or(id.as_str(), |m| m.id.as_str()));
            let own = &floors[r.floor].members.as_ref().expect("declared point")[r.member];
            let valid = target.is_some_and(|m| {
                if r.circuit {
                    feeds(m, own)
                } else {
                    m.point_type.is_some_and(controllable)
                }
            });
            if !valid {
                return Err(if r.circuit {
                    self.error(
                        "N008",
                        "A circuit starts from a panel that carries its system",
                    )
                } else {
                    self.error("N009", "Expected a point that can be controlled")
                });
            }
            let own = &mut floors[r.floor].members.as_mut().expect("declared point")[r.member];
            if r.circuit {
                own.fed_from = Some(key);
            } else {
                let all = own.controls.get_or_insert_with(Vec::new);
                if all.contains(&key) {
                    return Err(self.error("N009", "Repeated control target"));
                }
                all.push(key);
            }
        }
        self.pos = resume;
        Ok(())
    }
    pub(super) fn members(
        &mut self,
        rooms: &[Room],
        walls: &[model::Wall],
        stair: Option<&model::Stair>,
        level: Level,
        physical: bool,
        interior: &mut Interior,
    ) -> Result<Vec<model::Member>> {
        let floor = level.index;
        let mut members: Vec<model::Member> = vec![];
        let mut links = vec![];
        let mut above = None;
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
        let m = |v: i64| v as f64 / 1000.;
        let shell = Shell {
            rooms,
            walls,
            stair,
            physical,
            height: level.height,
            lowest: level.lowest,
        };
        loop {
            if matches!(self.peek(), "ceiling" | "underfloor" | "tiling") {
                self.interior(&shell, &mut ids, interior)?;
                continue;
            }
            if self.peek() == "sill" {
                let sill = self.sill(rooms, walls, &mut ids, &interior.sills)?;
                interior.sills.push(sill);
                continue;
            }
            if self.peek() == "slats" {
                let screen = self.slats(level.height, &mut ids)?;
                interior.slats.push(screen);
                continue;
            }
            if self.peek() == "shutter" {
                let (shutter, motor) =
                    self.shutter(rooms, walls, level.height, &mut ids, &interior.shutters)?;
                interior.shutters.push(shutter);
                if let Some(mut motor) = motor {
                    if self.peek() == "circuit" {
                        self.take("circuit")?;
                        motor.circuit = Some(self.name()?);
                        self.take("from")?;
                        self.reference(floor, members.len(), true)?;
                    }
                    members.push(motor);
                }
                self.take("}")?;
                continue;
            }
            let Some(kind) = MemberKind::from_token(self.peek()) else {
                break;
            };
            self.pos += 1;
            let id = self.name()?;
            if !ids.insert(id.clone()) {
                return Err(self.error("C001", "Duplicate coordination element ID on this floor"));
            }
            self.take("{")?;
            let pipe = kind == MemberKind::Pipe;
            let box_type = if kind == MemberKind::Box {
                self.take("type")?;
                let t = BoxType::from_token(self.peek())
                    .ok_or_else(|| self.error("N006", "Unknown box type"))?;
                self.pos += 1;
                Some(t)
            } else {
                None
            };
            let point_type = if kind == MemberKind::Point {
                self.take("type")?;
                let t = PointType::from_token(self.peek())
                    .ok_or_else(|| self.error("N007", "Unknown point type"))?;
                self.pos += 1;
                Some(t)
            } else {
                None
            };
            let mut systems = if matches!(
                kind,
                MemberKind::Pipe | MemberKind::Duct | MemberKind::Box | MemberKind::Point
            ) {
                self.systems(kind)?
            } else {
                None
            };
            if let Some(t) = point_type {
                let own = systems.get_or_insert_with(|| point_defaults(t).1.to_vec());
                if !own.iter().all(|s| accepts(t, *s)) {
                    return Err(self.error("N007", "This point cannot use that system"));
                }
            }
            if kind == MemberKind::Box && systems.is_none() {
                return Err(self.error("N001", "A box needs a service system"));
            }
            let material_id = if pipe && self.peek() == "material" {
                self.take("material")?;
                Some(self.material_name()?)
            } else {
                None
            };
            self.take("at")?;
            let (x, y) = self.pair()?;
            let mut run = Run::X;
            let mut diameter = 0;
            let mut insulation = None;
            let (width, depth, mut h) = if pipe {
                if self.peek() == "vertical" {
                    run = Run::Up;
                } else {
                    self.take("along")?;
                    run = match self.peek() {
                        "x" => Run::X,
                        "y" => Run::Y,
                        _ => return Err(self.error("C002", "Pipe direction must be x or y")),
                    };
                }
                self.pos += 1;
                self.take("length")?;
                let length = self.length()?;
                self.take("diameter")?;
                let d = self.length()?;
                diameter = d;
                if self.peek() == "insulation" {
                    self.take("insulation")?;
                    let t = self.length()?;
                    if t <= 0 {
                        return Err(self.error("C003", "Insulation must be positive"));
                    }
                    insulation = Some(t);
                }
                match run {
                    Run::X => (length, d, d),
                    Run::Y => (d, length, d),
                    Run::Up => (d, d, length),
                }
            } else if let Some(t) = point_type.filter(|_| self.peek() != "size") {
                let [w, d, h] = point_defaults(t).0;
                (w, d, h)
            } else {
                self.take("size")?;
                let (w, d) = self.pair()?;
                self.take("height")?;
                (w, d, self.length()?)
            };
            self.take("elevation")?;
            let z = self.length()?;
            if width <= 0 || depth <= 0 || h <= 0 {
                return Err(self.error("C003", "Coordination dimensions must be positive"));
            }
            let mut fall = None;
            let mut downhill = None;
            if pipe && self.peek() == "fall" {
                self.take("fall")?;
                let drop = self.length()?;
                let length = match run {
                    Run::X => width,
                    Run::Y => depth,
                    Run::Up => 0,
                };
                if drop <= 0 || drop > length {
                    return Err(self.error(
                        "N002",
                        "Fall needs a horizontal run and a drop between zero and its length",
                    ));
                }
                let to = Downhill::from_token(self.peek());
                let matches_run = match run {
                    Run::X => matches!(to, Some(Downhill::East | Downhill::West)),
                    Run::Y => matches!(to, Some(Downhill::North | Downhill::South)),
                    Run::Up => false,
                };
                if !matches_run {
                    return Err(self.error("N002", "Fall must follow the pipe direction"));
                }
                self.pos += 1;
                h += drop;
                fall = Some(m(drop));
                downhill = to;
            }
            let lowest = if kind != MemberKind::Duct && systems.is_some() {
                level.lowest
            } else {
                0
            };
            // Insulation surrounds a horizontal run. It does not extend a riser.
            let wrap = match run {
                Run::Up => 0,
                _ => insulation.unwrap_or(0),
            };
            let top = z + h + wrap;
            let rooftop = kind != MemberKind::Duct && systems.is_some();
            if top > level.height && rooftop && above.is_none() {
                above = Some(self.pos);
            }
            let highest = level.height + if rooftop { ROOFTOP } else { 0 };
            if z - wrap < lowest || top > highest {
                return Err(self.error("C004", "Element must fit between floor and ceiling"));
            }
            if pipe {
                for word in ["start", "end"] {
                    links.extend(self.link(word, members.len())?);
                }
            }
            let circuit = match point_type {
                Some(t) if self.peek() == "circuit" => {
                    if !electrical(t)
                        && !signal(t)
                        && !plant(t)
                        && !matches!(t, PointType::WashingMachine | PointType::Dishwasher)
                    {
                        return Err(self.error("N008", "This point has no circuit"));
                    }
                    self.take("circuit")?;
                    let name = self.name()?;
                    self.take("from")?;
                    self.reference(floor, members.len(), true)?;
                    Some(name)
                }
                _ => None,
            };
            if let Some(t) = point_type.filter(|_| self.peek() == "controls") {
                if !controller(t) {
                    return Err(self.error("N009", "This point cannot control others"));
                }
                self.take("controls")?;
                if self.peek() == "[" {
                    self.take("[")?;
                    self.reference(floor, members.len(), false)?;
                    while self.peek() == "," {
                        self.take(",")?;
                        self.reference(floor, members.len(), false)?;
                    }
                    self.take("]")?;
                } else {
                    self.reference(floor, members.len(), false)?;
                }
            }
            self.take("}")?;
            let vertical = matches!(run, Run::Up);
            let detailed = pipe
                && (vertical
                    || systems.is_some()
                    || material_id.is_some()
                    || insulation.is_some()
                    || fall.is_some());
            members.push(model::Member {
                kind,
                id,
                along_x: pipe && matches!(run, Run::X),
                x: m(x),
                y: m(y),
                width: m(width),
                depth: m(depth),
                height: m(h),
                elevation: m(z),
                systems,
                box_type,
                point_type,
                circuit,
                fed_from: None,
                controls: None,
                material_id,
                diameter: detailed.then_some(m(diameter)),
                insulation: insulation.map(m),
                vertical: vertical.then_some(true),
                fall,
                downhill,
                starts_at: None,
                ends_at: None,
            });
        }
        let resume = self.pos;
        // Only the last floor has open air above it. A roof is always on the last floor.
        let last = self.peek() == "roof"
            || (self.peek() == "}" && self.tokens.get(self.pos + 1).is_some_and(|t| t.1 == "}"));
        if let Some(token) = above.filter(|_| !last) {
            self.pos = token;
            return Err(self.error("C004", "Element must fit between floor and ceiling"));
        }
        for link in &links {
            let id = self.connect(link, &members, &level)?;
            let pipe = &mut members[link.member];
            if link.end {
                pipe.ends_at = Some(id);
            } else {
                pipe.starts_at = Some(id);
            }
        }
        self.pos = resume;
        Ok(members)
    }
}
