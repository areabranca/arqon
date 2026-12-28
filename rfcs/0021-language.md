# Arqon language edition 1 · candidate specification

Arqon is a language oriented toward AI. The grammar is small and ordered, names are stable, units are explicit and every error has a line and a code. An assistant can generate a building and correct it from the diagnostics. The same source is the bridge to CAD and BIM tools. See [what Arqon is for](../docs/overview.md).

The [grammar](edition-1.ebnf) describes the ordered building language in 0.9.9-alpha.1. The native and WebAssembly compilers share one parser. The [migration guide](0022-migration.md) covers the checker and release criteria.

```arq
// @arqon 1
building Workshop {
  let bay = 4 m
  floor Ground {
    height 2.8 m
    room Office { at (0 m, 0 m) size (bay, 3 m) }
    room Studio { at east Office size (2 * bay, Office.depth) }
  }
}
```

## Source and tokens

Use UTF-8, LF or CRLF and at most 262,144 bytes including comments. Whitespace separates tokens. Each character in `{}[](),=+-*/` forms a token, even without surrounding spaces. A double slash starts a comment through the end of the line. A standalone comment beginning with the word `@arqon` reserves the entire line for an edition declaration. It may appear once. Only `// @arqon 1` is supported. Unmarked files use the same semantics in this release.

Names are case-sensitive. Property references form a single token, e.g. `Office.width`. Decimal literals must be finite and at most 1,000,000,000. Use at least one digit, an optional decimal point and an optional unsigned decimal exponent such as `1e3`. Signs are separate operators. Separate a number from its unit with whitespace. Use a scalar for ratios and an explicit unit even for zero length.

## Meaning and constraints

- Bind variables once before use. Unit names, NaN and inf are reserved for bindings. Unary minus binds strongest, followed by multiplication and division, then addition and subtraction. Binary operators associate left. Expression recursion is limited to 40. Addition and subtraction require matching dimensions. Divide like lengths to get a scalar. Multiplying two lengths and dividing by zero are invalid. Lengths must resolve to whole millimetres within ±100 km.
- Define materials before assemblies and components before instances. Material properties are unique. Assemblies have 1–32 layers. See [materials](0003-materials.md) for rate units. Component opening expressions can refer to `self.width` and `self.depth` after instance overrides.
- The first finished floor defaults to elevation zero. Later defaults use the preceding ceiling plus the new slab thickness. Default slab and wall thicknesses are 120 and 150 mm respectively. The optional `above` must reference the immediately preceding floor. Only the last floor can carry a roof.
- Use earlier spaces on the same floor for relative placement and property references. A rectangle takes a position and a width/depth pair. A boundary uses 3–256 vertices, with optional repeated closing point. Avoid self-intersections, straight-through vertices and overlapping spaces. A floor with no spaces needs an independent wall.
- Address rectangular sides by direction and polygon edges by one-based index such as `edge1`. Declare wall hosts before openings. Hosted openings must fit. Stairs require an integer step count from 2 through 128. See [geometry](0002-geometry.md), [components](0007-components.md) [coordination](0011-coordination.md) and [service networks](0032-services.md), including [points](0033-points.md) and [building systems](0034-building-systems.md), [suspended ceilings and underfloor heating](0035-interiors.md) [tubes and cables](0036-installation.md), [wall tiles](0037-quantities.md) [circuit ratings](0038-circuits.md) [shutters](0039-shutters.md), [sills](0040-sills.md) and [slats](0046-slats.md), for additional geometric checks.

## Diagnostics and extensions

The compiler checks syntax and model constraints. The asynchronous checker also runs the supported readers for standalone @pt, @parcel, @pdm, @survey and @fieldReview comments after successful compilation. Site declarations trigger a planning consistency check. Unrecognized annotations remain comments. A successful check alone cannot establish the currency of evidence, site compliance or professional approval.

| Code | Meaning | Action |
| --- | --- | --- |
| L001 | Unsupported or malformed edition | Check the originating tool before editing the declaration |
| L002 | Repeated edition | Keep one supported declaration |
| L003 | Source exceeds 256 KiB | Reduce the UTF-8 byte count |
| L010 | Declaration reader failed | Check JSON and required fields at the indicated tag |
| L011 | Site checks failed | Inspect the referenced parcel and evidence together |

Lines are one-based. A declaration-level location may point to the first tag of that type. Keep code, message and context together. Legacy codes may be shared and message wording can change. Direct SDK compile retains its RangeError for oversized input. Use checkSource for structured size diagnostics.

## Integration contracts

Language edition 1, model format 4, proposal format 1 and MCP protocol 2025-06-18 are independent of the package version. Read the exported `versions` object. Continue consuming the discriminated compiler result. Preserve floor and element names when retaining references. Renaming or splitting elements can change IDs.

The MCP server exposes read_project and propose_changes. Both leave the project file untouched. The latter uses the same JSON Schema as `@areabranca/arqon/changes.schema.json`. Validate untrusted JSON with parseChangeRequest, then await reviewChanges against the exact source. The runtime also checks whole millimetres, duplicate targets, stale revisions and feasibility. Proposals hold 1–32 operations, absolute dimensions in metres and a lowercase SHA-256 revision of the UTF-8 source with line endings normalized to LF. Obtain human approval before applying any preview.
