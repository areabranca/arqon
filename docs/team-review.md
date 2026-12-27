# Reusable components and team review

## Try the workshop

Open **Project files → Team & impact** in Studio. In Portuguese choose **Ficheiros do projeto → Equipa e impacto**. This panel reads the modular project. The default is the five files in [examples/team](../examples/team). To work on another set, open its sibling files together and select its entry.

1. Choose **Set baseline** on a valid project. A newly opened complete project starts with its own baseline. Replacing parts retains that baseline. Opening a new set or reloading the tab resets it.
2. In **Sources** edit Components.arq. Change the window width from 3 m to 2 m. The review should list component:Bay, Ground.Design and Ground.Review. The two instances keep their declaration revisions while their model revisions change. Structure and Services keep their revisions.
3. Assign component:Bay to a library maintainer. Assign Ground.Design to its own designer. The owner of Ground.Review still comes from Architecture. Save Main.arq to retain these changes.
4. Under **Place a component**, select Bay and Architecture.arq. Name the new room Lab, enter X 12000 and Y 0 in millimetres and override width to 6000. Leave depth empty to inherit 7 m. The appended instance is checked by the compiler before the draft changes. Save Architecture.arq. Also save Components.arq for the window edit.
5. Export the JSON report and open a combined copy to inspect the 3D model. Keep each edited part. A combined copy does not update the parts. Exported reports contain names and revision identifiers. Review them before sharing.

## Parameters and reuse

In Main.arq the caller supplies named arguments on one line.

```arq
import "Components.arq" with (name=Bay, span=5 m, depth=7 m)
```

Components.arq declares each required parameter. It can also declare one discipline.

```arq
// @discipline Architecture
// @param name id
// @param span length
// @param depth length
component $name {
  size ($span, $depth)
  window Light { side south offset 1 m width 3 m height 1.8 m sill 900 mm }
}
```

To create a second definition, import that file again with a distinct name and new lengths. A single shared definition can also serve many placements. Instance sizes override inherited values independently.

```arq
instance Design of Bay { at (0 m, 0 m) }
instance Review of Bay { at (5 m, 0 m) depth 6 m }
```

Use identifiers beginning with an ASCII letter followed by letters, digits or underscores. Lengths take decimal values in m, cm or mm. Arguments accept literals only. Forward a parameter explicitly to a nested import with a dollar token. Paths, quoted text and comments are never substituted. Missing, unknown and duplicate bindings are errors. Import resolution stays local to the supplied sibling files, with 24 levels, 1024 imports and 256 KiB limits for expanded text and cumulative input including repeats.

Use Studio Project files, the SDK project APIs or the Vite plugin to expand these directives. The Edition 1 compiler takes the combined source. The placement form appends to a floor fragment imported once. Use the source editor for other layouts.

## Responsibility and comparison

Assignments use the entry file's existing @study responsible map. Set the study on the entry file only. Resolution checks the exact element ID or component:Name first, then the filename including extension, then the discipline. A file without @discipline uses the filename stem. Clearing an override reveals the next applicable assignment. These labels help route reviews. They do not authenticate contributors or enforce permissions.

The import graph lists each call site and resolved arguments. The report compares reachable files and declarations by stable name. It includes changed files, affected importers and the sources of affected records. A rename is a removal and an addition. Revisions use SHA-256 with normalized line endings. Studio abbreviates hashes. The report includes full values, previous and current records for changes, the current file list and all import edges.

Source revisions cover expanded declaration text. Model revisions cover room geometry with floor elevation and height, generated instance openings, and structural or service members. Walls and standalone openings are tracked by declaration. A shared definition can require review even when the current placement overrides the edited value. This report does not determine every downstream construction or engineering consequence.

## TypeScript

```ts
import {inspectProject, assignOwner, placeInstance, compareTeam, compileProject} from '@areabranca/arqon'

// files maps sibling names to their source strings.
const project = {entry: 'Main.arq', files}
const before = await inspectProject(project)
const draft = placeInstance(project, {
  file: 'Architecture.arq', component: 'Bay', name: 'Lab',
  xMm: 12000, yMm: 0, widthMm: 6000
})
const next = assignOwner(draft, 'Ground.Lab', 'Design team')
const impact = compareTeam(before, await inspectProject(next))
const result = compileProject(next)
```

Keep snapshot objects or the snapshot field of an exported report for later SDK comparisons. The Studio baseline is local to the current session. There is no remote synchronization or automatic merge.
