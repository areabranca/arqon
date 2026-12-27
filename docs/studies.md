# Team projects and design studies · RC.9.1

Sibling `.arq` files let architecture, structure and services work apart and still compile as one building. Codex can draft or review one part. A person assembles the files in Studio, or with `compileProject`, before MCP or IFC export. The compiler reads the expanded source.

## Split the work

Open **Project files / Ficheiros do projeto** in Studio. The starter project in [examples/team](../examples/team) has a main file and four parts. Architecture places two instances of one component. Structure supplies four columns and a beam. Services supplies a duct. All names, loads and assignments are illustrative.

```arq
building Workshop {
  import "Components.arq" with (name=Bay, span=5 m, depth=7 m)
  floor Ground {
    height 4 m
    thickness 180 mm
    import "Architecture.arq"
    import "Structure.arq"
    import "Services.arq"
  }
}
```

Each import occupies its own line. The file contributes declarations at that position, in normal Arqon order. Declare a component once, then use multiple instances. A file with its own building wrapper cannot be inserted into another building. Extract the relevant declarations first.

1. Keep the files together. Agree on floor, component and member IDs, units and a common origin.
2. Select all the files together with **Open**, or open the main file and add the parts. Choose the entry file. Import names are case-sensitive sibling filenames. Nested imports are supported. URLs, parent paths and cycles are rejected. The input and expanded source limits are 256 KiB with a maximum depth of 24 files. Studio accepts up to 100 files per selection.
3. Edit a part and inspect diagnostics with original file and line numbers. Save each changed part separately. Parts live in the current tab and can be replaced when a teammate returns an updated file.
4. **Open combined copy** creates an independent editable draft for 3D, quantities and export. **Save .arq** saves that expanded draft. Changes there do not propagate back to the parts. Keep the originals in version control and rebuild from them when integrating revisions.

## Responsibilities

Open **Studies / Estudos** above the 3D view. Enter an area such as Structure, a floor, a filename or an element key such as Ground.Review. Set the responsible person and choose **Assign**. Click an assignment to edit it or × to remove it. Select **Apply settings to .arq** before editing or saving the source. Undo restores the previous settings.

The single `// @study` JSON comment records responsible people, location, time, north and loads in the source. For a shared project put that comment in the main file only. Copy the updated comment back to Main.arq if you changed the combined draft. Assignments are coordination notes. They grant no editing rights, send no invitations and imply no professional approval. They are visible to anyone who receives the file. Keep names and load keys up to date if you rename elements.

## 3D dimensions and orientation

Choose **Visible model** or **Selection**. Select an authored object in the viewer or Explorer. Labels follow the camera and show the axis-aligned bounds of rendered meshes in metres. X and Y are horizontal, Z is vertical. Mesh bounds may include finishes, slabs, cutaway geometry and exploded floor spacing. A rotated wall's bounding box is different from its length. Use the element properties for nominal dimensions. Very short projected edges are hidden. The compass tracks the camera. Enter true north clockwise in degrees from model +Y. North changes lighting and the compass. It leaves project coordinates unchanged.

## Solar study

Set latitude, east-positive longitude, IANA time zone, date and local time. Defaults approximate Santa Maria da Feira (40.926, −8.542, Europe/Lisbon). They are independent of any parcel or survey. Check the actual site. Select a month to view its 21st, or enter any date. Use the time slider with **Sun and shadows** enabled. Show roofs and disable exploded floors, cutaway and transparency for exterior review.

The [NOAA approximate solar equations](https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF) give solar altitude and azimuth. Sunrise and sunset use a flat horizon at −0.833° and are rounded to local minutes. Direct lighting starts above 0°. Local daylight saving rules come from the browser. Skipped clock times require another time. For a repeated time the earlier instant is used. Dashes mean no crossing was found. The ten-minute search can miss very short polar events. The chart samples twelve dates, not annual energy. Shadows depend on visible opaque geometry, the display ground plane and shadow-map resolution. Terrain, atmospheric conditions and neighbouring objects absent from the model are excluded.

## Column compression

Enter a nonnegative compressive axial force in kN for each authored rectangular column. For a section of width b and depth d in metres, average compression in MPa is N / (1000 × b × d). The example's 180 kN on 0.30 × 0.30 m gives 2.000 MPa. Zero is a supplied force. A blank entry stays grey with a dash. The colour scale runs from zero to the largest entered stress in the model. The first 50 visible columns receive labels. See the [mechanics reference](https://web.mst.edu/jthomas/classes/2210/formulas/formula_sheet.pdf).

This is a gross-section calculation for supplied forces. It does not derive forces from slabs, supports or other floors, solve load paths, assess stress concentrations, check bending, eccentricity, buckling, material resistance or code compliance. It does not assess structural safety. Use an engineer's analysis for design decisions.

## TypeScript and Vite

```ts
import { compileProject, readStudy, columnStress, solarStudy } from '@areabranca/arqon'

const project = compileProject({ entry: 'Main.arq', files })
if (project.result.success) {
  const settings = readStudy(project.source)
  console.log(columnStress(project.result.model, settings.loadsKN))
  console.log(solarStudy(settings))
} else {
  console.log(project.diagnostics)
}
```

Supply a map from sibling filenames to UTF-8 strings. Import resolution errors throw. Compiler diagnostics carry a location in the original file. The Vite plugin reads sibling parts, watches them and regenerates the entry declarations. The low-level WASM compiler accepts the combined text. File resolution is a separate step, so the existing standalone geometry grammar remains compatible.
