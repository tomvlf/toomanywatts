# Re-licensing Declaration

## Too Many Watts v1 code in Too Many Watts v2

I, **Tom Vanlerberghe** (`tomvlf`), am the sole copyright holder of the
[Too Many Watts v1](https://github.com/tomvlf/too-many-watts) repository, previously
distributed under **AGPL-3.0-only**.

Certain algorithms, protocols and design patterns from v1 were carried forward into
Too Many Watts v2 (this repository), which is distributed under **Apache-2.0**. These
include:

- **Coaching logic**: season planning, taper placement, recovery-week scheduling,
  target progression ceilings, hard-session spacing, and evidence-sufficiency gating
  in `src/lib/contexts/coaching/`.
- **Device protocol knowledge**: Bluetooth GATT service/characteristic usage patterns,
  FTMS control flow, and sensor data interpretation in
  `src/lib/contexts/devices/`.

To the extent that any expression from my v1 code remains in v2, I hereby declare that
those portions are **also licensed under Apache-2.0**, effective from the date of this
declaration. You may choose either license (AGPL-3.0-only or Apache-2.0) for those
portions; the Apache-2.0 option applies to the v2 repository as a whole.

This declaration does not apply to third-party code that v1 included under its own
licenses (see that repository's own notices). It applies only to code I authored.

The device codec files (`ftms.ts`, `gatt-sensors.ts`, `fec.ts`) and the reconnect policy
(`reconnector.ts`) have been **clean-room rewritten from public specifications** and do
not contain expression from v1; this declaration covers the coaching and architectural
patterns listed above.

---

**Tom Vanlerberghe**
Date: 2026-12-29
Repository: https://github.com/tomvlf/toomanywatts

