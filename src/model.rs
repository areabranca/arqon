//! Public wire model shared by the native compiler and WebAssembly.
//! Distances are in metres. Unknown measurements serialize as explicit nulls.
use serde::Serialize;

macro_rules! record {
 ($name:ident { $($(#[$attr:meta])* $field:ident : $ty:ty),* $(,)? }) => {
 #[derive(Debug,Serialize)]
 #[cfg_attr(not(target_arch="wasm32"), derive(schemars::JsonSchema))]
 #[serde(rename_all="camelCase", deny_unknown_fields)]
 pub struct $name {$( $(#[$attr])* pub $field:$ty),*}
 };
}
macro_rules! choices {
 ($name:ident {$($variant:ident => $text:literal),+})=>{
 #[derive(Debug,Clone,Copy,PartialEq,Eq,Serialize)]
 #[cfg_attr(not(target_arch="wasm32"), derive(schemars::JsonSchema))]
 pub enum $name {$(#[serde(rename=$text)] $variant),+}
 impl $name{
 pub(crate) fn from_token(s:&str)->Option<Self>{
 match s{$($text=>Some(Self::$variant),)+_=>None}
 }
 }
 };
}
choices!(SpaceKind{Room=>"room",Terrace=>"terrace",Pool=>"pool"});
choices!(OpeningFamily{Single=>"single",Double=>"double"});
choices!(OpeningKind{Window=>"window",Door=>"door"});
choices!(Texture{Plain=>"plain",Wood=>"wood",Stone=>"stone",Tile=>"tile"});
choices!(Usage{Wall=>"wall",Finish=>"finish",Ceiling=>"ceiling"});

#[derive(Debug, Serialize)]
#[cfg_attr(not(target_arch = "wasm32"), derive(schemars::JsonSchema))]
#[serde(rename_all = "lowercase")]
pub enum Unit {
    M,
    M2,
    M3,
}

record!(Room {
    name: String,
    kind: SpaceKind,
    x: f64,
    y: f64,
    width: f64,
    depth: f64,
    area: f64,
    finish: Option<String>,
    ceiling: Option<String>,
    boundary: Vec<[f64; 2]>,
    perimeter: f64,
    centroid: [f64; 2]
});
record!(Stair {
    id: String,
    room: String,
    x: f64,
    y: f64,
    width: f64,
    depth: f64,
    rise: f64,
    steps: u32
});
choices!(Swing{Left=>"left",Right=>"right"});
record!(Opening {
    #[serde(skip_serializing_if="Option::is_none")] ifc_id: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] family: Option<OpeningFamily>,
    #[serde(skip_serializing_if="Option::is_none")] swing: Option<Swing>,
    #[serde(skip_serializing_if="Option::is_none")] frame: Option<f64>,
    id: String,
    kind: OpeningKind,
    offset: f64,
    width: f64,
    height: f64,
    sill: f64
});
record!(Joint {
    wall: String,
    offset: f64
});
record!(Solid {
    start: f64,
    end: f64,
    bottom: f64,
    top: f64
});
record!(Wall {
    #[serde(skip_serializing_if="Option::is_none")] base_offset: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] ifc_id: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] mitre: Option<[f64;2]>,
    id: String,
    assembly: Option<String>,
    net_area: f64,
    sides: Vec<String>,
    from: [f64; 2],
    to: [f64; 2],
    height: f64,
    joints: Vec<Joint>,
    along_x: bool,
    axis: f64,
    start: f64,
    end: f64,
    solid_start: f64,
    solid_end: f64,
    thickness: f64,
    solids: Vec<Solid>,
    openings: Vec<Opening>
});
choices!(MemberKind{Beam=>"beam",Column=>"column",Deck=>"deck",Duct=>"duct",Pipe=>"pipe",Box=>"box",Point=>"point"});
choices!(PointType{
    Socket=>"socket",Switch=>"switch",Light=>"light",Sensor=>"sensor",Actuator=>"actuator",
    Toilet=>"toilet",Basin=>"basin",Bidet=>"bidet",Shower=>"shower",Bath=>"bath",
    KitchenSink=>"kitchen_sink",LaundrySink=>"laundry_sink",WashingMachine=>"washing_machine",
    Dishwasher=>"dishwasher",Tap=>"tap",Irrigation=>"irrigation",FloorDrain=>"floor_drain",
    DataSocket=>"data_socket",FibreSocket=>"fibre_socket",AccessPoint=>"access_point",Camera=>"camera",
    Speaker=>"speaker",MotionDetector=>"motion_detector",OpeningContact=>"opening_contact",
    Keypad=>"keypad",Siren=>"siren",SmokeDetector=>"smoke_detector",HeatDetector=>"heat_detector",
    CallPoint=>"call_point",FloodDetector=>"flood_detector",ShutoffValve=>"shutoff_valve",
    SolarPanel=>"solar_panel",SolarCollector=>"solar_collector",Inverter=>"inverter",
    WaterHeater=>"water_heater",HotWaterTank=>"hot_water_tank",HeatPump=>"heat_pump",
    Boiler=>"boiler",BiomassBoiler=>"biomass_boiler",Stove=>"stove",Radiator=>"radiator",
    AcIndoor=>"ac_indoor",AcOutdoor=>"ac_outdoor",FanCoil=>"fan_coil",Manifold=>"manifold",
    Thermostat=>"thermostat",Oven=>"oven",Hob=>"hob",Refrigerator=>"refrigerator",Hood=>"hood",
    Dryer=>"dryer",EvCharger=>"ev_charger",Urinal=>"urinal",ShutterMotor=>"shutter_motor"
});
choices!(BoxType{Chamber=>"chamber",Junction=>"junction",Panel=>"panel",Meter=>"meter",Equipment=>"equipment"});
choices!(Downhill{East=>"east",West=>"west",North=>"north",South=>"south"});
choices!(ServiceSystem{
    ColdWater=>"cold_water",HotWater=>"hot_water",HotWaterReturn=>"hot_water_return",
    BlackWater=>"black_water",GreyWater=>"grey_water",RainWater=>"rain_water",
    Gas=>"gas",Electric=>"electric",Knx=>"knx",Refrigerant=>"refrigerant",Condensate=>"condensate",
    SupplyAir=>"supply_air",ReturnAir=>"return_air",ExhaustAir=>"exhaust_air",
    Ethernet=>"ethernet",Fibre=>"fibre",Audio=>"audio",IntrusionAlarm=>"intrusion_alarm",
    FireAlarm=>"fire_alarm",FloodAlarm=>"flood_alarm",SolarElectric=>"solar_electric",
    SolarHeating=>"solar_heating",HeatingFlow=>"heating_flow",HeatingReturn=>"heating_return",
    Flue=>"flue"
});
record!(Member {
    #[serde(skip_serializing_if="Option::is_none")] systems: Option<Vec<ServiceSystem>>,
    #[serde(skip_serializing_if="Option::is_none")] box_type: Option<BoxType>,
    #[serde(skip_serializing_if="Option::is_none")] point_type: Option<PointType>,
    #[serde(skip_serializing_if="Option::is_none")] circuit: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] fed_from: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] controls: Option<Vec<String>>,
    #[serde(skip_serializing_if="Option::is_none")] material_id: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] diameter: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] insulation: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] vertical: Option<bool>,
    #[serde(skip_serializing_if="Option::is_none")] fall: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] downhill: Option<Downhill>,
    #[serde(skip_serializing_if="Option::is_none")] starts_at: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] ends_at: Option<String>,
    kind: MemberKind,
    id: String,
    along_x: bool,
    x: f64,
    y: f64,
    width: f64,
    depth: f64,
    height: f64,
    elevation: f64
});
record!(Construction {
    boundary: Vec<[f64;2]>,
    voids: Vec<Vec<[f64;2]>>,
    net_area: f64
});
record!(Slab {
    thickness: f64,
    geometry: Construction
});
record!(Ceiling {
    #[serde(skip_serializing_if="Option::is_none")] material_id: Option<String>,
    id: String,
    room: String,
    boundary: Vec<[f64;2]>,
    area: f64,
    height: f64,
    thickness: f64
});
record!(Underfloor {
    #[serde(skip_serializing_if="Option::is_none")] material_id: Option<String>,
    id: String,
    room: String,
    manifold: String,
    pipe_diameter: f64,
    spacing: f64,
    elevation: f64,
    area: f64,
    length: f64,
    path: Vec<[f64;2]>
});
choices!(ShutterType{Roller=>"roller",Venetian=>"venetian",Screen=>"screen",Blind=>"blind"});
choices!(Mount{Wall=>"wall",Inside=>"inside",Outside=>"outside"});
record!(Shutter {
    #[serde(skip_serializing_if="Option::is_none")] material_id: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] motor: Option<String>,
    id: String,
    host: String,
    wall: String,
    shutter_type: ShutterType,
    mount: Mount,
    width: f64,
    height: f64,
    box_height: f64,
    box_depth: f64,
    box_offset: f64,
    indoor: f64,
    closed: f64
});
record!(Sill {
    #[serde(skip_serializing_if="Option::is_none")] material_id: Option<String>,
    id: String,
    host: String,
    wall: String,
    kind: OpeningKind,
    offset: f64,
    width: f64,
    depth: f64,
    across: f64,
    thickness: f64,
    top: f64,
    embedded: bool
});
record!(Slats {
    #[serde(skip_serializing_if="Option::is_none")] material_id: Option<String>,
    id: String,
    x: f64,
    y: f64,
    width: f64,
    depth: f64,
    along_x: bool,
    slat: f64,
    gap: f64,
    across: f64,
    run: f64,
    height: f64,
    base: f64,
    count: u32,
    length: f64
});
record!(Tiling {
    id: String,
    room: String,
    edges: Vec<u32>,
    #[serde(skip_serializing_if="Option::is_none")] offset: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] width: Option<f64>,
    base: f64,
    height: f64,
    material: String
});
record!(ProfileCut {boundary: Vec<[f64;2]>,depth:f64});
record!(Form {
    #[serde(skip_serializing_if="Option::is_none")] pitch: Option<Pitch>,
    #[serde(skip_serializing_if="Option::is_none")] detailing: Option<Detailing>,
    id:String,
    #[serde(skip_serializing_if="Option::is_none")] ifc_id: Option<String>,
    role:String,plane:String,at:f64,depth:f64,shift:[f64;2],
    boundary:Vec<[f64;2]>,cuts:Vec<ProfileCut>,volume:f64
});
record!(Floor {
    #[serde(skip_serializing_if="Option::is_none")] forms: Option<Vec<Form>>,
    #[serde(skip_serializing_if="Option::is_none")] slats: Option<Vec<Slats>>,
    #[serde(skip_serializing_if="Option::is_none")] sills: Option<Vec<Sill>>,
    #[serde(skip_serializing_if="Option::is_none")] shutters: Option<Vec<Shutter>>,
    #[serde(skip_serializing_if="Option::is_none")] tiling: Option<Vec<Tiling>>,
    #[serde(skip_serializing_if="Option::is_none")] ceilings: Option<Vec<Ceiling>>,
    #[serde(skip_serializing_if="Option::is_none")] underfloor: Option<Vec<Underfloor>>,
    #[serde(skip_serializing_if="Option::is_none")] extra_slabs: Option<Vec<Slab>>,
    #[serde(skip_serializing_if="Option::is_none")] envelope: Option<Vec<[f64;2]>>,
    #[serde(skip_serializing_if="Option::is_none")] construction: Option<Construction>,
    #[serde(skip_serializing_if="Option::is_none")] members: Option<Vec<Member>>,
    #[serde(skip_serializing_if="Option::is_none")] roof_thickness: Option<f64>,
    name: String,
    elevation: f64,
    stair: Option<Stair>,
    slab: f64,
    height: f64,
    rooms: Vec<Room>,
    walls: Vec<Wall>
});
record!(Material {
    #[serde(skip_serializing_if="Option::is_none")] tile_size: Option<[f64;2]>,
    #[serde(skip_serializing_if="Option::is_none")] waste: Option<f64>,
    id: String,
    color: String,
    texture: Texture,
    roughness: f64,
    metalness: f64,
    density: Option<f64>,
    price: Option<f64>,
    unit: Unit
});
record!(Layer {
    material: String,
    thickness: f64
});
record!(Assembly {
    id: String,
    layers: Vec<Layer>
});
record!(Takeoff {
    floor: String,
    source: String,
    kind: Usage,
    material: String,
    area: f64,
    volume: Option<f64>,
    mass: Option<f64>,
    cost: Option<f64>
});
choices!(RouteLevel{Ceiling=>"ceiling",Floor=>"floor"});
record!(Installation {
    #[serde(skip_serializing_if="Option::is_none")] circuits: Option<Vec<String>>,
    #[serde(skip_serializing_if="Option::is_none")] route: Option<RouteLevel>,
    #[serde(skip_serializing_if="Option::is_none")] tube: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] tube_diameter: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] cable: Option<String>,
    #[serde(skip_serializing_if="Option::is_none")] section: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] breaker: Option<f64>,
    #[serde(skip_serializing_if="Option::is_none")] rcd: Option<f64>,
    id: String,
    networks: Vec<ServiceSystem>,
    wires: u32
});
// Source-faithful parameters, in integer mm, separate from metre-based meshes.
choices!(SiteKind{Masonry=>"masonry",Concrete=>"concrete",Stone=>"stone",Metal=>"metal",Wood=>"wood",Mesh=>"mesh"});
choices!(GateKind{Pedestrian=>"pedestrian",Swing=>"swing",Sliding=>"sliding"});
record!(SiteGate { #[serde(rename="type")] kind:GateKind, at:i64, width:i64 });
record!(SiteWallSpec {
 id:String, floor:String, kind:SiteKind,
 #[serde(skip_serializing_if="Option::is_none")] edge:Option<usize>,
 #[serde(skip_serializing_if="Option::is_none")] inset:Option<i64>,
 #[serde(skip_serializing_if="Option::is_none")] line:Option<[[i64;2];2]>,
 trim:i64, levels:Vec<i64>, height:i64,width:i64,post:i64,spacing:i64,footing:[i64;2],cap:i64,
 #[serde(skip_serializing_if="Option::is_none")] retained:Option<i64>,
 #[serde(skip_serializing_if="Vec::is_empty",default)] gates:Vec<SiteGate>
});
record!(RoofOpeningSpec {id:String,roof:String,x:i64,y:i64,width:i64,length:i64,curb:i64,insulation:i64,flashing:i64,
 #[serde(skip_serializing_if="Option::is_none")] open:Option<bool>});
record!(CatchmentSpec {id:String,floor:String,mm:i64,points:Vec<[i64;3]>,faces:Vec<[usize;3]>,outlets:Vec<usize>});
record!(NativeSkylight {line:usize,end_line:usize,spec:RoofOpeningSpec});
record!(NativeSiteWall {line:usize,end_line:usize,spec:SiteWallSpec});
record!(NativeCatchment {line:usize,end_line:usize,spec:CatchmentSpec});
record!(PhysicalMm {site_boundary:Vec<[i64;2]>,skylights:Vec<NativeSkylight>,site_walls:Vec<NativeSiteWall>,catchments:Vec<NativeCatchment>});
choices!(RouteMode {Unspecified=>"unspecified",Embedded=>"embedded",Shaft=>"shaft",External=>"external",Buried=>"buried"});
choices!(RainNodeKind {Bend=>"bend",Chamber=>"chamber",Gully=>"gully",Trap=>"trap",Overflow=>"overflow",Outfall=>"outfall"});
record!(ServiceShaft {id:String,at:[i64;3],size:[i64;3],access:bool});
record!(ServiceRoute {id:String,from:String,to:String,diameter:i64,mode:RouteMode,host:Option<String>,clearance:i64});
record!(RainNode {id:String,kind:RainNodeKind,point:[i64;3],protects:Option<usize>});
record!(SurfaceBasin {id:String,area_m2:f64,coefficient:f64});
record!(RainBox {node:String,size:i64,wall:i64,rim:i64,bottom:i64,inverts:std::collections::BTreeMap<String,i64>,basin:Option<SurfaceBasin>});
record!(RainNetwork {line:usize,end_line:usize,roof:String,nodes:Vec<RainNode>,pipes:Vec<ServiceRoute>,boxes:Vec<RainBox>,blocked:Vec<String>,rain:Option<f64>});
record!(RoofSheet {line:usize,end_line:usize,id:String,host:String,material:String,mm:i64,path:Vec<[i64;2]>,strips:Vec<[i64;2]>,range:Option<[i64;2]>,lap:i64});
record!(RoofDrain {line:usize,end_line:usize,roof:String,slope:f64,gutter_slope:f64,low:i64,outlet:Option<i64>,width:i64,diameter:i64,discharge:i64});
choices!(AirSystem{Local=>"local",Single=>"single",Double=>"double"});
choices!(AirMount{Ceiling=>"ceiling",Embedded=>"embedded",Shaft=>"shaft",External=>"external",Exposed=>"exposed"});
choices!(AirStream{Supply=>"supply",Extract=>"extract"});
choices!(AirRole{Intake=>"intake",Supply=>"supply",Extract=>"extract",Discharge=>"discharge",Junction=>"junction",Unit=>"unit"});
record!(AirNode {id:String,role:AirRole,point:[i64;3],room:Option<String>,access:bool});
record!(AirDuct {line:usize,id:String,from:String,to:String,stream:AirStream,width:i64,height:Option<i64>,flow:f64,mode:AirMount,host:Option<String>,clearance:i64});
record!(AirTransfer {from:Option<String>,to:String,flow:f64});
record!(Ventilation {id:String,floor:String,kind:AirSystem,nodes:Vec<AirNode>,ducts:Vec<AirDuct>,transfers:Vec<AirTransfer>});
choices!(VentSide{West=>"west",East=>"east",North=>"north",South=>"south"});
choices!(VentMount{Direct=>"direct",Embedded=>"embedded",External=>"external",Passage=>"passage"});
record!(CrawlZone{id:String,at:[i64;2],size:[i64;2]});
record!(CrawlVent{#[serde(skip_serializing_if="Option::is_none")] local_grade:Option<i64>,id:String,line:usize,from:String,side:VentSide,offset:i64,diameter:i64,mode:VentMount,to:Option<String>,host:Option<String>,top:Option<i64>,blocked:bool});
record!(Crawlspace{id:String,floor:String,ground:i64,grade:i64,zones:Vec<CrawlZone>,vents:Vec<CrawlVent>});
choices!(FoundationKind{Pad=>"pad",Strip=>"strip",Beam=>"beam",Raft=>"raft",Retaining=>"retaining"});
choices!(OpeningAxis{X=>"x",Y=>"y",Z=>"z"});
record!(FoundationMember{id:String,kind:FoundationKind,at:[i64;3],size:[i64;3],axis:OpeningAxis,waterproof:bool});
record!(ServiceOpening{id:String,line:usize,host:String,at:[i64;2],diameter:i64,sleeve:i64,sealed:bool});
record!(BaseLiner{id:String,line:usize,host:String,face:String,material:String,thickness:i64,join:Option<String>,lap:i64});
record!(PerimeterDrain{id:String,line:usize,diameter:i64,gravel:i64,fabric:bool,path:Vec<[i64;3]>,network:String,chamber:String});
record!(Foundation{#[serde(skip_serializing_if="Option::is_none")] liners:Option<Vec<BaseLiner>>,#[serde(skip_serializing_if="Option::is_none")] perimeter:Option<Vec<PerimeterDrain>>,id:String,floor:String,members:Vec<FoundationMember>,openings:Vec<ServiceOpening>});
record!(BuriedRun{id:String,kind:String,diameter:i64,path:Vec<[i64;3]>});
record!(TerrainTin{points:Vec<[i64;2]>,faces:Vec<[usize;3]>,contours:Vec<Vec<usize>>,breaklines:Vec<Vec<usize>>});
choices!(WallFace{Inside=>"inside",Outside=>"outside"});
record!(WallFooting{width:i64,depth:i64,inset:i64,embed:i64});
record!(WallMembrane{face:WallFace,thickness:i64});
record!(WallDrain{face:WallFace,diameter:i64,gravel:i64,fall:f64,fabric:bool});
record!(PadWall{side:String,thickness:i64,
    #[serde(skip_serializing_if="Option::is_none")] footing:Option<WallFooting>,
    #[serde(skip_serializing_if="Option::is_none")] membrane:Option<WallMembrane>,
    #[serde(skip_serializing_if="Option::is_none")] drain:Option<WallDrain>,
    #[serde(skip_serializing_if="Option::is_none")] heights:Option<[i64;2]>});
record!(PadSlope{edge:usize,cut:f64,fill:f64});
record!(BuildingPad{
    #[serde(skip_serializing_if="Option::is_none")] vertex_levels:Option<Vec<i64>>,
    #[serde(skip_serializing_if="Option::is_none")] boundary:Option<Vec<[i64;2]>>,
    #[serde(skip_serializing_if="Option::is_none")] slope:Option<[f64;2]>,
    #[serde(skip_serializing_if="Option::is_none")] edge_slopes:Option<Vec<PadSlope>>,
    id:String,line:usize,end_line:usize,at:[i64;2],size:[i64;2],level:i64,cut:f64,fill:f64,walls:Vec<PadWall>});
record!(TerrainGrid{#[serde(skip_serializing_if="Option::is_none")] excavation:Option<[i64;3]>,#[serde(skip_serializing_if="Option::is_none")] pads:Option<Vec<BuildingPad>>,#[serde(skip_serializing_if="Option::is_none")] tin:Option<TerrainTin>,id:String,floor:String,datum:i64,cover:i64,separation:i64,xs:Vec<i64>,ys:Vec<i64>,existing:Vec<i64>,proposed:Vec<i64>,buried:Vec<BuriedRun>});
record!(RoutingMm {#[serde(skip_serializing_if="Option::is_none")] terrain:Option<TerrainGrid>,#[serde(skip_serializing_if="Option::is_none")] foundations:Option<Vec<Foundation>>,#[serde(skip_serializing_if="Option::is_none")] crawlspaces:Option<Vec<Crawlspace>>,#[serde(skip_serializing_if="Option::is_none")] ventilation:Option<Vec<Ventilation>>,shafts:Vec<ServiceShaft>,networks:Vec<RainNetwork>,sheets:Vec<RoofSheet>,drains:Vec<RoofDrain>});
record!(Model {
    #[serde(skip_serializing_if="Option::is_none")] routing_mm:Option<RoutingMm>,
    #[serde(skip_serializing_if="Option::is_none")] physical_mm:Option<PhysicalMm>,
    #[serde(skip_serializing_if="Option::is_none")] installations: Option<Vec<Installation>>,
    version: Version,
    building: String,
    materials: Vec<Material>,
    assemblies: Vec<Assembly>,
    quantities: Vec<Takeoff>,
    floors: Vec<Floor>
});
record!(Diagnostic {
    line: usize,
    code: String,
    message: String
});

// Encode fixed discriminants once, for both Serde and JSON Schema.
macro_rules! literal {
    ($name:ident,$value:expr) => {
        #[derive(Debug)]
        pub struct $name;
        impl Serialize for $name {
            fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
                $value.serialize(s)
            }
        }
        #[cfg(not(target_arch = "wasm32"))]
        impl schemars::JsonSchema for $name {
            fn is_referenceable() -> bool {
                false
            }
            fn schema_name() -> String {
                stringify!($name).into()
            }
            fn json_schema(_: &mut schemars::gen::SchemaGenerator) -> schemars::schema::Schema {
                schemars::schema::SchemaObject {
                    enum_values: Some(vec![serde_json::json!($value)]),
                    ..Default::default()
                }
                .into()
            }
        }
    };
}
literal!(Version, 4u8);
literal!(Success, true);
literal!(Failure, false);

#[derive(Debug, Serialize)]
#[cfg_attr(not(target_arch = "wasm32"), derive(schemars::JsonSchema))]
#[serde(untagged, deny_unknown_fields)]
pub enum Compilation {
    Valid {
        success: Success,
        diagnostics: [Diagnostic; 0],
        model: Model,
    },
    Invalid {
        success: Failure,
        diagnostics: Vec<Diagnostic>,
    },
}

record!(WallBand {
    #[serde(skip_serializing_if="Option::is_none")] crown: Option<Vec<Vec<[[f64;3];3]>>>,
    material:String, thickness:f64, volume:f64,
    stations:Vec<[f64;5]>
});
record!(Aperture {
    #[serde(skip_serializing_if="Option::is_none")] hosted: Option<Hosted>,
    id:String, start:usize, end:usize, sill:f64, head:f64});
record!(Detailing {
    #[serde(skip_serializing_if="Option::is_none")] chainage:Option<Vec<f64>>,
    #[serde(skip_serializing_if="Option::is_none")] joins: Option<Vec<Join>>,
    assembly:String, trim:Option<String>, layers:Vec<WallBand>, openings:Vec<Aperture>
});
record!(Join {side:String, host:String, setback:f64});
record!(Hosted {
 #[serde(skip_serializing_if="Option::is_none")] swing:Option<Swing>,
 kind:String,width:f64,frame:f64,depth:f64,inner_start:usize,inner_end:usize,lintel:f64,bearing:f64,left:usize,right:usize});
record!(Pitch {kind:String,rise:f64,
 #[serde(skip_serializing_if="Option::is_none")] edge:Option<RoofEdge>});
record!(RoofEdge {overhang:f64,gutter:f64,downpipe:f64});
