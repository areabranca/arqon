//! Emit draft-07 contracts for the serialized form of the compiler output.
use arqon::model::{Compilation, Model};
use schemars::JsonSchema;
use serde_json::{json, Value};

fn normalize(v: &mut Value) {
    match v {
        Value::Array(values) => values.iter_mut().for_each(normalize),
        Value::Object(map) => {
            // Most Options serialize as explicit null. Detail fields are omitted.
            // Schemars defaults to accepting absent keys on input.
            if let Some(fields) = map.get("properties").and_then(Value::as_object) {
                let keys = fields
                    .keys()
                    .filter(|k| {
                        if fields.contains_key("edges") && fields.contains_key("room") && matches!(k.as_str(), "offset" | "width") { return false; }
                        if fields.contains_key("fabric") && fields.contains_key("gravel") && k.as_str()=="fall" {return true;}
                        if fields.contains_key("heights") && fields.contains_key("side") && matches!(k.as_str(),"heights"|"footing"|"membrane"|"drain") { return false; }
                        if fields.contains_key("cut") && k.as_str()=="edge" { return true; }
                        if fields.contains_key("cut") && matches!(k.as_str(),"boundary"|"slope"|"edgeSlopes"|"vertexLevels"){return false;}
                        if fields.contains_key("openings") && matches!(k.as_str(),"liners"|"perimeter") {return false;}
                        if k.as_str()=="members" && fields.contains_key("openings"){return true;}
                        if k.as_str()=="diameter" && (fields.contains_key("gravel") || fields.contains_key("path") || fields.contains_key("sleeve") || fields.contains_key("blocked") || fields.contains_key("gutterSlope") || fields.contains_key("clearance")) {return true;}
                        if matches!(k.as_str(),"physicalMm"|"routingMm"|"ventilation"|"crawlspaces"|"terrain"|"tin"|"pads"|"excavation"|"foundations"|"localGrade") { return false; }
                        if fields.contains_key("curb") && fields.contains_key("flashing") {
                            return k.as_str() != "open";
                        }
                        if fields.contains_key("levels") && fields.contains_key("gates") {
                            return !matches!(k.as_str(), "edge" | "line" | "inset" | "retained" | "gates");
                        }
                        if k.as_str()=="frame" && fields.contains_key("innerStart"){return true;}
                        !matches!(
                            k.as_str(),
                            "swing"
                                | "frame"
                                | "family"
                                | "ifcId"
                                | "baseOffset"
                                | "roofThickness"
                                | "members"
                                | "ceilings"
                                | "installations"
                                | "circuits"
                                | "route"
                                | "tube"
                                | "tubeDiameter"
                                | "cable"
                                | "section"
                                | "breaker"
                                | "rcd"
                                | "tileSize"
                                | "waste"
                                | "tiling"
                                | "shutters"
                                | "sills"
                                | "slats"
                                | "forms"
                                | "detailing"
                                | "edge" | "chainage" | "crown"
                                | "pitch" | "joins" | "hosted"
                                | "motor"
                                | "underfloor"
                                | "systems"
                                | "boxType"
                                | "pointType"
                                | "circuit"
                                | "fedFrom"
                                | "controls"
                                | "materialId"
                                | "diameter"
                                | "insulation"
                                | "vertical"
                                | "fall"
                                | "downhill"
                                | "startsAt"
                                | "endsAt"
                                | "construction"
                                | "envelope"
                                | "extraSlabs"
                                | "mitre"
                        )
                    })
                    .cloned()
                    .collect::<Vec<_>>();
                map.insert("required".into(), json!(keys));
            }
            // JSON Schema validators do not need Rust-specific number formats.
            if matches!(
                map.get("format").and_then(Value::as_str),
                Some("double" | "int64" | "uint" | "uint32" | "uint64")
            ) {
                map.remove("format");
            }
            map.values_mut().for_each(normalize);
        }
        _ => {}
    }
}

fn contract<T: JsonSchema>(title: &str) -> Value {
    let mut value = serde_json::to_value(schemars::schema_for!(T)).unwrap();
    normalize(&mut value);
    value["title"] = json!(title);
    value
}

fn main() {
    println!(
        "{}",
        json!({"model":contract::<Model>("Model"),"result":contract::<Compilation>("Result")})
    );
}
