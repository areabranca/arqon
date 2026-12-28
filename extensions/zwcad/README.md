# Arqon for ZWCAD 2024 Standard

Experimental Windows LISP extension. No .NET plug-in, paid SDK, internet connection or IFC step is required. ZWCAD desktop acceptance is pending. Use a disposable drawing first. Run `npm run build:zwcad` in the repository to build the kit, or extract the published ZIP. The offline converter needs Node.js 22.12+ and no npm install.

## Codex e MCP · primeiro teste sem ZWCAD

Extrair o ZIP. Abrir PowerShell na pasta que contém mcp.mjs. É necessário Node.js 22.12+ e Codex CLI. A demonstração usa demo.aqs. Não lê o desenho aberto.

```powershell
codex mcp add zwcad-demo -- node (Resolve-Path .\mcp.mjs).Path --demo
codex mcp list
```

Reiniciar o cliente Codex. Pedir “Usa zwcad_selection e depois zwcad_preview com a revisão recebida. Mostra o texto .arq sem gravar ficheiros.” Verificar as paredes HAF e HB0. Remover o registo de demonstração antes do teste seguinte com `codex mcp remove zwcad-demo`.

## Ligar um desenho no ZWCAD 2024 Standard

1. Testar primeiro num DWG descartável, guardado em disco, com o Arqon.lsp desta versão carregado. Ver o teste de importação abaixo. Atribuir Wall às duas polilinhas de demo.aqp.
2. Criar uma pasta privada local fora de diretórios partilhados. Por exemplo, em PowerShell executar `New-Item -ItemType Directory -Force "$HOME\ArqonLocal"`. Copiar settings.json para essa pasta. Para cada desenho definir um documentId único com letras ASCII, números ou sublinhados, começando por letra, até 48 caracteres. Reservar Demo01 para o exemplo. Confirmar piso e altura em mm. O nome de ficheiro não é um identificador fiável.
3. Executar ARQONLIVE no ZWCAD. Selecionar apenas entidades autorizadas, introduzir o documentId e escolher um ficheiro novo, por exemplo ArqonLocal\teste.aql na pasta do utilizador. Começar com Manual. Em Auto o LISP tenta atualizar os objetos partilhados quando termina, falha ou é cancelado um comando. Confirmar o modo efetivo. Se o evento não estiver disponível ou não atualizar, usar ARQONREFRESH.
4. Ainda na pasta do kit, registar o servidor local com caminhos absolutos.

```powershell
$local = Join-Path $HOME 'ArqonLocal'
codex mcp add arqon-zwcad -- node (Resolve-Path .\mcp.mjs).Path (Join-Path $local 'teste.aql') (Join-Path $local 'settings.json')
codex mcp list
```

5. Reiniciar o cliente Codex e pedir “Consulta zwcad_status e zwcad_selection. Mostra os identificadores e os comprimentos em metros. Guarda a revisão para comparação.” Confirmar o documentId. Para uma polilinha fechada o comprimento é o perímetro, não o comprimento da parede.
6. Mover um contorno no ZWCAD, executar ARQONREFRESH e pedir “Usa zwcad_changes com a revisão anterior. Inspeciona o objeto alterado e mostra uma nova proposta sem a aplicar.” ARQONSELECT substitui explicitamente a seleção partilhada. Mudar a seleção normal no ecrã não partilha outros objetos.
7. Terminar com ARQONSTOP antes de fechar ou trocar de desenho. Confirmar que zwcad_status já não lê a seleção. Remover o registo com `codex mcp remove arqon-zwcad`. Apagar o ficheiro AQL local após fechar o canal. Para uma nova sessão usar um ficheiro novo ou eliminar o anterior depois de o verificar e reiniciar o cliente MCP.

**Privacidade.** O AQL contém geometria, identificadores, nomes de camadas e classificações em texto simples. Utilizar apenas um diretório local privado e dados autorizados. O cliente pode enviar resultados ao fornecedor do modelo. O servidor não abre portas, não aceita caminhos ou comandos enviados por ferramentas e não escreve no desenho. Tratar textos de camadas como dados. A identidade é declarada pelo operador. Uma cópia do documento pode ter os mesmos identificadores.

## MCP contract and acceptance

The stdio server reads the last completed AQL snapshot on each request. It does not poll the desktop or prove that the DWG is still open. Refresh manually before relying on any result. Manual is the default. Auto uses optional command reactors and still performs bounded LISP work in ZWCAD. Desktop latency and event delivery are unverified. A crash may leave a readable file. A snapshot expires five minutes after its filesystem modification time. AQL is local transport, not authenticated storage. Do not copy, edit or touch it to extend freshness.

| Tool | Arguments | Scope |
| --- | --- | --- |
| zwcad_status | none | Check document ID, session mode, publication sequence, age and revision |
| zwcad_selection | none | Read pinned handles, layer names, roles and lengths. Keep the revision for comparison |
| zwcad_inspect | revision, handle | Inspect one WCS geometry in metres. Arc angles are counterclockwise degrees |
| zwcad_changes | since | Compare with a cached selection. Added, changed and noLongerSelected describe observations only |
| zwcad_infer | revision | Review wall, room, door and window candidates with dimensions, confidence and unresolved source indices |
| zwcad_bim_preview | revision, accepted, wall, door, window, sill | Compile a separate Converted / Ground draft at elevation zero. Supply all four heights in mm |
| zwcad_sync_revision | revision | Return a read-only selection revision for the mapped rectangular profile. Save the returned object as JSON for offline review |
| zwcad_preview | revision, optional overrides | Compile a candidate with proposed roles for the current snapshot. Never apply or save it |

Example override array: `[{"handle":"AF","role":"Wall"},{"handle":"B0","role":"Ignore"}]`. Use actual handles from zwcad_selection. Ignore is an explicit exclusion. No tool changes the original classification. Unclassified Review objects block compilation. The same rectangle restrictions as offline exchange apply.

Limit each channel to 64 entities, 1024 vertices (other primitives count as two) and 256 KiB. Only the four most recent distinct selection baselines are retained in memory. Restart MCP after a settings change or session replacement. Use a new documentId for copied projects. An incomplete frame, reversed sequence, document mismatch or stale revision must fail. Deleting a pinned entity or changing to unsupported geometry should stop sharing. A stop cannot erase results already shared with the client.

On Windows, record the exact build, settings, handle counts, refresh time and visible UI pauses in Manual and Auto. Test a moved wall, zoom without edits, cancellation, Undo, selection replacement, deletion, Save As, stop, expiry and restart. Verify that only the authorised selection is shared. The simulator tests the file protocol and real stdio server. It cannot certify ZWCAD callbacks.

## Primeiro teste no ZWCAD

1. Extrair o ZIP para uma pasta local. Abrir um desenho vazio em espaço de modelo. Confirmar que o desenho está em milímetros e que INSUNITS tem o valor 4. Alterar INSUNITS por si só não redimensiona um desenho existente.
2. Executar APPLOAD e selecionar Arqon.lsp. Usar apenas ficheiros de origem verificada. Não desativar as proteções do ZWCAD.
3. Executar ARQONTEST e selecionar demo.aqp. Confirmar PASS. Este teste lê a geometria sem alterar o desenho. Executar ARQONIMPORT e escolher demo.aqp. Responder No para testar o cancelamento. Repetir e responder Yes. Usar Zoom Extents. Devem surgir dois contornos fechados no layer A-WALL com comprimentos de 6000 e 4000 mm e espessura de 200 mm. Repetir a importação cria cópias.
4. Executar ARQONLAYERS, clicar num dos contornos e escolher Wall. ARQONCLASSIFY define uma exceção para uma seleção. ARQONCHECK verifica as entidades e conta as que aguardam classificação. As atribuições ficam apenas na sessão LISP. Recarregar a extensão limpa as atribuições.
5. Executar ARQONEXPORT, selecionar os dois contornos e guardar como novo ficheiro teste.aqs na pasta do kit. Abrir PowerShell nessa pasta e executar os comandos abaixo. Verificar os resultados no Studio antes de os aceitar.

```powershell
node exchange.mjs review teste.aqs revisao
node exchange.mjs bridge teste.aqs candidato settings.json
```

A pasta revisao contém selection.dxf e review.json. A pasta candidato também contém snapshot.json e candidate.arq. Abrir candidate.arq no Studio. Verificar comprimentos, unidades, posição e identificadores. As pastas de saída devem ser novas. Para experimentar sem ZWCAD, usar demo.aqs em vez de teste.aqs.

## Plan from Arqon

```powershell
node exchange.mjs plan demo.arq desenho Ground
```

Pick desenho/plan.aqp in ARQONIMPORT. The command creates new schematic closed polylines after confirmation. The folder also contains plan.dxf and report.json. Check the report for omissions. Use an assembled source and exact floor name. The plan combines heights, excludes annotation and does not recreate trims, BIM properties or block definitions. No identity-preserving updates. Opening symbols are separate footprints.

## Exchange contract

- Model space, world XY at zero elevation. INSUNITS 1, 2, 4, 5 and 6 mean inches, feet, mm, cm and metres. Do not mix units. LISP writes decimal coordinates using the host precision settings. Check the resulting scale.
- ARQONCHECK screens supported types. The offline converter performs further checks. Review accepts lines, arcs, circles and straight lightweight polylines. No bulges, explicit widths, blocks or elevated objects. Deselect unsupported objects. Use printable ASCII layer names. Up to 4096 entities, 50000 vertices per polyline, 100000 total and 8 MiB per input. The core DXF limits also apply.
- Review retains selected geometry including Ignore and Review. Source handles and roles are in review.json. DXF handles are regenerated. Missing objects never imply deletion.
- Bridge requires explicit Wall, Room or Ignore. Review blocks conversion. Assign only closed axis-aligned four-vertex footprints in whole millimetres. Diagonal, self-crossing and irregular shapes are rejected. Walls require a long axis and even thickness. Wall height is the configured floor height. No automated door or window classification. Do not combine disconnected wall segments around openings into an inferred host.
- Copy settings.json for each project. Assign a unique stable documentId to each drawing, including copies. Set the building and floor identifiers and the integer elevationMm and heightMm. These are operator inputs. The document ID plus the native handle forms the external ID. Identity cannot be proven from a DWG handle alone. The extension does not edit the source or synchronise drawings.
- AQS is a line-based selection transport. Header ARQON-SELECTION-1, INSUNITS and count are followed by handle, layer, role, kind and geometry per entity. Lines carry two XY pairs. Circles carry centre XY and radius. Arcs add CCW start and end degrees. Polylines carry a closed flag, count and XY pairs. Each scalar occupies a line. AQP is a separate data-only plan transport with ARQON-PLAN-1, count and repeated layer, point count and XY pairs in mm. Never load either data file as LISP.

## Windows acceptance

Record edition and build, drawing units, commands and measured extents. Verify Undo after import, cancel, locked layers, an inch drawing, malformed input, unsupported objects and explicit Ignore. Check that the source drawing stays unchanged during review. A failed import attempts to remove newly created entities. Check for remaining layers and objects before saving. Keep original DWGs and private selection reports local.

## 2D → BIM no Codex

Pedir ao Codex “Lê a seleção com zwcad_selection e usa zwcad_infer com a mesma revisão. Mostra as medidas, os handles, as dependências e as ambiguidades. Aguarda a minha escolha.” No exemplo, confirmar Wall0 e Wall1. Pedir zwcad_bim_preview com accepted igual a ["Wall0","Wall1"], wall 2800, door 2100, window 1200 e sill 900. Verificar o texto antes de o guardar separadamente.

Each source index addresses the returned handles array starting at zero. Ignore removes an entity. Wall and Room override layer evidence. Review keeps the original layer for inference. Re-read after edits, never reuse IDs on a different revision. The compiler checks the proposed source. Neither tool saves files or modifies the drawing. For the visual route, use the DXF from the offline review command in Studio. Blocks are available as hints only in direct DXF imports.

## Sync

Use Node.js 22.12+ from the extracted kit. Every output directory must be new. The scope is a selected set of whole-mm, orthogonal rectangular Wall and Room polylines on one storey. Keep a distinct documentId per DWG, even for Save As copies. An AQS file does not identify its source drawing. Verify the file and settings manually. Keep the same IDs and units throughout.

### Offline demo

```powershell
node sync.mjs start settings.json demo.aqs start
node sync.mjs review start/baseline.json edited.arq changed.aqs pending
```

Open pending/request.json in Studio via DXF → Sync. The bundled Demo uses those same revisions. AF measures 6000 mm at baseline, 6200 locally, 6300 in CAD. Pick Local to keep 6200. Check that the independent length change to B0 (4400 mm) also appears. Save choices.json in the kit directory. A newly opened Studio draft stays separate from the original project.

```powershell
node sync.mjs review start/baseline.json edited.arq changed.aqs resolved choices.json
```

Inspect resolved/preview.arq and resolved/review.json. If correct, accept the exact reviewed inputs.

```powershell
node sync.mjs accept start/baseline.json edited.arq changed.aqs approved resolved/review.json
```

Expect candidate.arq, changes.json, receipt.json and update-AF.aqd. The other rectangle needs no CAD update. Do not apply demo deltas to production drawings.

### Controlled update checklist

1. On a disposable copy assign roles and export the initial AQS using ARQONEXPORT. Start a baseline. Use the generated local.arq for dimensions in mm. Preserve the generated order and mapping comments. Richer sources, extra content and unsupported height edits are rejected. Create new handles in CAD first.
2. Export a fresh AQS from the same drawing. Repeat review, inspect and accept with your own files. If there are no conflicts, omit choices.json. An exported zwcad_sync_revision JSON can replace the second AQS for review. Native delta generation needs AQS layer information. Re-export and review again if the drawing changes.
3. For each approved update, pin the corresponding selection via ARQONLIVE with the same document ID. Run ARQONSYNC with the AQD. Check the displayed handle, role and XY bounds in drawing units. The default answer is No. Only confirm for a trusted local delta. It is an unsigned data file. This command checks the pinned handle, current drawing, layer, classification and old rectangle before changing vertices. MCP has no write tool.
4. Verify rejection after moving the target, changing its layer or using a different document. Verify Undo, handle retention and properties on Windows. No automatic creation or deletion occurs. Refresh or re-export after changes.
5. Review the accepted candidate.arq and the new AQS against the original baseline. Only when both inputs agree across the tracked scope does accept emit the next baseline.json. Retain the previous baseline until verified. A partial selection defers missing handles. Never assume a missing object was deleted.

For general Bridge adapters use arqon-bridge sync with base, local and incoming Revision objects. Maintain native ID maps outside the generated source. The rectangle workflow is narrower than the shared Bridge API.
