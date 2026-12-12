# Third-party sources

Code ported (rewritten in TypeScript, not imported) into Too Many Watts. Upstream licenses apply to the ported logic.

| Source                                                                          | Commit                                     | Path                                | What was taken                                                                                           | Used in                                                   |
| ------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [cagnulein/qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift) (GPL-3.0) | `d4a43ffccdb2069373fa2875ed6dd6339615ee8f` | `src/devices/fakebike/fakebike.cpp` | Emulated bike: ERG holds the requested power, speed derived from power by a steady-state physics model   | `src/lib/contexts/devices/domain/simulator.ts`            |
| [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) (v1)          | `9bf6f11137225389d60159fcc7fff9e82bbe52e3` | `src/ble/reconnector.js`            | Reconnect policy: immediate first attempt, delays 1/2/5/10/30 s with the last repeating, close semantics | `src/lib/contexts/devices/domain/services/reconnector.ts` |
