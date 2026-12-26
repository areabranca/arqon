# RFC 0036 · Tubes and cables

Every point needs a tube, and most need a cable. Drawing each one is slow, so Arqon estimates the runs that the source does not declare. It counts all tubes and cables in the quantities, shown or hidden.

Open **Points.arq**, **Systems.arq** or **Interiors.arq** in Studio. Their prices are fictional.

## What is measured

| Run | Length | Marked as |
| --- | --- | --- |
| Declared `pipe` with a system | Its own axis | Declared |
| `underfloor` loop | The laid serpentine | Declared |
| Cable in a declared conduit | The conduits between the panel and the point | Declared |
| Point with a circuit and no declared conduit | Estimated run to its panel or to the next point of the circuit | Estimated |
| KNX or other control without a circuit | Estimated run to the nearest point it controls | Estimated |
| Fixture, radiator or other equipment with no declared pipe | Estimated run to the nearest network, manifold or generator of that system on its floor | Estimated |
| Underfloor leads | Estimated run to the manifold | Estimated |

A point that a declared pipe already reaches is not estimated again. A declared conduit outside every circuit counts one cable.

Ethernet, fibre and sound points each get their own cable back to the panel. Other circuits pass from point to point, always adding the closest one.

An estimated run goes straight up or down to the route level, along x, along y, and then to its target. The ceiling route is 50 mm below the storey height. The floor route is 50 mm below the finished floor. Runs ignore walls, beams, doors and other services.

Ventilation ducts and flues are never estimated. A point with no source of its system on the floor is listed in `unrouted`.

## Rules

An optional `installation` statement chooses the materials and the route. It goes in the building, after components and before the first floor.

```arq
// @arqon 1
building Wiring {
  material Conduit { color "#8C8C8C" price 0.45 EUR/m }
  material Wire15 { color "#C46A2B" price 0.28 EUR/m }
  material Wire25 { color "#C46A2B" price 0.42 EUR/m }
  installation Power { system electric route ceiling tube Conduit diameter 20 mm cable Wire25 wires 3 }
  installation Lighting { system electric circuit Lights tube Conduit diameter 20 mm cable Wire15 wires 3 }
  floor Ground {
    height 2.8 m
    room Bath { at (0 m, 0 m) size (3 m, 3 m) }
    box Panel { type panel system electric at (100 mm, 100 mm) size (120 mm, 400 mm) height 600 mm elevation 1.3 m }
    point Light { type light at (1.4 m, 1.4 m) elevation 2.7 m circuit Lights from Panel }
    point Switch { type switch at (2.8 m, 200 mm) elevation 1.1 m circuit Lights from Panel controls Light }
    point Socket { type socket at (2.8 m, 2 m) elevation 1.1 m circuit Sockets from Panel }
  }
}
```

Fields have a fixed order: `system`, `circuit`, `route`, `tube`, `diameter`, `cable`, `wires`, and then the [ratings](0038-circuits.md#ratings). Only `system` is required.

- **System.** One system or a list. Cable and pipe systems need separate rules.
- **Circuit.** One circuit name or a list. A rule with a circuit wins over the rule for its system. The name applies to every panel that uses it.
- **Route.** `ceiling` or `floor`. The default is the ceiling for cables, refrigerant and condensate, and the floor for other pipes.
- **Tube.** A material for estimated tubes. It also applies to declared pipes of that system that have no material, when the diameter matches.
- **Diameter.** The size of estimated tubes. Each system has an illustrative default.
- **Cable and wires.** A material for the cable, and how many run in parallel. Three single wires use `wires 3`. A multicore cable uses the default of 1.

Materials for tubes and cables are priced in `EUR/m`. Surfaces and layers still use `EUR/m2` or `EUR/m3`. Without a rule or a price, lengths are counted and stay unpriced.

| Code | Meaning |
| --- | --- |
| R001 | A rule repeats a system or circuit, mixes cables and pipes, or names an unused circuit |
| R002 | The route, diameter or number of wires is not valid |
| R003 | A tube or cable material has a price per area or volume |
| M012 | A surface or layer uses a material priced per metre |

## Studio, SDK and MCP

**Tubes shown** in the status bar shows or hides pipes, conduits, estimated runs and underfloor loops. The quantities do not change. In plan, hidden tubes are replaced by a straight line from each point to its panel.

**Takeoff** lists **Tubes and cables** with the total length, the estimated part, the rate and the cost. Their cost is part of the priced total. **Tubes and cables CSV** lists every element.

`installationSchedule(model)` returns the `rows`, the estimated `runs` with their corners, and `unrouted`. MCP `read_project` returns the rows and `unrouted` as `installation`. Proposal totals do not include tubes and cables.

Estimated runs are not coordination geometry. They stay out of clash checks and IFC4. Declare a `pipe` when its real route matters.

## Outside this release

- Waste, bends, fittings, junction boxes, pull lengths and spare cable are not included.
- Extra switch wires, cable sections, voltage drop and conduit fill are not calculated.
- Falls are not applied to estimated drains.
