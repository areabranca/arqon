//! Shared service route geometry. Stormwater networks own the directed links.
use super::{model::*, Parser, Result};
use std::collections::{BTreeMap, BTreeSet};
impl Parser {
    fn routing_xyz(&mut self) -> Result<[i64; 3]> {
        self.take("(")?;
        let x = self.length()?;
        self.take(",")?;
        let y = self.length()?;
        self.take(",")?;
        let z = self.length()?;
        self.take(")")?;
        Ok([x, y, z])
    }
    fn wall_host(&mut self, floors: &[Floor]) -> Result<String> {
        let f = self.name()?;
        self.take("/")?;
        let w = self.name()?;
        if !floors
            .iter()
            .any(|q| q.name == f && q.walls.iter().any(|a| a.id == w))
        {
            return Err(self.error("P066", "Unknown wall host"));
        }
        Ok(format!("{f}/{w}"))
    }
    pub(super) fn routing(
        &mut self,
        floors: &[Floor],
        physical: Option<&PhysicalMm>,
    ) -> Result<Option<RoutingMm>> {
        if self.peek() == "}" {
            return Ok(None);
        }
        let mut data = RoutingMm {
            terrain: None,
            foundations: None,
            crawlspaces: None,
            ventilation: None,
            shafts: vec![],
            networks: vec![],
            sheets: vec![],
            drains: vec![],
        };
        let mut keys = BTreeSet::new();
        while self.peek() != "}" {
            let line = self.tokens[self.pos].0;
            let tag = self.name()?;
            let id = self.name()?;
            if !keys.insert((tag.clone(), id.clone())) || keys.len() > 256 {
                return Err(self.error("P066", "Repeated routing ID or limit exceeded"));
            }
            self.take("{")?;
            match tag.as_str() {
                "terrain" => {
                    if data.terrain.is_some() {
                        return Err(self.error("P071", "Expected one terrain per project"));
                    }
                    data.terrain = Some(self.terrain(id, floors)?);
                }
                "foundation" => {
                    let structure = self.foundation(id, floors)?;
                    data.foundations
                        .get_or_insert_with(Vec::new)
                        .push(structure);
                }
                "crawlspace" => {
                    let space = self.crawlspace(
                        id,
                        floors,
                        data.foundations.as_deref().unwrap_or_default(),
                    )?;
                    data.crawlspaces.get_or_insert_with(Vec::new).push(space);
                }
                "ventilation" => {
                    let air = self.ventilation(id, floors, &data.shafts)?;
                    data.ventilation.get_or_insert_with(Vec::new).push(air);
                }
                "serviceShaft" => {
                    self.take("at")?;
                    let at = self.routing_xyz()?;
                    self.take("size")?;
                    let size = self.routing_xyz()?;
                    if size.iter().any(|n| *n <= 0) {
                        return Err(self.error("P066", "Expected positive shaft dimensions"));
                    }
                    let access = self.peek() == "access";
                    if access {
                        self.take("access")?;
                    }
                    self.take("}")?;
                    data.shafts.push(ServiceShaft {
                        id,
                        at,
                        size,
                        access,
                    });
                }
                "roofSheet" => {
                    self.take("host")?;
                    let host = self.wall_host(floors)?;
                    self.take("material")?;
                    let material = self.name()?;
                    let mm = self.dim("thickness")?;
                    self.take("path")?;
                    let path = self.physical_list(64, Self::xy)?;
                    self.take("strips")?;
                    let strips = self.physical_list(128, Self::xy)?;
                    let range = if self.peek() == "range" {
                        self.take("range")?;
                        Some(self.xy()?)
                    } else {
                        None
                    };
                    let lap = self.dim("lap")?;
                    if path.len() != 2 || mm < 1 || mm > 100 || lap < 0 || strips.is_empty() {
                        return Err(self.error("P066", "Use an independent straight roof sheet"));
                    }
                    data.sheets.push(RoofSheet {
                        line,
                        end_line: self.physical_end()?,
                        id,
                        host,
                        material,
                        mm,
                        path,
                        strips,
                        range,
                        lap,
                    });
                }
                "drainage" => {
                    if !data.sheets.iter().any(|s| s.id == id) {
                        return Err(self.error("P066", "Declare the roofSheet before drainage"));
                    }
                    self.take("slope")?;
                    let sign = if self.peek() == "-" {
                        self.take("-")?;
                        -1.0
                    } else {
                        1.0
                    };
                    let slope = sign * self.number()?;
                    self.take("gutterSlope")?;
                    let gutter_slope = self.number()?;
                    let low = self.dim("low")?;
                    self.take("outlet")?;
                    let outlet = if self.peek() == "none" {
                        self.take("none")?;
                        None
                    } else {
                        Some(self.length()?)
                    };
                    let width = self.dim("width")?;
                    let diameter = self.dim("diameter")?;
                    let discharge = self.dim("discharge")?;
                    if slope.abs() > 100.
                        || gutter_slope > 20.
                        || !(40..=1000).contains(&width)
                        || diameter < 20
                        || diameter > width - 6
                    {
                        return Err(self.error("P066", "Invalid gutter or downpipe dimensions"));
                    }
                    data.drains.push(RoofDrain {
                        line,
                        end_line: self.physical_end()?,
                        roof: id,
                        slope,
                        gutter_slope,
                        low,
                        outlet,
                        width,
                        diameter,
                        discharge,
                    })
                }
                "stormwater" => {
                    let roof = physical
                        .and_then(|p| p.catchments.iter().find(|r| r.spec.id == id))
                        .ok_or_else(|| self.error("P066", "Expected a native catchment"))?;
                    data.networks
                        .push(self.network(line, id, &roof.spec, &data.shafts, floors)?)
                }
                _ => {
                    return Err(self.error("A001", "Expected a routing declaration or building end"))
                }
            }
        }
        for system in data.foundations.iter().flatten() {
            for drain in system.perimeter.iter().flatten() {
                if !data.networks.iter().any(|n| {
                    n.roof == drain.network
                        && n.nodes
                            .iter()
                            .any(|v| v.id == drain.chamber && v.kind == RainNodeKind::Chamber)
                        && n.boxes.iter().any(|b| b.node == drain.chamber)
                }) {
                    return Err(
                        self.error("P070", "Expected a stormwater chamber with box geometry")
                    );
                }
            }
        }
        Ok(Some(data))
    }
    fn terrain(&mut self, id: String, floors: &[Floor]) -> Result<TerrainGrid> {
        self.take("floor")?;
        let floor = self.name()?;
        if !floors.iter().any(|f| f.name == floor) {
            return Err(self.error("P071", "Unknown terrain datum floor"));
        }
        let datum = self.dim("datum")?;
        let cover = self.dim("cover")?;
        let separation = self.dim("separation")?;
        if cover < 0 || separation < 0 {
            return Err(self.error("P071", "Expected nonnegative cover and separation targets"));
        }
        let (xs, ys) = if self.peek() == "x" {
            self.take("x")?;
            let xs = self.physical_list(64, Self::length)?;
            self.take("y")?;
            let ys = self.physical_list(64, Self::length)?;
            if [&xs, &ys].iter().any(|a| a.len() < 2 || a.windows(2).any(|p| p[0] >= p[1])) {
                return Err(self.error("P071", "Use at least two strictly increasing coordinates per axis"));
            }
            (xs, ys)
        } else {
            (vec![], vec![])
        };
        let tin = if xs.is_empty() || self.peek() == "tin" {
            Some(self.terrain_tin()?)
        } else {
            None
        };
        let count = tin.as_ref().map_or(xs.len() * ys.len(), |t| t.points.len());
        self.take("existing")?;
        let existing = self.physical_list(10000, Self::length)?;
        if existing.len() != count {
            return Err(self.error("P071", "Expected one existing height per vertex"));
        }
        if let Some(t) = &tin {
            if t.contours.iter().any(|path| path.iter().any(|&i| existing[i] != existing[path[0]])) {
                return Err(self.error("P072", "A contour must have a constant existing elevation"));
            }
        }
        self.take("proposed")?;
        let proposed = self.physical_list(10000, Self::length)?;
        if proposed.len() != if xs.is_empty() { count } else { xs.len() * ys.len() } {
            return Err(self.error("P071", "Expected one proposed height per vertex"));
        }
        let excavation = if self.peek() == "excavation" {
            self.take("excavation")?;
            let clearances = self.routing_xyz()?;
            if clearances.iter().any(|&v| v < 0) {
                return Err(self.error("P071", "Use non-negative footing, trench and bottom clearances"));
            }
            Some(clearances)
        } else {
            None
        };
        let pads = self.building_pads(tin.as_ref(), &xs, &ys)?;
        let mut buried = Vec::new();
        let mut ids = BTreeSet::new();
        while self.peek() == "buried" {
            self.take("buried")?;
            let key = self.name()?;
            let kind = self.name()?;
            let diameter = self.dim("diameter")?;
            if !matches!(
                kind.as_str(),
                "water" | "sewer" | "power" | "data" | "gas" | "other"
            ) || diameter <= 0
                || !ids.insert(key.clone())
                || ids.len() > 64
            {
                return Err(self.error("P071","Use unique buried runs, positive diameter and water, sewer, power, data, gas or other"));
            }
            self.take("path")?;
            let path = self.physical_list(64, Self::routing_xyz)?;
            if path.len() < 2 || path.windows(2).any(|p| p[0] == p[1]) {
                return Err(self.error("P071", "Use at least two points with nonzero segments"));
            }
            buried.push(BuriedRun {
                id: key,
                kind,
                diameter,
                path,
            });
        }
        self.take("}")?;
        Ok(TerrainGrid {
            excavation,
            pads,
            tin,
            id,
            floor,
            datum,
            cover,
            separation,
            xs,
            ys,
            existing,
            proposed,
            buried,
        })
    }
    fn air_flow(&mut self) -> Result<f64> {
        let q = self.number()?;
        self.take("m3")?;
        self.take("/")?;
        self.take("h")?;
        if q <= 0.0 {
            return Err(self.error("P067", "Expected positive air flow"));
        }
        Ok(q)
    }
    fn air_room(&mut self, f: &Floor) -> Result<String> {
        let id = self.name()?;
        if !f
            .rooms
            .iter()
            .any(|r| r.name == id && r.kind == SpaceKind::Room)
        {
            return Err(self.error("P067", "Unknown ventilation room"));
        }
        Ok(id)
    }
    fn foundation(&mut self, id: String, floors: &[Floor]) -> Result<Foundation> {
        self.take("floor")?;
        let floor = self.name()?;
        if !floors.iter().any(|f| f.name == floor) {
            return Err(self.error("P069", "Unknown foundation floor"));
        }
        let mut keys = BTreeSet::new();
        let mut members = Vec::new();
        let mut openings = Vec::<ServiceOpening>::new();
        while self.peek() == "member" {
            self.take("member")?;
            let key = self.name()?;
            if !keys.insert(key.clone()) || members.len() >= 256 {
                return Err(self.error("P069", "Repeated foundation member or limit exceeded"));
            }
            let kind = FoundationKind::from_token(&self.name()?).ok_or_else(|| {
                self.error("P069", "Expected pad, strip, beam, raft or retaining")
            })?;
            self.take("at")?;
            let at = self.routing_xyz()?;
            self.take("size")?;
            let size = self.routing_xyz()?;
            if size.iter().any(|n| *n <= 0) {
                return Err(self.error("P069", "Foundation dimensions must be positive"));
            }
            self.take("axis")?;
            let axis = OpeningAxis::from_token(&self.name()?)
                .ok_or_else(|| self.error("P069", "Opening axis must be x, y or z"))?;
            let waterproof = self.peek() == "waterproof";
            if waterproof {
                self.take("waterproof")?
            }
            members.push(FoundationMember {
                id: key,
                kind,
                at,
                size,
                axis,
                waterproof,
            });
        }
        if members.is_empty() {
            return Err(self.error("P069", "Expected at least one foundation member"));
        }
        while self.peek() == "opening" {
            let line = self.tokens[self.pos].0;
            self.take("opening")?;
            let name = self.name()?;
            if !keys.insert(name.clone()) || openings.len() >= 512 {
                return Err(self.error("P069", "Repeated opening or limit exceeded"));
            }
            self.take("host")?;
            let host = self.name()?;
            let h = members
                .iter()
                .find(|q| q.id == host)
                .ok_or_else(|| self.error("P069", "Missing opening host in this foundation"))?;
            self.take("at")?;
            let at = self.xy()?;
            let diameter = self.dim("diameter")?;
            let sleeve = if self.peek() == "sleeve" {
                let t = self.dim("sleeve")?;
                if t <= 0 {
                    return Err(self.error("P069", "Expected positive sleeve thickness"));
                }
                t
            } else {
                0
            };
            let sealed = self.peek() == "sealed";
            if sealed {
                self.take("sealed")?
            }
            let indices = match h.axis {
                OpeningAxis::X => [1, 2],
                OpeningAxis::Y => [0, 2],
                OpeningAxis::Z => [0, 1],
            };
            if diameter <= 2 * sleeve
                || indices.iter().enumerate().any(|(i, &j)| {
                    let d = at[i] - h.at[j];
                    2 * d <= diameter || 2 * (h.size[j] - d) <= diameter
                })
            {
                return Err(self.error(
                    "P069",
                    "Bore must fit inside the host and leave a positive clear diameter",
                ));
            }
            if openings.iter().any(|o| {
                o.host == host
                    && ((o.at[0] - at[0]) as f64).hypot((o.at[1] - at[1]) as f64) * 2.0
                        <= (diameter + o.diameter) as f64
            }) {
                return Err(self.error("P069", "Overlapping or tangent openings"));
            }
            openings.push(ServiceOpening {
                id: name,
                line,
                host,
                at,
                diameter,
                sleeve,
                sealed,
            });
        }
        let mut liners = Vec::<BaseLiner>::new();
        let mut faces = BTreeSet::new();
        while self.peek() == "membrane" {
            let line = self.tokens[self.pos].0;
            self.take("membrane")?;
            let key = self.name()?;
            self.take("host")?;
            let host = self.name()?;
            self.take("face")?;
            let face = self.name()?;
            if !keys.insert(key.clone())
                || liners.len() >= 256
                || !members.iter().any(|m| m.id == host)
                || !matches!(
                    face.as_str(),
                    "west" | "east" | "south" | "north" | "bottom" | "top"
                )
                || !faces.insert((host.clone(), face.clone()))
            {
                return Err(self.error("P070", "Expected a unique membrane on a known member face"));
            }
            self.take("material")?;
            let material = self.surface_material()?;
            let thickness = self.dim("thickness")?;
            let (join, lap) = if self.peek() == "join" {
                self.take("join")?;
                let other = self.name()?;
                if !liners.iter().any(|p| p.id == other) {
                    return Err(self.error("P070", "Join requires an earlier membrane"));
                }
                (Some(other), self.dim("lap")?)
            } else {
                (None, 0)
            };
            if thickness <= 0 || lap < 0 {
                return Err(self.error("P070", "Expected positive thickness and nonnegative lap"));
            }
            liners.push(BaseLiner {
                id: key,
                line,
                host,
                face,
                material,
                thickness,
                join,
                lap,
            });
        }
        let mut perimeter = Vec::new();
        while self.peek() == "perimeterDrain" {
            let line = self.tokens[self.pos].0;
            self.take("perimeterDrain")?;
            let key = self.name()?;
            let diameter = self.dim("diameter")?;
            let gravel = self.dim("gravel")?;
            let fabric = self.peek() == "geotextile";
            if fabric {
                self.take("geotextile")?;
            }
            if !keys.insert(key.clone()) || perimeter.len() >= 64 || diameter <= 0 || gravel < 0 {
                return Err(self.error(
                    "P070",
                    "Expected unique drain with positive diameter and nonnegative gravel cover",
                ));
            }
            self.take("path")?;
            self.take("[")?;
            let mut path = vec![self.routing_xyz()?];
            while self.peek() == "," {
                self.take(",")?;
                let next = self.routing_xyz()?;
                if path.len() >= 128 || path.last().unwrap()[..2] == next[..2] {
                    return Err(
                        self.error("P070", "Expected a horizontal run and at most 128 points")
                    );
                }
                path.push(next);
            }
            self.take("]")?;
            if path.len() < 2 {
                return Err(self.error("P070", "Expected at least two drain points"));
            }
            self.take("to")?;
            let network = self.name()?;
            self.take("/")?;
            let chamber = self.name()?;
            perimeter.push(PerimeterDrain {
                id: key,
                line,
                diameter,
                gravel,
                fabric,
                path,
                network,
                chamber,
            });
        }
        self.take("}")?;
        Ok(Foundation {
            liners: (!liners.is_empty()).then_some(liners),
            perimeter: (!perimeter.is_empty()).then_some(perimeter),
            id,
            floor,
            members,
            openings,
        })
    }
    fn crawlspace(
        &mut self,
        id: String,
        floors: &[Floor],
        foundations: &[Foundation],
    ) -> Result<Crawlspace> {
        self.take("floor")?;
        let floor = self.name()?;
        let f = floors
            .iter()
            .find(|f| f.name == floor)
            .ok_or_else(|| self.error("P068", "Unknown floor"))?;
        let ground = self.dim("ground")?;
        let grade = self.dim("grade")?;
        let depth = -((f.slab * 1000.).round() as i64) - ground;
        if depth <= 0 || f.slab <= 0. {
            return Err(self.error("P068", "Provide a slab and ground below its underside"));
        }
        let mut keys = BTreeSet::new();
        let mut zones = Vec::<CrawlZone>::new();
        let mut vents = Vec::new();
        while matches!(self.peek(), "zone" | "split") {
            let split = self.name()? == "split";
            let name = self.name()?;
            let second = if split { Some(self.name()?) } else { None };
            self.take("at")?;
            let at = self.xy()?;
            self.take("size")?;
            let size = self.xy()?;
            if !keys.insert(name.clone())
                || zones.len() >= 128
                || size.iter().any(|d| *d <= 0)
                || zones.iter().any(|q| {
                    (0..2).all(|j| at[j] < q.at[j] + q.size[j] && q.at[j] < at[j] + size[j])
                })
            {
                return Err(self.error(
                    "P068",
                    "Expected distinct, non-overlapping rectangular zones",
                ));
            }
            if let Some(second) = second {
                if !keys.insert(second.clone()) || zones.len() > 126 {
                    return Err(self.error("P069", "Duplicate zone or limit exceeded"));
                }
                self.take("by")?;
                let group = self.name()?;
                self.take("/")?;
                let member = self.name()?;
                let h = foundations
                    .iter()
                    .find(|q| q.id == group && q.floor == floor)
                    .and_then(|q| q.members.iter().find(|h| h.id == member))
                    .ok_or_else(|| {
                        self.error("P069", "Declare the foundation divider first on this floor")
                    })?;
                let j = match h.axis {
                    OpeningAxis::X => 0,
                    OpeningAxis::Y => 1,
                    _ => return Err(self.error("P069", "Divider needs a horizontal opening axis")),
                };
                let k = 1 - j;
                if !matches!(
                    h.kind,
                    FoundationKind::Beam | FoundationKind::Retaining | FoundationKind::Strip
                ) || h.at[k] > at[k]
                    || h.at[k] + h.size[k] < at[k] + size[k]
                    || h.at[2] > ground
                    || h.at[2] + h.size[2] < ground + depth
                    || h.at[j] <= at[j]
                    || h.at[j] + h.size[j] >= at[j] + size[j]
                    || h.size[j] % 2 != 0
                {
                    return Err(self.error(
                        "P069",
                        "Divider must span the full void, with its centre on a whole millimetre",
                    ));
                }
                let mut first = size;
                first[j] = h.at[j] + h.size[j] / 2 - at[j];
                let mut other = at;
                other[j] += first[j];
                let mut remaining = size;
                remaining[j] -= first[j];
                zones.push(CrawlZone {
                    id: name,
                    at,
                    size: first,
                });
                zones.push(CrawlZone {
                    id: second,
                    at: other,
                    size: remaining,
                });
            } else {
                zones.push(CrawlZone { id: name, at, size });
            }
        }
        if zones.is_empty() {
            return Err(self.error("P068", "Expected at least one crawlspace zone"));
        }
        while matches!(self.peek(), "vent" | "passage") {
            let line = self.tokens[self.pos].0;
            let passage = self.name()? == "passage";
            let name = self.name()?;
            if !keys.insert(name.clone()) || vents.len() >= 384 {
                return Err(self.error("P068", "Duplicate opening or limit exceeded"));
            }
            self.take("from")?;
            let from = self.name()?;
            let zone = zones
                .iter()
                .find(|q| q.id == from)
                .ok_or_else(|| self.error("P068", "Unknown source zone"))?;
            self.take("side")?;
            let side = VentSide::from_token(&self.name()?)
                .ok_or_else(|| self.error("P068", "Expected a cardinal side"))?;
            let offset = self.dim("offset")?;
            let diameter = self.dim("diameter")?;
            let j = if matches!(side, VentSide::West | VentSide::East) {
                0
            } else {
                1
            };
            let plus = matches!(side, VentSide::North | VentSide::East);
            let edge = zone.at[j] + if plus { zone.size[j] } else { 0 };
            let axis = zone.at[1 - j] + offset;
            if diameter <= 0
                || diameter > depth
                || offset * 2 < diameter
                || (zone.size[1 - j] - offset) * 2 < diameter
            {
                return Err(self.error("P068", "Opening does not fit the zone face"));
            }
            let mut to = None;
            let mut host = None;
            let mut top = None;
            let mode = if passage {
                self.take("to")?;
                to = Some(self.name()?);
                VentMount::Passage
            } else {
                self.take("mount")?;
                let mode = VentMount::from_token(&self.name()?)
                    .filter(|m| *m != VentMount::Passage)
                    .ok_or_else(|| self.error("P068", "Use direct, embedded or external"))?;
                if mode == VentMount::Embedded {
                    host = Some(self.wall_host(floors)?)
                }
                if mode != VentMount::Direct {
                    let z = self.dim("top")?;
                    if z <= ground + depth / 2 {
                        return Err(self.error("P068", "Riser must ascend"));
                    }
                    top = Some(z);
                }
                mode
            };
            let mut linked = false;
            for q in &zones {
                if q.at[j] + if plus { 0 } else { q.size[j] } != edge {
                    continue;
                }
                let a = 2 * (axis - q.at[1 - j]);
                let b = 2 * q.size[1 - j] - a;
                if a <= -diameter || b <= -diameter {
                    continue;
                }
                if Some(&q.id) != to.as_ref() || a < diameter || b < diameter {
                    return Err(self.error("P068", "Check shared face and passage width"));
                }
                linked = true;
            }
            if passage && !linked {
                return Err(self.error("P068", "Passage must join adjacent zones"));
            }
            let local_grade = if !passage && self.peek() == "grade" {
                Some(self.dim("grade")?)
            } else {
                None
            };
            let blocked = self.peek() == "blocked";
            if blocked {
                self.take("blocked")?;
            }
            vents.push(CrawlVent {
                local_grade,
                id: name,
                line,
                from,
                side,
                offset,
                diameter,
                mode,
                to,
                host,
                top,
                blocked,
            });
        }
        self.take("}")?;
        Ok(Crawlspace {
            id,
            floor,
            ground,
            grade,
            zones,
            vents,
        })
    }
    fn ventilation(
        &mut self,
        id: String,
        floors: &[Floor],
        shafts: &[ServiceShaft],
    ) -> Result<Ventilation> {
        self.take("floor")?;
        let floor = self.name()?;
        let f = floors
            .iter()
            .find(|f| f.name == floor)
            .ok_or_else(|| self.error("P067", "Unknown ventilation floor"))?;
        self.take("type")?;
        let kind = AirSystem::from_token(&self.name()?)
            .ok_or_else(|| self.error("P067", "Expected local, single or double"))?;
        let mut nodes = Vec::<AirNode>::new();
        let mut ducts = Vec::new();
        let mut transfers = Vec::new();
        let mut keys = BTreeSet::new();
        while self.peek() == "node" {
            self.take("node")?;
            let key = self.name()?;
            if !keys.insert(key.clone()) || nodes.len() >= 256 {
                return Err(self.error("P067", "Duplicate air node or limit exceeded"));
            }
            let role = AirRole::from_token(&self.name()?)
                .ok_or_else(|| self.error("P067", "Invalid air terminal"))?;
            let room = if matches!(role, AirRole::Supply | AirRole::Extract) {
                Some(self.air_room(f)?)
            } else {
                None
            };
            self.take("at")?;
            let point = self.routing_xyz()?;
            let access = role == AirRole::Unit && self.peek() == "access";
            if access {
                self.take("access")?;
            }
            nodes.push(AirNode {
                id: key,
                role,
                room,
                point,
                access,
            });
        }
        let count = |r| nodes.iter().filter(|n| n.role == r).count();
        if count(AirRole::Unit) != 1
            || count(AirRole::Extract) == 0
            || count(AirRole::Discharge) == 0
            || (kind == AirSystem::Local && count(AirRole::Extract) != 1)
            || [AirRole::Intake, AirRole::Supply]
                .iter()
                .any(|r| (count(*r) > 0) != (kind == AirSystem::Double))
        {
            return Err(self.error("P067","Provide one unit, extraction and discharge. Only double flow needs intake and supply"));
        }
        while self.peek() == "duct" {
            let line = self.tokens[self.pos].0;
            self.take("duct")?;
            let key = self.name()?;
            if !keys.insert(key.clone()) || ducts.len() >= 512 {
                return Err(self.error("P067", "Duplicate duct or limit exceeded"));
            }
            let stream = AirStream::from_token(&self.name()?)
                .ok_or_else(|| self.error("P067", "Expected supply or extract stream"))?;
            self.take("from")?;
            let from = self.name()?;
            self.take("to")?;
            let to = self.name()?;
            let node = |key: &str| {
                nodes
                    .iter()
                    .find(|n| n.id == key)
                    .ok_or_else(|| self.error("P067", "Unknown duct endpoint"))
            };
            let (a, b) = (node(&from)?, node(&to)?);
            let (start, end) = if stream == AirStream::Supply {
                (AirRole::Intake, AirRole::Supply)
            } else {
                (AirRole::Extract, AirRole::Discharge)
            };
            if a.point == b.point
                || (stream == AirStream::Supply && kind != AirSystem::Double)
                || ![start, AirRole::Unit, AirRole::Junction].contains(&a.role)
                || ![end, AirRole::Unit, AirRole::Junction].contains(&b.role)
            {
                return Err(self.error("P067", "Invalid duct direction, stream or length"));
            }
            let (width, height) = if self.peek() == "diameter" {
                (self.dim("diameter")?, None)
            } else {
                (self.dim("width")?, Some(self.dim("height")?))
            };
            self.take("flow")?;
            let flow = self.air_flow()?;
            self.take("mount")?;
            let mode = AirMount::from_token(&self.name()?)
                .ok_or_else(|| self.error("P067", "Invalid duct mount"))?;
            let host = match mode {
                AirMount::Embedded => Some(self.wall_host(floors)?),
                AirMount::Shaft => {
                    let s = self.name()?;
                    if !shafts.iter().any(|v| v.id == s) {
                        return Err(self.error("P067", "Unknown shaft"));
                    }
                    Some(s)
                }
                AirMount::Ceiling => {
                    let s = self.name()?;
                    if !f.ceilings.iter().flatten().any(|v| v.id == s) {
                        return Err(self.error("P067", "Unknown suspended ceiling"));
                    }
                    Some(s)
                }
                _ => None,
            };
            let clearance = if self.peek() == "clearance" {
                self.dim("clearance")?
            } else {
                0
            };
            if width <= 0 || height.unwrap_or(width) <= 0 || clearance < 0 {
                return Err(self.error("P067", "Check duct dimensions and clearance"));
            }
            ducts.push(AirDuct {
                line,
                id: key,
                from,
                to,
                stream,
                width,
                height,
                flow,
                mode,
                host,
                clearance,
            });
        }
        while self.peek() == "transfer" {
            self.take("transfer")?;
            let from = if self.peek() == "outside" {
                self.take("outside")?;
                None
            } else {
                Some(self.air_room(f)?)
            };
            self.take("to")?;
            let to = self.air_room(f)?;
            if from.as_ref() == Some(&to) || transfers.len() >= 256 {
                return Err(self.error("P067", "Invalid transfer or limit exceeded"));
            }
            self.take("flow")?;
            transfers.push(AirTransfer {
                from,
                to,
                flow: self.air_flow()?,
            });
        }
        self.take("}")?;
        if ducts.is_empty() {
            return Err(self.error("P067", "Expected air ducts"));
        }
        Ok(Ventilation {
            id,
            floor,
            kind,
            nodes,
            ducts,
            transfers,
        })
    }
    fn network(
        &mut self,
        line: usize,
        roof: String,
        c: &CatchmentSpec,
        shafts: &[ServiceShaft],
        floors: &[Floor],
    ) -> Result<RainNetwork> {
        let mut ids: BTreeMap<_, _> = c
            .outlets
            .iter()
            .map(|n| (format!("R{n}"), c.points[*n]))
            .collect();
        let mut nodes = vec![];
        let mut protected = BTreeSet::new();
        while self.peek() == "node" {
            self.take("node")?;
            let id = self.name()?;
            let kind = RainNodeKind::from_token(&self.name()?)
                .ok_or_else(|| self.error("P066", "Unknown node type"))?;
            self.take("at")?;
            let point = self.routing_xyz()?;
            if nodes.len() >= 256
                || ids.insert(id.clone(), point).is_some()
                || id
                    .strip_prefix('R')
                    .is_some_and(|n| !n.is_empty() && n.bytes().all(|v| v.is_ascii_digit()))
            {
                return Err(self.error("P066", "Duplicate or reserved node, or limit exceeded"));
            }
            let protects = if kind == RainNodeKind::Overflow {
                self.take("protects")?;
                let n = self.physical_index()?;
                if !c.outlets.contains(&n) || !protected.insert(n) {
                    return Err(self.error("P066", "Invalid or repeated protected inlet"));
                }
                Some(n)
            } else {
                None
            };
            nodes.push(RainNode {
                id,
                kind,
                point,
                protects,
            });
        }
        let mut pipes = vec![];
        let mut names = BTreeSet::new();
        let mut outgoing = BTreeSet::new();
        while self.peek() == "pipe" {
            self.take("pipe")?;
            let id = self.name()?;
            self.take("from")?;
            let from = self.name()?;
            self.take("to")?;
            let to = self.name()?;
            let diameter = self.dim("diameter")?;
            self.take("mount")?;
            let mode = RouteMode::from_token(&self.name()?)
                .ok_or_else(|| self.error("P066", "Unknown installation mode"))?;
            let host = match mode {
                RouteMode::Embedded => Some(self.wall_host(floors)?),
                RouteMode::Shaft => {
                    let key = self.name()?;
                    if !shafts.iter().any(|s| s.id == key) {
                        return Err(self.error("P066", "Unknown service shaft"));
                    }
                    Some(key)
                }
                _ => None,
            };
            let clearance = if self.peek() == "clearance" {
                self.dim("clearance")?
            } else {
                0
            };
            if pipes.len() >= 384
                || !names.insert(id.clone())
                || !outgoing.insert(from.clone())
                || !ids.contains_key(&from)
                || !ids.contains_key(&to)
                || ids[&from] == ids[&to]
                || !(10..=3000).contains(&diameter)
                || clearance < 0
                || !nodes.iter().any(|n| {
                    n.id == to && !matches!(n.kind, RainNodeKind::Gully | RainNodeKind::Overflow)
                })
                || nodes
                    .iter()
                    .any(|n| n.id == from && n.kind == RainNodeKind::Outfall)
            {
                return Err(self.error(
                    "P066",
                    "Check pipe identity, direction, endpoints and diameter",
                ));
            }
            pipes.push(ServiceRoute {
                id,
                from,
                to,
                diameter,
                mode,
                host,
                clearance,
            })
        }
        let mut boxes = vec![];
        let mut detailed = BTreeSet::new();
        while self.peek() == "box" {
            self.take("box")?;
            let node = self.name()?;
            if boxes.len() >= 64
                || !detailed.insert(node.clone())
                || !nodes.iter().any(|n| {
                    n.id == node
                        && matches!(
                            n.kind,
                            RainNodeKind::Chamber | RainNodeKind::Trap | RainNodeKind::Gully
                        )
                })
            {
                return Err(self.error("P066", "Invalid chamber node"));
            }
            let size = self.dim("size")?;
            let wall = self.dim("wall")?;
            let rim = self.dim("rim")?;
            let bottom = self.dim("bottom")?;
            let mut inverts = BTreeMap::new();
            while self.peek() == "invert" {
                self.take("invert")?;
                let key = self.name()?;
                if !pipes.iter().any(|p| p.from == key && p.to == node)
                    || inverts.insert(key, self.length()?).is_some()
                {
                    return Err(self.error("P066", "Invalid invert"));
                }
            }
            let basin = if self.peek() == "basin" {
                self.take("basin")?;
                let id = self.name()?;
                self.take("area")?;
                let area_m2 = self.number()?;
                self.take("m2")?;
                self.take("coefficient")?;
                let coefficient = self.number()?;
                Some(SurfaceBasin {
                    id,
                    area_m2,
                    coefficient,
                })
            } else {
                None
            };
            boxes.push(RainBox {
                node,
                size,
                wall,
                rim,
                bottom,
                inverts,
                basin,
            })
        }
        let blocked = if self.peek() == "blocked" {
            self.take("blocked")?;
            self.physical_list(384, Self::name)?
        } else {
            vec![]
        };
        if blocked.iter().any(|k| !ids.contains_key(k)) {
            return Err(self.error("P066", "Unknown blocked node"));
        }
        let rain = if self.peek() == "rain" {
            self.take("rain")?;
            let n = self.number()?;
            self.take("mm")?;
            self.take("/")?;
            self.take("h")?;
            Some(n)
        } else {
            None
        };
        Ok(RainNetwork {
            line,
            end_line: self.physical_end()?,
            roof,
            nodes,
            pipes,
            boxes,
            blocked,
            rain,
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::compile_model;
    const STUDY: &str = include_str!("../examples/route-installation.arq");
    #[test]
    fn native_routing_without_comments() {
        let text = STUDY
            .lines()
            .filter(|l| !l.trim_start().starts_with("//"))
            .collect::<Vec<_>>()
            .join("\n");
        let routes = compile_model(&text).unwrap().routing_mm.unwrap();
        assert_eq!(routes.networks[0].pipes.len(), 14);
        assert!(routes.shafts[0].access);
        assert_eq!(routes.networks[0].boxes.len(), 3);
        assert_eq!(
            routes.networks[0].pipes[1].host.as_deref(),
            Some("Ground/Front")
        );
        let gutter = compile_model(include_str!("../examples/native-drainage.arq"))
            .unwrap()
            .routing_mm
            .unwrap();
        assert_eq!(gutter.drains[0].diameter, 90);
    }
    #[test]
    fn references_and_route_identity() {
        for (old, new) in [
            ("shaft Core", "shaft Unknown"),
            ("Ground/Front", "Ground/Unknown"),
            ("pipe Drop", "pipe Lead"),
            ("from Head", "from R6"),
            ("to Head", "to Unknown"),
            ("clearance 20 mm", "clearance -1 mm"),
            ("protects 6", "protects 5"),
        ] {
            let text = STUDY.replace(old, new);
            assert!(compile_model(&text).is_err(), "{new}");
        }
    }
}
