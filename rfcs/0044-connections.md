# Architectural connections and hosted elements · RC.15

## Studio

Open **Connections.arq**. The gable has a door and two windows. A segmented ribbon window follows the curved alcove. The partition meets the entrance wall between the window and the door.

Choose **Connections / Ligações** in the status bar. Detach Partition and inspect the resulting intersection. Reopen the dialog and choose **Connect / Ligar** to reinstate the T. The preview shows the branch, host, source operation and signed wall volume change. Undo restores one edit at a time. Review the geometry before saving.

Open **Roofs.arq** to compare two isolated roof shells. The roof view starts enabled. Under **Visibility**, set the X section to 22% for the hip, Y to 50% for both shells or Z to 82% for the slopes. A section at X 50% runs through the gap. These are geometry studies without supporting structures.

## Connections

```arq
form Partition {
  wall path [(3.1 m,0 m),(3.1 m,5.72 m)]
  assembly Screen height 2.8 m join start Entrance
  opening Passage at 1.1 m width 950 mm sill 0 mm height 2.1 m
    fill door frame 60 mm depth 80 mm lintel 160 mm bearing 140 mm
}
```

- Declare the host first on the same explicit floor. Use `join start Host`, `join end Host` or both, after height and before trim. The receiver must be a straight axis-aligned detailed wall. The perpendicular end segment must start or finish inside the receiver and reach beyond its face. Leave room for the branch thickness and avoid openings and lintel bearings.
- The receiver keeps its complete material layers. Each branch layer terminates against the receiving face. Openings retain their offsets from the original path start. This is a butt connection. Routing an individual material through the host, joining at an arbitrary angle and splitting crossing runs remain manual operations.
- Studio proposes one edit at a time for intersecting pairs with a valid receiving wall. The SDK function `connectionEdits(source, compile)` tests the candidate on the supplied revision. It limits work to 256 trials. An edit contains source offsets, replacement text, names and the branch volume delta. Apply only to the same revision. The compiler recomputes joints after source edits.
- The example removes 0.05488 m³ from the branch. Its door stays at the same coordinates. IFC4 records the relationship as IfcRelConnectsElements.

## Fills and lintels

Add `fill window` or `fill door` after the aperture height. Specify frame width and depth. Doors require zero sill. The frame must leave a clear opening and fit inside the assembly. The frame is centred across the wall. The reveal is the exposed wall between each face and the frame. Side jambs and heads follow the path stations. Windows include a bottom rail. The illustrative glazing and door panels use up to 12 and 45 mm thickness respectively.

Optional `lintel H bearing B` creates a full-depth lintel above the head with B at each end. Bearings must fit within the host and clear neighbouring openings. The compiler deducts the lintel and both bearings from every material layer. Lintel dimensions are author inputs. The language does not size or certify structural elements. The bill counts lintels, doors and windows by size. The SDK exposes their meshes through `hostedParts(form)`. Studio associates selection with the host wall.

IFC4 exports separate IfcOpeningElement, IfcDoor or IfcWindow and IfcBeam elements with stable host-qualified names. Voiding and filling relationships connect the aperture to the wall and fill. A curved panel remains faceted. Reimport as an IFC reference does not reconstruct the original constraints.

## Roof shapes

```arq
form Pavilion {
  roof hip at (0 m,0 m) size (8 m,6 m)
    eaves 3 m rise 2 m depth 200 mm
}
```

Use `hip` for equal slopes with a ridge along the longer axis, or a single peak on a square. Use `cross` for two centred perpendicular gables with a shared ridge height and four diagonal valleys. The upper envelope forms one closed mesh with no internal overlapping solids. Eaves mark the underside at the corners. Depth is vertical. Both examples measure 9.6 m³ each. Arbitrary roof unions and trimming walls to these new shells remain open. The existing XZ and YZ roof trims are unchanged.

## Replay

From a built checkout with IfcOpenShell installed, run

```sh
node --experimental-strip-types exchange/connections.mjs trial
python -B exchange/check_connections.py trial
```

The runner exports both examples and reopens six fills through the Studio IFC reader. Independent checks validate both IFC schemas, host links, the T connection, six lintels and body volumes. The evaluation archive contains these examples, six section drawings, IFC files, quantities and the independent report. Building.arq and Profiles.arq are separate public-model regression drafts from [the previous workflow](0043-detailing.md). The 13 flagged intersections remain review items.
