# RFC 0039 · Shutters, blinds and their boxes

A `shutter` belongs to one window or door. It can have a box in the wall, inside or outside, and a motor on an electrical circuit. Existing files compile to the same model as before.

Open **Shutters.arq** in Studio, or [examples/shutters.arq](../examples/shutters.arq). Its sizes, circuits and prices are illustrative.

## Syntax

```arq
// @arqon 1
building Shaded {
  material Aluminium { color "#8E979B" price 85 EUR/m2 }
  floor Ground {
    height 2.7 m
    room Living { at (0 m, 0 m) size (6 m, 4 m) }
    wall Front { side Living south }
    window Garden { host Front offset 1 m width 1.6 m height 1.2 m sill 900 mm }
    window Side { host Front offset 3.5 m width 1.2 m height 1.2 m sill 900 mm }
    shutter GardenShutter { host Garden type roller mount wall box 250 mm depth 300 mm material Aluminium closed 40 motor circuit Shutters from Panel }
    shutter SideBlind { host Side type blind }
    box Panel { type panel system electric at (5.7 m, 3 m) size (100 mm, 300 mm) height 600 mm elevation 1.3 m }
    point Switch { type switch at (3 m, 200 mm) elevation 1.1 m circuit Shutters from Panel controls GardenShutter }
  }
}
```

`shutter` goes with the members of a floor. Fields have a fixed order: `host`, `type`, `mount`, `box` with `depth`, `material`, `closed`, `motor` with `circuit`. Only `host` and `type` are required.

| Type | Use | Default mount | Default box height |
| --- | --- | --- | --- |
| `roller` | Outdoor roller shutter | `wall` | 250 mm |
| `venetian` | Outdoor slatted blind | `wall` | 250 mm |
| `screen` | Outdoor fabric screen | `outside` | 150 mm |
| `blind` | Indoor blind | `inside` | 80 mm |

- **Host.** A window or door on the same floor, including openings from a component, such as `East_North`. Each one takes one shutter.
- **Mount.** `wall` puts the box inside the wall, above the opening. `inside` and `outside` put it on that face. The compiler finds the indoor side from the rooms.
- **Box.** `box` is its height and `depth` its size across the wall. A box in the wall is as deep as the wall by default. A deeper one projects indoors, so the outer faces stay flush. The other boxes are as deep as they are high by default. The box is as long as the opening is wide.
- **Closed.** How far the curtain is lowered, from 0 to 100 percent. It changes the drawing and the IFC, not the quantities.
- **Motor.** Adds an electric point named after the shutter, such as `GardenShutter_motor`. It can have a circuit. Switches, sensors and actuators control it by the name of the shutter.

| Code | Meaning |
| --- | --- |
| V001 | The window or door is missing, or already has a shutter |
| V002 | The type, mount or percentage is not valid |
| V003 | The box does not fit above the opening |
| V004 | The opening does not separate a room from the outside |

## Walls and quantities

A box in the wall takes the place of the masonry above the opening, through the full thickness of the wall. The wall area, its layers and their cost leave it out. Boxes on a face do not change the wall.

**Bill of quantities** counts shutters by type and size, boxes by size, and motors. The curtain is the area of the opening, priced per m² from its material. Motors also count their tube and cable, and use the electrical circuit checks.

IFC4 export uses `IfcShadingDevice` for the box and the lowered curtain, with an opening in the wall for a box in it. Motors use `IfcElectricMotor`.

## Outside this release

- Side guides, slats, straps, end plates and overlaps are not modelled or counted.
- Insulation of the box, thermal bridges, solar factor, wind classes and lintels are not calculated. The structure above a box needs its own check.
- Hinged shutters and awnings that project from the wall are not included.
- Proposals cannot edit shutters. Return a candidate `.arq` instead.
