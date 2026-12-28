# Arqon for ZWCAD 2024 Standard

Experimental Windows LISP extension. No .NET plug-in, paid SDK, internet connection or IFC step is required. ZWCAD desktop acceptance is pending. Use a disposable drawing first. Run `npm run build:zwcad` in the repository to build the kit, or extract the published ZIP. The offline converter needs Node.js 22.12+ and no npm install.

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
