use arqon::{compile, compile_model};
#[test]
fn typed_ir_and_json_agree() {
    let src = include_str!("../examples/materials.arq");
    let model = compile_model(src).unwrap();
    assert_eq!(model.floors.len(), 3);
    assert_eq!(model.quantities.len(), 171);
    let wire: serde_json::Value = serde_json::from_str(&compile(src).unwrap()).unwrap();
    let typed: serde_json::Value =
        serde_json::from_str(&serde_json::to_string(&model).unwrap()).unwrap();
    assert_eq!(wire["model"], typed);
}
#[test]
fn invalid_source_returns_a_typed_diagnostic() {
    let err = compile_model("building Test { }").unwrap_err();
    assert_eq!(err.code, "F005");
    let wire: serde_json::Value =
        serde_json::from_str(&compile("building Test { }").unwrap_err()).unwrap();
    assert_eq!(wire["diagnostics"][0], serde_json::to_value(err).unwrap());
    assert!(wire.get("model").is_none());
}

#[test]
fn components_expand_to_existing_ir_with_source_diagnostics() {
    let source = include_str!("../examples/components.arq");
    let model = compile_model(source).unwrap();
    let floor = &model.floors[0];
    assert_eq!(floor.rooms[0].area, 14.);
    assert_eq!(floor.rooms[1].area, 17.5);
    let invalid = source.replace("width 5 m", "width 0 m");
    let err = compile_model(&invalid).unwrap_err();
    assert_eq!(err.code, "C002");
    assert!(invalid
        .lines()
        .nth(err.line - 1)
        .unwrap()
        .contains("instance East"));
}
