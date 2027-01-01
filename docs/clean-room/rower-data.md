# Rowing machines: clean-room behaviour specification

|         |                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------- |
| Purpose | How the app reads a rowing machine over Bluetooth (FTMS Rower Data), and how it simulates one.                 |
| Author  | Claude, session 2027-01-01                                                                                     |
| Status  | Built from the published format. **Not tried on a real machine**: nobody in this project has one to test with. |

## 1. Sources

| Id  | Source                                                                                                                                               | Used for                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| R1  | Bluetooth SIG, _GATT Specification Supplement_, version date 2026-12-18, section 3.213 "Rower Data"                                                  | The fields, their order and units |
| R2  | [trainer-control.md](trainer-control.md), sections 2.1 to 2.4                                                                                        | The service, records in parts     |
| R3  | Concept2, _Watts calculator_, <https://www.concept2.com/training/watts-calculator>, read 2027-01-01: "watts = 2.80/pace³", pace in seconds per metre | Speed of the simulated machine    |

No source code of another project was read for this. No public proof was found that the Concept2 PM5
monitor sends this standard service, so the app does not promise that it works with one.

## 2. Reading the machine

- Characteristic `0x2AD1` in the Fitness Machine Service `0x1826`, by notification.
- All numbers are little-endian. The first two octets are flags; a field is there when its flag is 1,
  except the first: **stroke rate and stroke count are there when bit 0 is 0** (R1).

| Bit | Field                 | Size     | Unit         | Used by the app                           |
| --- | --------------------- | -------- | ------------ | ----------------------------------------- |
| 0   | Stroke rate           | 1        | 0.5 a minute | yes, as cadence in strokes per minute     |
| 0   | Stroke count          | 2        | strokes      | no                                        |
| 1   | Average stroke rate   | 1        | 0.5 a minute | no                                        |
| 2   | Total distance        | 3        | metre        | no                                        |
| 3   | Instantaneous pace    | 2        | s per 500 m  | yes, as speed; 0 means that there is none |
| 4   | Average pace          | 2        | s per 500 m  | no                                        |
| 5   | Instantaneous power   | 2 (sint) | watt         | yes                                       |
| 6   | Average power         | 2 (sint) | watt         | no                                        |
| 7   | Resistance level      | 1        |              | no                                        |
| 8   | Energy (three fields) | 2, 2, 1  | kcal         | no                                        |
| 9   | Heart rate            | 1        | bpm          | yes; 0 means that no strap is heard       |
| 10  | Metabolic equivalent  | 1        | 0.1          | no                                        |
| 11  | Elapsed time          | 2        | s            | no                                        |
| 12  | Remaining time        | 2        | s            | no                                        |

- One moment may come in several notifications. They belong together until the one with bit 0 at 0.
  When a reading comes again before that, the open moment ends there (R2, 2.4.1).
- A notification that is shorter than its flags say is dropped, with the open moment, so that an old
  reading is never shown as a new one. A reading that did not come stays null.

## 3. Product choices

1. **The app only listens.** It never asks a rowing machine for control and never writes to it: the
   rower sets the drag on the machine. A workout says what to do; nobody pushes back.
2. **A machine that also reports as a bike stays a bike**, as it was before rowing existed here.
3. **The split on screen is the machine's own pace.** It is never worked out from the watts, because
   the rule between the two belongs to one maker's machine.
4. **The simulated machine** rows 120 to 180 W at 24 strokes a minute and uses R3 for its speed. Its
   readings are marked as simulated, like those of the simulated trainer.

## 4. Behaviours to test

- Every field skipped or read at the right place, for the smallest and the fullest message.
- A moment in two parts; a part that is cut off; a machine that never ends a moment.
- No command is ever written, also when the machine offers a control point.
- A machine with both kinds of data opens as a bike.
