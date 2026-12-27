# RFC 0004 · Rust model and generated contracts

Accepted for 0.4.3-alpha.1. The wire version remains 4.

## Boundaries

The parser uses integer millimetres and internal geometry types. Its public output is defined in src/model.rs. Native callers can use arqon::compile_model for a typed Model or Diagnostic. The existing CLI, Rust compile function and WASM adapter serialize the same values through Serde. Consumers should compare parsed objects. JSON field order and spelling of floating-point numbers can differ across versions.

## Generation

1. The native schema example generates JSON Schema draft-07 with Schemars. The model contract describes a building. The result contract describes the success and failure envelopes. Every serialized field is required, including nullable fields. Extra keys are rejected.
2. The codegen/generate.ts tool converts the result schema into sdk/model.ts. Standard TypeScript compilation emits public declarations. Run npm run generate to rebuild, or npm run check:generated to verify checked-in outputs without rewriting them.
3. The TypeScript build runs tools/assets.ts to compile both contracts into standalone Ajv validators. The optional @areabranca/arqon/validate entry point works without fetching WASM or installing Ajv at runtime. Raw schemas are available as @areabranca/arqon/model.schema.json and @areabranca/arqon/result.schema.json.

## Scope

Validation is structural. A typed JSON document may still describe overlapping spaces, broken references or incorrect costs. Recompile authoritative source for semantic checks. The validator does not check architectural regulations. Introducing a new required field or changing a literal is a contract change. Review the generated diff, API type tests, packaged consumer tests and representative project outputs before release.
