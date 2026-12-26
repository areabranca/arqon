# RFC 0038 · Electrical circuits in Portugal

`screenCircuits(model)` compares the declared circuits with the Portuguese low-voltage rules for dwellings. `proposeCircuits(source, model)` suggests a separation by use. Studio shows both under **Circuits**.

This is a screen of declared data. It does not design, size or certify an installation. A qualified professional must do that.

## Sources

The rules are the *Regras Técnicas das Instalações Elétricas de Baixa Tensão* (RTIEBT), approved by Portaria n.º 949-A/2006 and changed by Portaria n.º 252/2015. The pack `PT.RTIEBT.dwelling` 0.1.0 follows the [consolidated text](https://diariodarepublica.pt/dr/legislacao-consolidada/portaria/2006-70055500) and the [2015 change for vehicles](https://diariodarepublica.pt/dr/detalhe/portaria/252-2015-70055493), read on 26 December 2026. The consolidated text omits the table of minimum sections. Its values come from [a transcription](https://codigo.aguiarcosta.com/r/C.3.5.4). Confirm them in the original publication.

## Checks

| Clause | Check | Result |
| --- | --- | --- |
| 801.5.3 | As a rule, up to eight points of use on a final circuit | Pass or fail |
| 801.5.3 | Fixed heating and cooling on its own circuits, up to five units each | Pass or fail |
| 801.5.8 | Minimum sections: lighting 1.5 mm², sockets, washing machines, water heaters and climate 2.5 mm², cookers 4 mm² | Pass, fail, missing or review |
| 314.2 | Uses mixed on one circuit | Review |
| 314.1 | Several large machines on one circuit | Review |
| 314.1 | A point that uses electricity without a circuit | Missing |
| 722.311, 722.531.2.101 | A dedicated circuit and a 30 mA device for each vehicle charger | Pass, fail or missing |
| 801.5.9 | A residual current device for each circuit | Pass or missing |
| 701.53 | Sockets and switches outside volumes 0, 1 and 2 of a bath or shower, on a 30 mA device in volume 3 and beyond | Pass, fail or missing |
| 701.55 | Other equipment in volumes 1 and 2 | Pass, fail or review |
| 801.1.1.4.4 | As a rule, one panel on each floor | Pass or review |

The text does not forbid lighting and sockets on one circuit, or two machines on one circuit. Separate circuits are usual practice, so those cases ask for a review instead of failing. A 1.5 mm² lighting circuit may feed sockets under two conditions, which also ask for a review.

Switches, sensors and thermostats are not counted as points of use. A `socket` point counts once, even for a double socket. The bathroom volumes use the plan distance from the declared box of the bath or shower: 0.60 m for volume 2 and 2.40 m more for volume 3. Screens and partitions are not considered.

## Ratings

An `installation` rule can declare the section of each wire, the breaker and the residual current device. The fields follow `wires`.

```arq
// @arqon 1
building Wiring {
  material Wire15 { price 0.28 EUR/m }
  material Wire25 { price 0.42 EUR/m }
  installation Power { system electric cable Wire25 wires 3 section 2.5 mm2 breaker 16 A rcd 30 mA }
  installation Lighting { system electric circuit Lights cable Wire15 wires 3 section 1.5 mm2 breaker 10 A rcd 30 mA }
  floor Ground {
    height 2.8 m
    room Office { at (0 m, 0 m) size (4 m, 3 m) }
    box Panel { type panel system electric at (100 mm, 100 mm) size (120 mm, 400 mm) height 600 mm elevation 1.3 m }
    point Light { type light at (2 m, 1.4 m) elevation 2.6 m circuit Lights from Panel }
    point Socket { type socket at (3.8 m, 2 m) elevation 300 mm circuit Sockets from Panel }
  }
}
```

## Suggested separation

The proposal moves points between circuits:

- one use for each circuit
- up to eight points, or five heating and cooling units
- one circuit for each washing machine, dryer, dishwasher, cooker, water heater, vehicle charger and inverter
- a circuit for each point that has none, from the nearest panel

Circuits that already comply keep their name and points. Switches follow the lights they control. A rule for a split circuit also covers its new parts. Sections and positions are not changed.

In Studio, **Apply to the source** edits the open project. Undo reverses it. Assistants can use the result as a candidate `.arq` for a person to review.

Open **Circuits.arq** to try it. One circuit feeds everything on purpose, and one socket is too close to the shower.

## Outside this release

Loads, simultaneity, breaker and cable coordination, voltage drop, short circuits, earthing, selectivity, IP codes and three-phase balance are not checked. Shops, offices, shared services and other uses follow other clauses.
