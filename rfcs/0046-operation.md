# Wall editing and operational checks · RC.17

## Replay in Studio

1. Open Parametric.arq and choose Edit in 3D (Editar em 3D). Select Ground.Front. Drag **Light** left on the wall diagram. Check the offset and review the model before applying. Cancel restores the original. The diagram shows one proposed edit at a time.
2. Select Ground.Divider. Drag **End** to change the free end. Refine X and Y in millimetres. Try 4200 and 3700. The start join must survive. A collapsed path or invalid join blocks Apply. A successful edit is one undo step.
3. Choose Ground.Cover and expand Rainwater outlets. Four outlets are open. The first is at (-470, -470, 0) mm. To exercise a match, insert the following declaration inside Ground, before Cover. Review the pipe separately before retaining it.

```arq
pipe Drain { system rain_water at (-515 mm,-515 mm) vertical length 1 m diameter 90 mm elevation -1 m }
```

4. For a swing warning, replace the Divider path with `[(1 m,0.5 m),(2 m,0.5 m)]` and remove its join. Select Ground.Front. The left swing of Entry intersects Divider. A right swing clears this particular partition.

## Contract and limits

- `wallEndpoints(source,key)` returns signed whole millimetres and UTF-16 spans for literal path endpoints. Use `previewAuthoring(source,key,{endpoint:'end',x:4200,y:3700},compile)`. The source remains authoritative. Comments inside coordinate pairs and expression-driven pairs stay read-only. Curves have no endpoint controls. Hosted offsets use the existing dimension API and projection onto the compiled axis. Dragging snaps to 10 mm. Numeric input allows 1 mm.
- `swingConflicts(model)` clips the section edges of other wall forms to the quarter circle swept by the clear leaf. The sample height is the lower of 1 m and half the clear head height. The results are advisory. Other parts of the host, conventional room walls, furniture, frames, leaf thickness, other moving doors and obstacles outside the sample plane need separate review.
- `rainConnections(model)` compares downpipe bases with endpoints of typed rain_water pipes across floors in metres. A 1 mm spatial tolerance identifies candidates. Each outlet is open, aligned, ambiguous or has a diameter mismatch. Check fittings, direction, falls, capacity and network continuity separately. No connections are written automatically.
- No grammar or IR changes. Existing source documents remain readable.

## Independent junction measurements

Run the public-model steps in [RC.14](0043-detailing.md) with the same source IFC. Add manifold3d 4.0.0 to the Python evaluation environment and run:

```sh
python -B exchange/check_pairs.py model.ifc trial > trial/Pairs.json
```

The check resolves each exported wall by name and its source by IFC GlobalId. It intersects world-space triangulations independently in each file. Of 879 source walls, 616 were recovered. For the 13 flagged pairs, all original intersections measured zero at five decimal places in cm³. Nine export overlaps measured 4.03–5.77 cm³. The four previously unquantified overlaps measured 92.02 cm³ twice and 289.97 cm³ twice. Review these four first. Keep all 13 open until the conversion and junctions are reviewed. These measurements cover the flagged pairs only.
