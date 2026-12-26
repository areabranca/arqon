use super::{model, Parser, Result, Room};
use model::{BoxType, Downhill, MemberKind, ServiceSystem as System};
use std::collections::BTreeSet;

/// Lowest underside of a typed service below the first floor, in millimetres.
pub(super) const DEEPEST: i64 = -10_000;

pub(super) struct Level<'a> {
    pub name: &'a str,
    pub elevation: i64,
    pub height: i64,
    pub lowest: i64,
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
    fn system(&mut self) -> Result<System> {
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
        if kind == MemberKind::Box && self.peek() == "[" {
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
            MemberKind::Duct if !air(s) && s != System::Electric => {
                "A duct carries air or electric cables"
            }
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
            .find(|m| m.id == link.target && matches!(m.kind, MemberKind::Pipe | MemberKind::Box))
            .filter(|m| !std::ptr::eq(*m, pipe))
            .ok_or_else(|| self.error("N003", "Expected another pipe or box to connect to"))?;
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
    pub(super) fn members(
        &mut self,
        rooms: &[Room],
        walls: &[model::Wall],
        stair: Option<&model::Stair>,
        level: Level,
    ) -> Result<Vec<model::Member>> {
        let mut members: Vec<model::Member> = vec![];
        let mut links = vec![];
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
        while let Some(kind) = MemberKind::from_token(self.peek()) {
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
            let systems = if matches!(kind, MemberKind::Pipe | MemberKind::Duct | MemberKind::Box) {
                self.systems(kind)?
            } else {
                None
            };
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
            if z - wrap < lowest || z + h + wrap > level.height {
                return Err(self.error("C004", "Element must fit between floor and ceiling"));
            }
            if pipe {
                for word in ["start", "end"] {
                    links.extend(self.link(word, members.len())?);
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
