# RFC 0009 · Reviewable changes

## Studio

Open **AI** in Studio. In Studios.arq, preview `Widen Ground.East to 6 m`. Switch between Original and Proposed in plan or 3D. Check East_View, the room area, the priced items and the exact source edits. Reject to discard, or approve and undo once. Saving during preview downloads the current source. Leaving the AI tab or editing the source discards the preview.

In Courtyard.arq try `Transfer 2 m² from Ground.Kitchen to Ground.Living`. The two widths change together. Living gains a 40 cm strip along a 5 m edge. Kitchen follows its east anchor and loses the same strip. Check the linked walls and openings. This local command requires equal-depth rectangles with a full shared edge, transferring from east to west in whole millimetres. These two command patterns are deterministic examples.

For free-form instructions, type a request, expand **Use an external AI** and choose **Copy AI prompt**. This includes the full project, including comments and prices. Check what you share. Paste it into your chosen AI assistant, then paste the returned JSON object into Studio and preview. Studio makes no AI network calls and requires no provider key. A client may send data to its provider.

## Model Context Protocol

After `npm run setup` and `npm run build:ts`, configure a trusted MCP client for a single local file. Replace both absolute paths. The packaged binary is also available as `arqon-mcp /path/to/your.arq`.

```json
{
  "mcpServers": {
    "arqon": {
      "command": "node",
      "args": ["/path/to/arqon/dist/sdk/mcp.js", "/path/to/arqon/examples/components.arq"]
    }
  }
}
```

Ask the client to call `read_project`, widen Ground.East to 6 m with `propose_changes`, and return only the resulting `request` object. Paste that object into Studio with the same project open. Studio recompiles the request locally. Save the approved project and point the client at the updated file for subsequent edits.

For Codex, follow the [Codex guide](../docs/codex.md). The adapter uses the [2025-06-18 lifecycle](https://modelcontextprotocol.io/specification/2025-06-18/basic/lifecycle) and [tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) over stdio. It rereads the configured file on every call. It exposes no path argument, approval tool, shell or file write. Other tools granted to your AI client are outside this boundary.

## SDK

```ts
import { revision, reviewChanges } from '@areabranca/arqon'

const request = {
  revision: await revision(source),
  operations: [{ kind: 'room' as const, target: 'Ground.East', changes: { width: 6 } }]
}
const result = await reviewChanges(source, request)
if (result.success) console.log(result.changed, result.quantities)
else console.log(result.diagnostics)
```

Generate the revision at read time. Keep that value with the proposal. SHA-256 covers UTF-8 source with LF line endings. Studio also checks the exact editor string at approval. Use Node 22.12+, HTTPS, localhost or the local HTML build.

One request contains 1–32 unique targets, each identified by kind and floor-qualified ID. Values are absolute metres with millimetre precision. Use room x, y, width and depth or explicit floor opening width, height, offset, sill and frame. Literal fields retain their units. Component openings, expressions, anchors and polygons stay protected. Changes compile together, so no intermediate state is committed. A malformed, stale, unverifiable or empty change throws. Compiler rejection of a candidate returns diagnostics. Successful results include source, text edits, model, changed elements and quantity comparisons. The SDK writes nothing.

Totals cover room area, net wall area, listed material volume and priced items only. An unpriced project can show zero cost. Always verify the design intent and any constraints yourself. Compilation cannot certify structural safety or regulatory compliance.
