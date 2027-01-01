# Trainer control: clean-room behaviour specification

|          |                                                                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Purpose  | Behaviour specification for controlling and reading smart trainers and treadmills (Bluetooth FTMS, ANT+ FE-C over BLE) and for a simulated ERG trainer, for Too Many Watts (Apache-2.0). Implementers build from this document and the app's port interfaces only. |
| Author   | clean-room spec agent (Claude), session 2026-12-16                                                                                                                                                                                                                 |
| Reviewer | owner (tvan), accepted 2026-12-16 with the decisions in section 6                                                                                                                                                                                                  |
| Date     | 2026-12-16                                                                                                                                                                                                                                                         |
| Status   | Sections 2 and 4 complete. **Section 3 (FE-C over BLE) is blocked**: its sources could not be obtained lawfully inside the clean room (see 3.1).                                                                                                                   |

## 1. Clean-room statement and sources

### 1.1 What the author read

Only the documents listed in 1.2, fetched from the publisher's own servers, with two exceptions: [S8] is a CC BY 4.0 open-access journal article, and [S9] is the authors' own copy hosted by their university.

### 1.2 What the author did not read

- No source code of any project: not qdomyos-zwift, GoldenCheetah, Zwift clones, Wahoo SDK samples, npm or PyPI BLE or trainer libraries, GitHub code search, gists or StackOverflow answers. Search-engine result lists showed the names of some such projects. None was opened.
- No file in the Too Many Watts repository.
- No unofficial copy of a login-gated document. An attempt to open a third-party mirror of the ANT+ FE profile was blocked before any content was received, and was not retried by other means.
- The original Martin et al. (1998) article was **not** read (see 4.1). The model in Section 4 comes from two later peer-reviewed papers that restate it, [S8] and [S9].

### 1.3 Sources

| Id  | Citation                                                                                                                                                                                                                                                                                                                                                                                          | URL                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | Bluetooth SIG, _Fitness Machine Service_, Service Specification v1.0.1, revision date 2024-10-01 (v1.0 adopted 2017-02-14, plus errata 9555, 10187, 10194, 16264, 16265, 18751, 18972, 22596, 23316).                                                                                                                                                                                             | https://files.bluetooth.com/download/ftms_v1-0-1 (index page: https://www.bluetooth.com/specifications/specs/fitness-machine-service-1-0/)                                                       |
| S2  | Bluetooth SIG, _Fitness Machine Profile_, Profile Specification v1.0.1, revision date 2024-10-01.                                                                                                                                                                                                                                                                                                 | https://files.bluetooth.com/download/ftmp_v1-0-1                                                                                                                                                 |
| S3  | Bluetooth SIG, _GATT Specification Supplement_, version date 2026-09-09.                                                                                                                                                                                                                                                                                                                          | https://btprodspecificationrefs.blob.core.windows.net/gatt-specification-supplement/GATT_Specification_Supplement.pdf                                                                            |
| S4  | Bluetooth SIG, _Assigned Numbers_, version date 2026-12-09, and the machine-readable assigned-numbers repository (`characteristic_uuids.yaml`, `service_uuids.yaml`, `descriptors.yaml`).                                                                                                                                                                                                         | https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Assigned_Numbers/out/en/Assigned_Numbers.pdf ; https://bitbucket.org/bluetooth-SIG/public/src/main/assigned_numbers/uuids/ |
| S5  | Bluetooth SIG, _Bluetooth Core Specification_ v6.0, Vol 3 Part B (SDP), §2.5.1 "UUID".                                                                                                                                                                                                                                                                                                            | https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/Core-60/out/en/host/service-discovery-protocol--sdp--specification.html                                                    |
| S6  | Bluetooth SIG, _Supplement to the Bluetooth Core Specification_ (CSS) v12, Part B "Common Profile and Service Error Codes", §2.1 to §2.3 (table of contents headings only).                                                                                                                                                                                                                       | https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/CSS_v12/out/en/index-en.html                                                                                               |
| S7  | Garmin, "Tacx Trainer Communication" developer overview page, and Garmin "ANT Program Downloads" page (ANT+ Adopter Agreement text and program notice).                                                                                                                                                                                                                                           | https://developer.garmin.com/tacx-trainer/overview ; https://developer.garmin.com/ant-program/downloads/                                                                                         |
| S8  | Forte, P., Marinho, D. A., Barbosa, T. M., Morouço, P., Morais, J. E. (2020). "Estimation of an elite road cyclist performance in different positions based on numerical simulations and analytical procedures." _Frontiers in Bioengineering and Biotechnology_ 8:538. doi:10.3389/fbioe.2020.00538. CC BY 4.0. Eqs. 7 to 13 restate Martin et al. (1998).                                       | https://www.frontiersin.org/journals/bioengineering-and-biotechnology/articles/10.3389/fbioe.2020.00538                                                                                          |
| S9  | Dahmen, T., Byshko, R., Saupe, D., Röder, M., Mantler, S. "Validation of a model and a simulator for road cycling on real tracks." authors' copy hosted by the University of Konstanz (file DaBySa11; the PDF text read gives no journal, volume or year, so peer-review status is per the owner's check). §1.1, Eqs. (1) to (5) and Table 1 restate Martin et al. (1998) as their reference [2]. | https://www.uni-konstanz.de/mmsp/pubsys/publishedFiles/DaBySa11.pdf                                                                                                                              |
| S10 | Martin, J.C., Milliken, D.L., Cobb, J.E., McFadden, K.L., Coggan, A.R. (1998). "Validation of a mathematical model for road cycling power." _Journal of Applied Biomechanics_ 14(3):276–291. doi:10.1123/jab.14.3.276. **Cited through S8 and S9. Not read directly** (publisher page returned 403; the institutional repository refused automated access).                                       | https://doi.org/10.1123/jab.14.3.276                                                                                                                                                             |

> Licence note for the owner: S1 to S3 carry the Bluetooth SIG notice that use of the specification by non-members is prohibited (S1, p. 3). Bluetooth SIG Adopter membership is free. The owner should confirm the project's standing before release.

### 1.4 Conventions used in this document

- "Client" means the app. "Server" or "machine" means the trainer or treadmill.
- All FTMS multi-octet fields are little-endian, least significant octet first (S1 §1.7). Fields appear in the order of the table rows: the topmost field holds the least significant octet (S1 §3.2).
- A value of type `uint16` with resolution 0.01 is decoded as raw × 0.01. Signed types are two's complement.
- "Not specified by the public sources" means none of S1 to S10 states the fact. Implementers must not invent a value. They escalate to the owner.
- Statements marked **[owner rule]** are product requirements set by the app owner, not facts from a standard. Statements marked **[derived]** follow by arithmetic or logic from the cited facts and cite those facts.

---

## 2. Fitness Machine Service (indoor bike and treadmill)

### 2.1 UUIDs

16-bit UUIDs expand to 128 bits as `0000XXXX-0000-1000-8000-00805F9B34FB`, because the Bluetooth_Base_UUID is 00000000-0000-1000-8000-00805F9B34FB and the full value is the 16-bit value × 2^96 + Bluetooth_Base_UUID (S5 §2.5.1).

| Item                                           | 16-bit UUID | Properties (S1 Table 4.1)           | Requirement (S1 Table 4.1)                           | Source of UUID          |
| ---------------------------------------------- | ----------- | ----------------------------------- | ---------------------------------------------------- | ----------------------- |
| Fitness Machine Service                        | 0x1826      | primary service recommended (S1 §2) |                                                      | S4                      |
| Fitness Machine Feature                        | 0x2ACC      | Read (Indicate if C.7 applies)      | M                                                    | S4                      |
| Treadmill Data                                 | 0x2ACD      | Notify                              | O                                                    | S4                      |
| Indoor Bike Data                               | 0x2AD2      | Notify                              | O                                                    | S4                      |
| Training Status                                | 0x2AD3      | Read, Notify                        | O                                                    | S4                      |
| Supported Speed Range                          | 0x2AD4      | Read                                | Mandatory if Speed Target Setting is supported       | S4                      |
| Supported Inclination Range                    | 0x2AD5      | Read                                | Mandatory if Inclination Target Setting is supported | S4                      |
| Supported Resistance Level Range               | 0x2AD6      | Read                                | Mandatory if Resistance Target Setting is supported  | S4                      |
| Supported Heart Rate Range                     | 0x2AD7      | Read                                | Mandatory if Heart Rate Target Setting is supported  | S4                      |
| Supported Power Range                          | 0x2AD8      | Read                                | Mandatory if Power Target Setting is supported       | S4                      |
| Fitness Machine Control Point                  | 0x2AD9      | Write, Indicate                     | O                                                    | S4                      |
| Fitness Machine Status                         | 0x2ADA      | Notify                              | Mandatory if the Control Point is supported          | S4                      |
| Client Characteristic Configuration descriptor | 0x2902      |                                     |                                                      | S4 (`descriptors.yaml`) |

Only one instance of each characteristic is permitted in the service (S1 §4).

Related services named in the task (UUIDs only, S4): Heart Rate service 0x180D with Heart Rate Measurement 0x2A37. Cycling Power service 0x1818 with Cycling Power Measurement 0x2A63, Cycling Power Feature 0x2A65 and Cycling Power Control Point 0x2A66. These services are not specified further here.

### 2.2 Advertising (machine type detection)

The Service Data AD Type for FTMS carries the FTMS UUID (uint16), a Flags uint8 and a Fitness Machine Type uint16 (S1 Table 3.1). Flags bit 0 = "Fitness Machine Available" (S1 Table 3.2). Fitness Machine Type bits (S1 Table 3.3): bit 0 Treadmill, 1 Cross Trainer, 2 Step Climber, 3 Stair Climber, 4 Rower, 5 Indoor Bike, 6 to 15 reserved.

Web Bluetooth may not expose this advertising data before connection. That is a platform question and not specified by the public sources. The definitive capability check is the Fitness Machine Feature characteristic (2.3).

### 2.3 Fitness Machine Feature (0x2ACC)

Value: two 32-bit little-endian bit fields, Fitness Machine Features (octets 0 to 3), then Target Setting Features (octets 4 to 7) (S1 Table 4.2).

Fitness Machine Features bits (S1 Table 4.3): 0 Average Speed, 1 Cadence, 2 Total Distance, 3 Inclination, 4 Elevation Gain, 5 Pace, 6 Step Count, 7 Resistance Level, 8 Stride Count, 9 Expended Energy, 10 Heart Rate Measurement, 11 Metabolic Equivalent, 12 Elapsed Time, 13 Remaining Time, 14 Power Measurement, 15 Force on Belt and Power Output, 16 User Data Retention, 17 to 31 reserved.

Target Setting Features bits (S1 Table 4.4): 0 Speed Target Setting, 1 Inclination Target Setting, 2 Resistance Target Setting, 3 Power Target Setting, 4 Heart Rate Target Setting, 5 Targeted Expended Energy Configuration, 6 Targeted Step Number Configuration, 7 Targeted Stride Number Configuration, 8 Targeted Distance Configuration, 9 Targeted Training Time Configuration, 10 Two HR Zones, 11 Three HR Zones, 12 Five HR Zones, 13 Indoor Bike Simulation Parameters, 14 Wheel Circumference Configuration, 15 Spin Down Control, 16 Targeted Cadence Configuration, 17 to 31 reserved.

Client behaviour:

- The client shall read this characteristic on every connection, or enable its indications if the machine supports them (S2 §4.4.1).
- Non-zero reserved bits are ignored (S2 §4.4.1).
- A feature bit of 0 means the client need not expect that value (S2 §4.4.1). **[owner rule]** The app shows `--` for an unsupported metric and never 0.

### 2.4 Indoor Bike Data (0x2AD2)

Notified, typically once per second while connected. The client cannot configure the interval (S1 §4.9.1). The client shall enable notifications through the CCCD (S2 §4.4.7).

**Flags** (uint16, always present, S1 Table 4.10, S3 Table 3.232):

| Bit      | Meaning                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| 0        | More Data. **0 = Instantaneous Speed present; 1 = Instantaneous Speed absent** (inverted sense, S1 Table 4.10) |
| 1        | Average Speed present                                                                                          |
| 2        | Instantaneous Cadence present                                                                                  |
| 3        | Average Cadence present                                                                                        |
| 4        | Total Distance present                                                                                         |
| 5        | Resistance Level present                                                                                       |
| 6        | Instantaneous Power present                                                                                    |
| 7        | Average Power present                                                                                          |
| 8        | Expended Energy present (three fields: Total Energy, Energy per Hour, Energy per Minute)                       |
| 9        | Heart Rate present                                                                                             |
| 10       | Metabolic Equivalent present                                                                                   |
| 11       | Elapsed Time present                                                                                           |
| 12       | Remaining Time present                                                                                         |
| 13 to 15 | Reserved                                                                                                       |

**Fields in transmission order** after the flags (S3 Table 3.231, S1 §4.9.1.x):

| #   | Field                 | Present when  | Type               | Octets | Unit and resolution           | "Data Not Available" value |
| --- | --------------------- | ------------- | ------------------ | ------ | ----------------------------- | -------------------------- |
| 1   | Instantaneous Speed   | bit 0 = **0** | uint16             | 2      | km/h, 0.01                    | none defined               |
| 2   | Average Speed         | bit 1 = 1     | uint16             | 2      | km/h, 0.01                    | none defined               |
| 3   | Instantaneous Cadence | bit 2 = 1     | uint16             | 2      | rpm, 0.5 (binary exponent −1) | none defined               |
| 4   | Average Cadence       | bit 3 = 1     | uint16             | 2      | rpm, 0.5                      | none defined               |
| 5   | Total Distance        | bit 4 = 1     | uint24             | 3      | metre, 1                      | none defined               |
| 6   | Resistance Level      | bit 5 = 1     | uint8 (see note R) | 1      | unitless (see note R)         | none defined               |
| 7   | Instantaneous Power   | bit 6 = 1     | sint16             | 2      | watt, 1                       | none defined               |
| 8   | Average Power         | bit 7 = 1     | sint16             | 2      | watt, 1                       | none defined               |
| 9   | Total Energy          | bit 8 = 1     | uint16             | 2      | kcal, 1                       | 0xFFFF (S1 §4.9.1.10)      |
| 10  | Energy per Hour       | bit 8 = 1     | uint16             | 2      | kcal, 1                       | 0xFFFF (S1 §4.9.1.11)      |
| 11  | Energy per Minute     | bit 8 = 1     | uint8              | 1      | kcal, 1                       | 0xFF (S1 §4.9.1.12)        |
| 12  | Heart Rate            | bit 9 = 1     | uint8              | 1      | bpm, 1                        | none defined               |
| 13  | Metabolic Equivalent  | bit 10 = 1    | uint8              | 1      | MET, 0.1                      | none defined               |
| 14  | Elapsed Time          | bit 11 = 1    | uint16             | 2      | second, 1                     | none defined               |
| 15  | Remaining Time        | bit 12 = 1    | uint16             | 2      | second, 1                     | none defined               |

Semantics (S1 §4.9.1.x): speed and cadence are "of the user". Averages run since the start of the training session. Total Distance and the energies run since the session started. Elapsed Time is relative to the session start (S1 §4.2) and is not a timestamp (S1 §4.18).

**Note R (resistance level encoding, unresolved).** S3 (2026-09-09) gives the Indoor Bike Data Resistance Level as `uint8`, one octet, "Represented values: M = 1, d = 1, b = 0" and "Unit is 1". Those two statements disagree: d = 1 would mean a step of 10. S1 Table 4.15 gives the Set Target Resistance Level parameter as "UINT8, unitless with a resolution of 0.1". S1 Table 4.26 gives the Target Resistance Level Changed status parameter as "SINT16, unitless with a resolution of 0.1". S3 Table 3.357 gives the Supported Resistance Level Range fields as uint8 with the same M/d/b as the data field. The public sources therefore do not settle the resolution, and earlier revisions may have used a two-octet field. That revision history is not in the sources read. Required behaviour:

- Decode the field as one octet, per S3, so later fields stay aligned.
- Expose the resistance level as a raw device-relative number. Compare it only with values from the same machine's Supported Resistance Level Range, which uses the same encoding (S3 Table 3.357).
- Do not convert it to a percentage or a physical unit.
- **Owner decision needed** on which width to accept when the notification length only fits a two-octet field (see 2.4.2).

#### 2.4.1 More Data and multi-notification Data Records

- A Data Record is all the data sampled at one time. If it exceeds ATT_MTU it is split across notifications (S1 §4.1, §4.19).
- Every notification except the last has More Data = 1. The last has More Data = 0 (S1 §4.19, Appendix A.1.2).
- Instantaneous Speed is carried only in the notification with More Data = 0 (S1 §4.9.1.2).
- The client shall handle records sent in one or several notifications (S2 §4.4.7).
- **[derived]** The client merges fields from consecutive notifications into one record and closes the record on the notification with More Data = 0. The record's speed comes from that last notification.
- **[derived from S1 §4.18]** The server discards a partially sent record on link loss. The client therefore discards any unclosed partial record when the link drops.
- What a client should do when a record never closes (for example, More Data = 1 repeats indefinitely) is not specified by the public sources. **[owner rule, proposed]** Close an open record when the next notification starts a field already present in it, or after 2 s, and mark the fields it lacks as null.

#### 2.4.2 Robustness rules (S2 §4.4.7)

- Non-zero reserved flag bits (13 to 15) are ignored, together with "any additional data that the packet contains". Decoding continues as if those bits were zero.
- Octets beyond the last field the flags describe are ignored.
- The client shall tolerate "Data Not Available" special values and keep working.
- **[derived]** If a notification is shorter than its flags require, the fields that do not fit cannot be decoded. The client yields null for each of them and reports a malformed-frame diagnostic. It never reads past the end of the buffer.

### 2.5 Treadmill Data (0x2ACD)

Notified, typically once per second (S1 §4.4.1). The client shall enable notifications (S2 §4.4.2).

**Flags** (uint16, S1 Table 4.5, S3 Table 3.388): bit 0 More Data (0 = Instantaneous Speed present), 1 Average Speed, 2 Total Distance, 3 Inclination and Ramp Angle Setting, 4 Elevation Gain (two fields), 5 Instantaneous Pace, 6 Average Pace, 7 Expended Energy (three fields), 8 Heart Rate, 9 Metabolic Equivalent, 10 Elapsed Time, 11 Remaining Time, 12 Force on Belt and Power Output (two fields), 13 to 15 reserved.

**Fields in order** (S3 Table 3.387; special values from S1 §4.4.1.x):

| #   | Field                               | Present when  | Type   | Octets | Unit and resolution                        | Not-available value |
| --- | ----------------------------------- | ------------- | ------ | ------ | ------------------------------------------ | ------------------- |
| 1   | Instantaneous Speed (belt)          | bit 0 = **0** | uint16 | 2      | km/h, 0.01                                 | none                |
| 2   | Average Speed                       | bit 1         | uint16 | 2      | km/h, 0.01                                 | none                |
| 3   | Total Distance                      | bit 2         | uint24 | 3      | metre, 1                                   | none                |
| 4   | Inclination                         | bit 3         | sint16 | 2      | percent, 0.1; positive = uphill            | 0x7FFF              |
| 5   | Ramp Angle Setting                  | bit 3         | sint16 | 2      | degree, 0.1                                | 0x7FFF              |
| 6   | Positive Elevation Gain             | bit 4         | uint16 | 2      | metre, 0.1                                 | none                |
| 7   | Negative Elevation Gain             | bit 4         | uint16 | 2      | metre, 0.1                                 | none                |
| 8   | Instantaneous Pace (time per 500 m) | bit 5         | uint16 | 2      | second, 1                                  | none                |
| 9   | Average Pace (time per 500 m)       | bit 6         | uint16 | 2      | second, 1                                  | none                |
| 10  | Total Energy                        | bit 7         | uint16 | 2      | kcal                                       | 0xFFFF              |
| 11  | Energy per Hour                     | bit 7         | uint16 | 2      | kcal                                       | 0xFFFF              |
| 12  | Energy per Minute                   | bit 7         | uint8  | 1      | kcal                                       | 0xFF (see note)     |
| 13  | Heart Rate                          | bit 8         | uint8  | 1      | bpm                                        | none                |
| 14  | Metabolic Equivalent                | bit 9         | uint8  | 1      | MET (S3 gives no resolution for treadmill) | none                |
| 15  | Elapsed Time                        | bit 10        | uint16 | 2      | second                                     | none                |
| 16  | Remaining Time                      | bit 11        | uint16 | 2      | second                                     | none                |
| 17  | Force on Belt                       | bit 12        | sint16 | 2      | newton; positive = user accelerating belt  | 0x7FFF              |
| 18  | Power Output                        | bit 12        | sint16 | 2      | watt; positive = user accelerating belt    | 0x7FFF              |

Notes:

- S1 §4.4.1.12 writes the Energy per Minute special value as "0xFF (i.e., decimal value of 257 in UINT16 format)". That is an editorial error. The field is uint8 (S3) and 0xFF is 255, as S1 §4.9.1.12 states for the bike.
- The Metabolic Equivalent resolution for treadmill is 0.1 in the bike table (S3 Table 3.231) but not stated in the treadmill table (S3 Table 3.387). **[owner decision]** Use 0.1 for both.
- The More Data, multi-notification and robustness rules of 2.4.1 and 2.4.2 apply unchanged (S1 §4.4.1.2, §4.19; S2 §4.4.2).

### 2.6 Supported range characteristics

All are read-only (S1 §4.11 to §4.15). The client should read the relevant one before setting a target (S2 §4.4.9 to §4.4.13).

| Characteristic                          | Field 1                           | Field 2                           | Field 3                                       | Source         |
| --------------------------------------- | --------------------------------- | --------------------------------- | --------------------------------------------- | -------------- |
| Supported Speed Range 0x2AD4            | Minimum Speed uint16, km/h 0.01   | Maximum Speed uint16, km/h 0.01   | Minimum Increment uint16, km/h 0.01           | S3 Table 3.358 |
| Supported Inclination Range 0x2AD5      | Minimum Inclination sint16, % 0.1 | Maximum Inclination sint16, % 0.1 | Minimum Increment uint16, % 0.1               | S3 Table 3.354 |
| Supported Resistance Level Range 0x2AD6 | Minimum uint8                     | Maximum uint8                     | Minimum Increment uint8 (encoding per note R) | S3 Table 3.357 |
| Supported Power Range 0x2AD8            | Minimum Power sint16, W           | Maximum Power sint16, W           | Minimum Increment uint16, W                   | S3 Table 3.356 |

The power range gives the machine's extreme values. It "is not related to, for example, the current speed of the Server" (S1 §4.14). The client must not read it as the power achievable at the current cadence.

### 2.7 Fitness Machine Control Point (0x2AD9)

**Format** (S1 Table 4.14): Op Code uint8, then a 0 to 18 octet parameter. The client writes with GATT Write Characteristic Value, a write with response (S1 §4.16.1).

**Op codes** (S1 Table 4.15):

| Op                         | Procedure                               | Parameter                                                                                        | Gated by Target Setting bit |
| -------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- |
| 0x00                       | Request Control                         | none                                                                                             | mandatory                   |
| 0x01                       | Reset                                   | none                                                                                             | mandatory                   |
| 0x02                       | Set Target Speed                        | uint16, km/h, 0.01                                                                               | bit 0                       |
| 0x03                       | Set Target Inclination                  | sint16, %, 0.1 (positive = uphill)                                                               | bit 1                       |
| 0x04                       | Set Target Resistance Level             | uint8, unitless, "resolution 0.1" (see note R)                                                   | bit 2                       |
| 0x05                       | Set Target Power                        | sint16, W, 1                                                                                     | bit 3                       |
| 0x06                       | Set Target Heart Rate                   | uint8, bpm, 1                                                                                    | bit 4                       |
| 0x07                       | Start or Resume                         | none                                                                                             | mandatory                   |
| 0x08                       | Stop or Pause                           | uint8 Control Information: 0x01 Stop, 0x02 Pause; 0x00 and 0x03 to 0xFF reserved (S1 Table 4.16) | mandatory                   |
| 0x09                       | Set Targeted Expended Energy            | uint16, kcal                                                                                     | bit 5                       |
| 0x0A                       | Set Targeted Number of Steps            | uint16                                                                                           | bit 6                       |
| 0x0B                       | Set Targeted Number of Strides          | uint16                                                                                           | bit 7                       |
| 0x0C                       | Set Targeted Distance                   | uint24, m                                                                                        | bit 8                       |
| 0x0D                       | Set Targeted Training Time              | uint16, s                                                                                        | bit 9                       |
| 0x0E / 0x0F / 0x10         | Set Targeted Time in 2 / 3 / 5 HR zones | 2 / 3 / 5 × uint16, s                                                                            | bits 10 / 11 / 12           |
| 0x11                       | Set Indoor Bike Simulation Parameters   | see below                                                                                        | bit 13                      |
| 0x12                       | Set Wheel Circumference                 | uint16, mm, 0.1                                                                                  | bit 14                      |
| 0x13                       | Spin Down Control                       | uint8: 0x01 Start, 0x02 Ignore (S1 Table 4.21)                                                   | bit 15                      |
| 0x14                       | Set Targeted Cadence                    | uint16, rpm, 0.5                                                                                 | bit 16                      |
| 0x15 to 0x7F, 0x81 to 0xFF | reserved                                |                                                                                                  |                             |
| 0x80                       | Response Code (server to client only)   |                                                                                                  |                             |

S1 Table 4.15 does not repeat the op code values next to every row. The values above follow the table's row order 0x00 to 0x14, and they match the status op codes in S1 Table 4.26, which are offset where expected. S2 Table 4.5 lists the procedures in the same order.

**Set Indoor Bike Simulation Parameters (0x11) parameter**: 6 octets in this order (S1 Table 4.20):

| Field                                   | Type   | Unit              | Resolution |
| --------------------------------------- | ------ | ----------------- | ---------- |
| Wind Speed                              | sint16 | m/s               | 0.001      |
| Grade                                   | sint16 | percent           | 0.01       |
| Crr (coefficient of rolling resistance) | uint8  | unitless          | 0.0001     |
| Cw (wind resistance coefficient)        | uint8  | "unitless" per S1 | 0.01       |

The public sources leave these points open:

- the sign convention of Wind Speed (whether positive means headwind)
- whether Grade is rise over run or rise over path length
- the physical definition of Cw (S1 calls it unitless and gives no formula)
- how the server turns these parameters into resistance (S1 §4.16.2.18 says only that the server "shall use the parameters values … as the new simulation parameters").

**[owner rule]** The app sends Wind Speed = 0 unless the owner defines a convention. It sends Crr and Cw only from user-visible settings. It never claims a physical meaning for Cw beyond "the trainer's wind resistance coefficient, 0.01 steps".

**Response indication** (S1 Table 4.23): octet 0 = 0x80, octet 1 = the request op code, octet 2 = the result code, then an optional response parameter of 0 to 17 octets. The response parameter is present only for a successful Spin Down: Target Speed Low uint16 then Target Speed High uint16, both km/h 0.01 (S1 Table 4.22).

**Result codes** (S1 Table 4.24): 0x01 Success, 0x02 Op Code Not Supported, 0x03 Invalid Parameter (badly formatted or outside the supported range), 0x04 Operation Failed, 0x05 Control Not Permitted. 0x00 and 0x06 to 0xFF are reserved.

**ATT-level errors** returned to the write itself, with no indication (S1 §4.16.3; values from S6 Part B §2.2 and §2.3):

- 0xFE "Procedure Already In Progress": a write arrived while a previous procedure was still running.
- 0xFD "Client Characteristic Configuration Descriptor Improperly Configured": indications on the control point are not enabled.
  A write that fails with an ATT error does not start a procedure and is not queued (S1 §4.16.4).

#### 2.7.1 Client procedure rules

1. **Enable indications first.** Before any control point procedure, the client shall write the control point's CCCD to enable indications (S2 §4.4.14). Otherwise the server rejects writes with ATT error 0xFD (S1 §4.16.3).
2. **Request control.** Before any other procedure the client performs Request Control (0x00) and waits for `80 00 01` (S2 §4.4.14; S1 §4.16.2). Every procedure from Reset to Set Targeted Cadence requires control permission (S1 §4.16.2). Without it the server answers result 0x05.
3. **Control lifetime.** Permission lasts until any of these happens (S1 §4.16.2.1; S2 §4.4.14.2.1):
   - the link disconnects
   - a Fitness Machine Status notification 0xFF "Control Permission Lost" arrives
   - the client issues Reset (0x01).
     **[derived]** After a Reset, or after a Control Permission Lost notification, the client must Request Control again before it sends any other procedure.
4. **One procedure at a time.** A procedure starts when the server sends the Write Response. It ends when the client confirms the 0x80 indication (S2 §4.4.14). **[derived from S1 §4.16.3 and Appendix A.2.2]** The client serialises control point writes: it does not write again until the previous indication arrives or the procedure times out.
5. **Timeout.** The client starts a 30 s timer when it receives the Write Response, and stops it when an indication with op code 0x80 arrives. On expiry the procedure has failed. The same applies on link loss. After a timeout the client shall start no new procedure on that link, and it should disconnect and reconnect (S2 §4.4.14.3; the 30 s ATT transaction timeout is from Core Vol 2 Part F §3.3.3 as cited by S2).
6. **Ranges.** The client should read the matching Supported Range before setting a target (S2 §4.4.9 to §4.4.12). An out-of-range parameter yields 0x03 Invalid Parameter (S1 §4.16.2.22). **[owner rule]** The client clamps targets into [min, max], rounds them to a multiple of Minimum Increment from min, and reports the clamping to the user. If no range is readable, it sends the value and surfaces any 0x03.
7. **Feature gating.** The client sends an op code only when its Target Setting Feature bit is set (S1 Table 4.15, conditions C.1 to C.15). If it sends one anyway, 0x02 Op Code Not Supported is reported as unsupported, never as success.
8. **Superseding.** A new op code that contradicts an earlier one, such as setting power while simulation is active, "should" abort the earlier operation on the server (S1 §4.16.2.22). The client must not assume the earlier mode is still active.
9. **Tolerance.** The client continues working after codes 0x02 to 0x05 and after ATT errors 0xFE and 0xFD (S2 §4.7).
10. **Reporting.** **[owner rule, from AGENTS constraint 4]** Every result other than 0x01 is surfaced as a failure with the op code and result code. A target is shown as "applied" only after `80 <op> 01` arrives.

#### 2.7.2 Start sequence

Connection setup:

1. Discover service 0x1826.
2. Read Fitness Machine Feature (S2 §4.4.1).
3. Read the supported ranges that apply (S2 §4.4.9 to §4.4.12).
4. Enable notifications on Indoor Bike Data or Treadmill Data (S2 §4.4.7, §4.4.2). Enable them on Fitness Machine Status (S2 §4.4.15, "should") and Training Status (S2 §4.4.8, "should").
5. Enable indications on the Control Point (S2 §4.4.14).

Taking control: 6. Write `00` (Request Control). Wait for `80 00 01`. Any other result, or a timeout, stops the sequence and is reported.

Indoor bike only: 7. Write `07` (Start or Resume). Wait for the indication. `80 07 01` is success. `80 07 04` (Operation Failed) is the specified response when the machine is already started (S1 §4.16.2.22). **[owner rule]** Report Operation Failed. Do not treat it as success. Continue only if a Fitness Machine Status or Training Status notification shows the session is running. 8. Write the target, for example `05` + power. Wait for `80 05 01`.

Treadmill: 9. **[owner rule, safety]** The app **never** sends Start or Resume (0x07) to a treadmill on its own initiative, and never sends any procedure that sets belt speed while the belt is stopped. The user starts belt motion on the machine. FTMS allows a session to begin when "the user … presses the start button on the UI of the Server" (S1 §4.2), and the machine reports this with Fitness Machine Status 0x04 "Started or Resumed by the User" (S1 Table 4.26). The app may set speed or incline targets only after it has seen that status, or a Treadmill Data Instantaneous Speed > 0, in the current session. Every treadmill speed or incline change starts from an explicit user action in the app. This rule is not from the standard. It is a product safety requirement.

Whether Start or Resume is required before Set Target Power is accepted is not specified by the public sources. The order above follows S2 §4.4.14: request control first, then the procedures.

Stop: write `08 01` (Stop) or `08 02` (Pause). Wait for `80 08 01`. If the machine is already stopped the specified result is 0x04 (S1 §4.16.2.22). Reset (`01`) restores default targets and zeroes the time fields where supported. It sets Training Status to Idle (0x01) (S1 §4.16.2.2) and ends control permission (S1 §4.16.2.1).

**Spin down** (S1 §4.16.2.20, Appendix 3; S2 §4.4.14.2.20): write `13 01`. On success the response carries the low and high target speeds. The machine then sends status 0x14 with the values Spin Down Requested (0x01), Success (0x02), Error (0x03) and Stop Pedaling (0x04) (S1 Table 4.27). Appendix A.3.1 mentions a spin-down time in ms with Success, but S1 Table 4.26 and Table 4.27 define no such parameter. Its format is not specified by the public sources.

### 2.8 Fitness Machine Status (0x2ADA)

Format: Op Code uint8, then a parameter whose format depends on the op code (S1 Table 4.25). The machine notifies within about a second of a change (S1 §4.17.1). It notifies when the user changes something on the machine, and it notifies _other_ clients when one client changes something. A client that loses control receives 0xFF (S1 §4.17.1).

| Op                 | Meaning                                     | Parameter (S1 Table 4.26)                         |
| ------------------ | ------------------------------------------- | ------------------------------------------------- |
| 0x01               | Reset                                       | none                                              |
| 0x02               | Stopped or Paused by the User               | uint8 Control Information (0x01 Stop, 0x02 Pause) |
| 0x03               | Stopped by Safety Key                       | none                                              |
| 0x04               | Started or Resumed by the User              | none                                              |
| 0x05               | Target Speed Changed                        | uint16 km/h 0.01                                  |
| 0x06               | Target Incline Changed                      | sint16 % 0.1                                      |
| 0x07               | Target Resistance Level Changed             | "SINT16, unitless, resolution 0.1" (see note R)   |
| 0x08               | Target Power Changed                        | sint16 W                                          |
| 0x09               | Target Heart Rate Changed                   | uint8 bpm                                         |
| 0x0A               | Targeted Expended Energy Changed            | uint16 kcal                                       |
| 0x0B               | Targeted Number of Steps Changed            | uint16                                            |
| 0x0C               | Targeted Number of Strides Changed          | uint16                                            |
| 0x0D               | Targeted Distance Changed                   | uint24 m                                          |
| 0x0E               | Targeted Training Time Changed              | uint16 s                                          |
| 0x0F / 0x10 / 0x11 | Targeted time in 2 / 3 / 5 HR zones changed | arrays as in 2.7                                  |
| 0x12               | Indoor Bike Simulation Parameters Changed   | 6-octet array as in 2.7                           |
| 0x13               | Wheel Circumference Changed                 | uint16 mm 0.1                                     |
| 0x14               | Spin Down Status                            | uint8 (S1 Table 4.27)                             |
| 0x15               | Targeted Cadence Changed                    | uint16 rpm 0.5                                    |
| 0x16 to 0xFE       | reserved                                    |                                                   |
| 0xFF               | Control Permission Lost                     | none                                              |

**[owner rule]** Status 0x03 (safety key) and 0x02 must be shown to the user straight away and must stop any app-driven target changes until the user acts. For 0x07, decode by length: two remaining octets mean sint16, one means uint8. This follows from note R. **Owner to confirm.** Unknown or reserved op codes are ignored without error.

### 2.9 Training Status (0x2AD3)

Flags uint8 (bit 0 String present, bit 1 Extended String present), Training Status uint8, optional UTF-8 string (S1 Tables 4.11 and 4.12). Values (S1 Table 4.13):

| Value        | Status                                 |
| ------------ | -------------------------------------- |
| 0x00         | Other                                  |
| 0x01         | Idle                                   |
| 0x02         | Warming Up                             |
| 0x03         | Low Intensity Interval                 |
| 0x04         | High Intensity Interval                |
| 0x05         | Recovery Interval                      |
| 0x06         | Isometric                              |
| 0x07         | Heart Rate Control                     |
| 0x08         | Fitness Test                           |
| 0x09         | Speed Outside of Control Region – Low  |
| 0x0A         | Speed Outside of Control Region – High |
| 0x0B         | Cool Down                              |
| 0x0C         | Watt Control                           |
| 0x0D         | Manual Mode (Quick Start)              |
| 0x0E         | Pre-Workout                            |
| 0x0F         | Post-Workout                           |
| 0x10 to 0xFF | reserved                               |

If Extended String is set, the client should use GATT Read Long to fetch the rest of the string (S2 §4.4.8). **[owner rule]** Statuses 0x09 and 0x0A are shown to the rider as "speed up" and "slow down" prompts in ERG mode.

### 2.10 Worked examples (computed from S1 and S3 by the author; hex, octets in transmission order)

| Purpose                                                                    | Bytes                     | Derivation                                                                                                    |
| -------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Request Control                                                            | `00`                      | S1 Table 4.15                                                                                                 |
| Success response to Request Control                                        | `80 00 01`                | S1 Table 4.23 and Table 4.24                                                                                  |
| Start or Resume                                                            | `07`                      |                                                                                                               |
| Set Target Power 200 W                                                     | `05 C8 00`                | 200 = 0x00C8, little-endian                                                                                   |
| Control Not Permitted response to power                                    | `80 05 05`                |                                                                                                               |
| Simulation: wind 0 m/s, grade +5.00 %, Crr 0.0040, Cw 0.51                 | `11 00 00 F4 01 28 33`    | 0; 500 = 0x01F4; 40 = 0x28; 51 = 0x33                                                                         |
| Simulation: wind 2.500 m/s, grade −2.50 %, Crr 0.0040, Cw 0.51             | `11 C4 09 06 FF 28 33`    | 2500 = 0x09C4; −250 = 0xFF06                                                                                  |
| Treadmill Set Target Speed 10.00 km/h                                      | `02 E8 03`                | 1000 = 0x03E8                                                                                                 |
| Treadmill Set Target Inclination −1.0 %                                    | `03 F6 FF`                | −10 = 0xFFF6                                                                                                  |
| Stop                                                                       | `08 01`                   | S1 Table 4.16                                                                                                 |
| Indoor Bike Data: 30.00 km/h, 90 rpm, 250 W                                | `44 00 B8 0B B4 00 FA 00` | flags 0x0044 (bits 2 and 6; bit 0 = 0 so speed present); 3000 = 0x0BB8; 90 / 0.5 = 180 = 0x00B4; 250 = 0x00FA |
| Indoor Bike Data, first part of a split record (More Data = 1, power only) | `41 00 FA 00`             | flags 0x0041: speed **absent**, power present                                                                 |
| Treadmill Data: 10.00 km/h, incline 1.5 %, ramp angle not available        | `08 00 E8 03 0F 00 FF 7F` | flags 0x0008; 1000; 15; 0x7FFF                                                                                |
| Supported Power Range 0 to 2000 W, step 1 W                                | `00 00 D0 07 01 00`       | 2000 = 0x07D0                                                                                                 |

### 2.11 Behaviours to test (FTMS)

1. An Indoor Bike Data frame whose flags omit bit 6 yields power = null, never 0.
2. `41 00 FA 00` decodes to power 250 W and speed = null, because More Data = 1 means speed is absent.
3. `44 00 B8 0B B4 00 FA 00` decodes to 30.00 km/h, 90.0 rpm and 250 W.
4. An odd cadence raw value, such as 181, decodes to 90.5 rpm and is not truncated.
5. Negative Instantaneous Power (sint16), for example octets `9C FF` (0xFF9C) = −100 W, decodes as −100 W, not 65436.
6. Total Distance is read as three octets. A frame with bits 4 and 6 set decodes power from the octets after the 3-octet distance.
7. Total Energy 0xFFFF, Energy per Hour 0xFFFF and Energy per Minute 0xFF decode to null, not to 65535 or 255.
8. Treadmill Inclination, Ramp Angle, Force on Belt or Power Output equal to 0x7FFF decode to null.
9. Reserved flag bits 13 to 15 set: the known fields still decode and the extra octets are ignored.
10. Trailing octets beyond the flagged fields are ignored and do not raise an error.
11. A frame shorter than its flags require: the fields that fit decode, the missing ones are null, a malformed-frame diagnostic is raised, and the decoder never reads out of bounds.
12. A split record (`More Data = 1` frame, then `More Data = 0` frame) merges into one sample. Speed comes from the final frame.
13. A disconnect between parts of a split record discards the partial record.
14. A control point write is not sent before the control point CCCD has indications enabled.
15. No procedure other than Request Control is sent before `80 00 01` is received.
16. A second control point write is not sent while a procedure is outstanding.
17. No indication within 30 s marks the procedure failed and blocks further procedures until reconnection.
18. `80 05 03` (Invalid Parameter) is reported as a failure and the displayed target is not marked applied.
19. A target above Supported Power Range maximum is clamped to the maximum and the clamp is reported.
20. Status `FF` (Control Permission Lost) marks control as lost. The next target change first re-sends Request Control.
21. After the client sends Reset, it re-requests control before any other procedure.
22. For a treadmill, the app never sends `07` and never sends `02` unless status 0x04 or belt speed > 0 has been seen in this session.
23. Status 0x03 (safety key) is surfaced to the user and pauses app-driven target changes.
24. A Set Target Power is never sent when Target Setting Features bit 3 is 0.
25. `80 07 04` after Start is reported as Operation Failed, not as started.
26. The simulation example parameters encode exactly to `11 00 00 F4 01 28 33` and `11 C4 09 06 FF 28 33`.

---

## 3. FE-C over BLE (Tacx/Garmin): BLOCKED

### 3.1 Why this section has no protocol content

- **Tacx FE-C-over-BLE document.** Garmin's public Tacx page lists "Tacx 'FEC over BLE' (Control)" as a supported connection type. It states that the detailed developer documentation must be requested ("To access the private Tacx Trainer Service protocol … make a request for the developer documentation") (S7, Tacx Trainer Communication page). No public version was found. The service and characteristic UUIDs, the write and notify roles, and whether a BLE payload carries the ANT sync, length and checksum octets are therefore **not specified by the public sources**.
- **ANT+ Fitness Equipment (FE-C) Device Profile and ANT Message Protocol and Usage.** These are offered only after accepting the ANT+ Adopter Agreement (S7, Downloads page: "By downloading any of the following documents, you accept our ANT+ Adopter Agreement"). The agreement includes "You agree to not distribute, transfer, or provide any part of the ANT+ Documents … to any person or entity other than employees of Your organization with a need to know" (S7). The same page states "The ANT+ membership program and ANT+ product certification programs … ended on June 30, 2025". The clean-room agent did not accept the agreement on the owner's behalf. Unofficial mirrors were not used.
- A candidate service UUID appeared in a search-engine summary of a community forum post. It does not come from an allowed source and is deliberately **not recorded** here.

### 3.2 What the owner must decide or obtain

1. Either obtain the Tacx FE-C-over-BLE document from Garmin (S7 request form), or drop FE-C-over-BLE in favour of FTMS. Most current Tacx trainers expose FTMS, which is out of scope for verification here.
2. If FE-C stays in scope, accept the ANT+ Adopter Agreement as the owner, and check whether restating its byte tables in an Apache-2.0 repository is compatible with the non-distribution clause quoted above. This document cannot be completed in public form until that is resolved.
3. Once the documents are lawfully held, a reader of those documents (not an implementer) extends this section with the items the task listed:
   - the BLE UUIDs and framing
   - pages 16, 25, 48, 49 and 51, byte by byte
   - rollover rules
   - invalid markers
   - trainer status bits
   - corrupt-frame detection
   - worked examples taken from the profile.

### 3.3 Behaviours to test (protocol-independent, carried over from AGENTS constraint 4)

1. Any FE-C field the profile marks as invalid or unknown decodes to null and is displayed as `--`.
2. A frame that fails the profile's integrity check is dropped and counted as a diagnostic. It never yields values.
3. Accumulating counters (power, event count, elapsed time, distance) are differenced across rollover so that a rollover never produces a negative or huge spike. The exact moduli await 3.2.
4. A control page (target power, resistance or track resistance) is shown as applied only after the trainer confirms it, by whatever mechanism the profile defines. Otherwise it is reported as unconfirmed.

---

## 4. Simulator power model and simulated ERG trainer

### 4.1 Source caveat

The original paper (S10) could not be read. The model below is taken from two peer-reviewed restatements:

- S8, Eqs. 7 to 13, which are explicitly attributed to Martin et al. (1998)
- S9, Eqs. (1) to (3) and Table 1, where parameters β0, β1 and η are marked "from [2]" (= Martin et al. 1998).

Where S8 and S9 differ, both values are given. **The owner should compare this section with S10 before sign-off.**

### 4.2 Model terms

The model balances power. The rider's pedal power, reduced by drivetrain efficiency, equals the sum of five resistive and inertial terms (S9 §1.1: "Ppot + Pair + Pbear + Proll + Pkin = η Pped"; S8 Eq. 13: P_TOT = (P_d + P_WB + P_RR + P_PE + P_KE) / E_c).

With v = ground speed (m/s), m = total mass of rider plus bike (kg), g = 9.81 m/s² (S9 Table 1):

| Term                       | Statement in the sources                                                                                                                                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aerodynamic drag           | Force ½ · ρ · c_d · A · v² (S9 Eq. 3); power P_d = F_d · v (S8 Eq. 7). S9 neglects ambient wind and spoke rotation drag in its implementation (S9 §1.1). How S10 treats wind and spoke drag is not specified by the sources read.                                                                                |
| Wheel-bearing friction     | Force β0 + β1 · v with β0 = 0.091 N and β1 = 0.0087 N·s/m, "from [2]" (S9 Table 1). Equivalently P_WB = v · (91 + 8.7 · v) · 10⁻³ W. S8 Eq. 8 prints "91 + 87v", which is inconsistent with S9 by a factor of 10. **[derived]** The S9 coefficients are used, because they give the same power formula with 8.7. |
| Rolling resistance         | Force μ · m · g (S9 Eq. 3); power P_RR = C_R · m · g · v (S8 Eq. 9). Neither source as read includes a cos(slope) factor.                                                                                                                                                                                        |
| Potential energy (gravity) | Force m · g · dh/dx, where x is distance travelled along the road (S9 Eq. 3). For a grade expressed as a percentage, dh/dx = grade/100 if dh/dx is read as rise over path length. FTMS does not state which definition its Grade uses (see 2.7).                                                                 |
| Kinetic energy change      | Force (m + I_w / r_w²) · dv/dt (S9 Eq. 3, effective inertial mass including wheel inertia); power P_KE = ½ · (m + I/r²) · (v_f² − v_i²) / (t_f − t_i) (S8 Eq. 11; S8's printed form is garbled, and this reading matches S9's force form). In steady state P_KE = 0.                                             |
| Drivetrain efficiency      | η = 0.975 "from [2]" (S9 Table 1); E_c = 0.976 "assumed … (Martin et al., 1998)" (S8 §Eq. 13).                                                                                                                                                                                                                   |

### 4.3 Default parameters

The simulator uses these defaults unless the user overrides them. Each value is labelled with its source.

| Parameter                     | Default                              | Source                                                                                                                             | Alternatives in sources                 |
| ----------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| g                             | 9.81 m/s²                            | S9 Table 1                                                                                                                         |                                         |
| ρ (air density)               | 1.2 kg/m³                            | S9 Table 1                                                                                                                         | 1.292 kg/m³ (S8)                        |
| c_d · A (drag area)           | 0.28 m² (c_d 0.7 × A 0.4 m²)         | S9 Table 1 (average values from its ref. [14])                                                                                     | 0.261 to 0.332 m² by position (S8, CFD) |
| Rolling coefficient μ / C_R   | 0.004                                | S9 Table 1 (ergometer standard for asphalt)                                                                                        | 0.00368 (S8, citing Candau et al. 1999) |
| β0, β1 (bearings)             | 0.091 N, 0.0087 N·s/m                | S9 Table 1, from S10                                                                                                               |                                         |
| η (drivetrain)                | 0.975                                | S9 Table 1, from S10                                                                                                               | 0.976 (S8)                              |
| Wheel inertia I (both wheels) | 0.14 kg·m²                           | S8 (stated without attribution)                                                                                                    | S9 measured its own wheels              |
| Wheel radius r                | 2.105 m / (2π) ≈ 0.335 m             | S9 Table 1 (circumference 2105 mm; r = c/2π)                                                                                       |                                         |
| m (rider plus bike)           | user profile weight plus bike weight | **[owner rule]** If the user has no weight, the simulator does not run and reports the missing value. It does not assume a weight. |                                         |

### 4.4 Speed from power and grade (steady state)

Steady state means dv/dt = 0, so P_KE = 0. Then η · P = a · v³ + b · v² + c · v with:

- a = ½ · ρ · c_d · A
- b = β1
- c = β0 + μ · m · g + m · g · s, where s = grade/100

This follows from 4.2 **[derived]**.

Solution behaviour **[derived; numerical choices are implementation choices, not from the sources]**:

- a > 0 and b > 0, so the right-hand side f(v) is 0 at v = 0 and tends to +∞.
- If c ≥ 0, f is strictly increasing for v > 0. If c < 0 (steep descent), f first falls below 0 and then rises strictly. In both cases, for every η · P > 0 there is exactly one positive root. If η · P = 0 and c < 0 there is one positive "coasting" root. If η · P = 0 and c ≥ 0 the speed is 0.
- Solve by bisection on [v_lo, v_hi]:
  - v_lo = 0, or the minimiser of f when c < 0.
  - v_hi starts at 20 m/s and doubles until f(v_hi) ≥ η · P, capped at 200 m/s. Hitting the cap is reported as a model error and yields no speed.
  - Stop when the interval is narrower than 0.001 m/s, or after 64 iterations, whichever comes first. The answer is the interval midpoint.
- Negative power input is treated as 0 W.
- The computation is O(100) floating-point operations. It runs on each 1 Hz tick inside the simulator worker and never on the ride main thread (AGENTS constraint 2).
- **[optional, owner decision]** A dynamic mode integrates the full equation with P_KE using the effective mass m + I/r² (S9 integrates Eq. (5) numerically, S9 §1.1). The steady-state solution is the default.

### 4.5 Simulated ERG trainer behaviour

1. The simulated trainer appears as a device whose every sample carries a provenance flag `simulated`. The UI labels it visibly as simulated wherever its values are shown, recorded or exported. **[owner rule, AGENTS constraint 4: never simulate success]**
2. **Power.** In ERG mode the simulated power equals the current target power. A new target takes effect on the next sample. Whether to model a ramp toward the target is not specified by the public sources. **[owner decision]**; the default is an immediate step.
3. **Speed and distance.** Speed is computed from the simulated power and the current course grade using 4.4. Distance is the time integral of speed. With no course, grade = 0.
4. **Cadence and heart rate.** These are synthetic values, not physiological models. They are flagged `simulated` exactly like power. The generating rule is not specified by any source here. **[owner decision]** If the owner provides no rule, both are null and shown as `--`. They are never fabricated silently.
5. **Control semantics.** The simulated trainer accepts the same port-level commands as a real FTMS trainer: request control, start, set target power, set simulation parameters, stop. It answers with the same success or failure outcomes, so the application layer cannot tell it apart except by the provenance flag. It never reports success for a command it does not implement (for example, resistance level). Those commands return "unsupported".
6. **Simulation mode** (grade instead of ERG): power is not invented. Without a power input from the user, the simulator reports power = null.
7. Simulated samples must never be uploaded to Intervals.icu or Strava as measured data unless they carry the provenance flag through to the export. **[owner rule]**

### 4.6 Behaviours to test (simulator)

1. With m = 85 kg, grade 0, the S9 defaults and P = 200 W, the solved speed satisfies |η · P − f(v)| < 0.05 W, and the solution is unique.
2. At steeper grades with the same power, speed strictly decreases.
3. At grade −8 % and P = 0, a positive coasting speed is returned. At grade 0 and P = 0, speed is 0.
4. Bearing power at v = 10 m/s equals 10 × (0.091 + 0.087) = 1.78 W. This checks the 8.7, not 87, coefficient.
5. Doubling ρ · c_d · A at fixed power lowers the speed on a flat road.
6. A missing rider weight yields a reported error and no speed. A default mass is never assumed.
7. The ERG target changes from 150 to 250 W, and the next simulated power sample is 250 W.
8. Every simulated sample carries `simulated = true`. Exported files keep the flag.
9. Without an owner-defined cadence or heart rate rule, simulated cadence and heart rate are null and display `--`.
10. A set resistance level sent to the simulated trainer returns "unsupported", not success.
11. The solver never runs on the main thread, and one solve completes in well under 1 ms. A worker test enforces the AGENTS constraint 2 budget.

---

## 5. Open items for the owner (consolidated)

1. **FE-C over BLE (Section 3).** Obtain the documents lawfully or drop the protocol. Resolve the ANT+ distribution clause.
2. **Martin (1998) original (S10).** Verify Section 4 against the original, in particular wind and spoke-drag treatment, the cos(slope) factors, and the original CdA and Crr values.
3. **FTMS Resistance Level encoding (note R).** Confirm the width and resolution policy.
4. **FTMS simulation parameters.** Decide the Wind Speed sign convention, the Grade definition (rise over run or rise over path length), and the Cw meaning.
5. **Treadmill safety rule (2.7.2 step 9).** Confirm. It is a product rule, not a standard requirement.
6. **Simulated cadence and heart rate rule (4.5 item 4)** and **ERG step or ramp (4.5 item 2).**
7. **Bluetooth SIG specification licence notice (1.3).** Confirm the project's standing.

## 6. Owner decisions (2026-12-16)

These answer the open items in section 5. Implementers follow them.

1. **FE-C over BLE.** Parked: no clean-room work on FE-C for now. Section 3 stays blocked.
   On 2027-01-01 the owner had the existing FE-C code removed; Tacx trainers connect over FTMS.
2. **Martin (1998) original.** The restatements in Forte et al. (2020) and Dahmen et al. are accepted
   as the source for section 4.
3. **Resistance level.** The one-octet field from the FTMS control point, resolution 0.1.
4. **Simulation parameters.** Grade is rise over run. A positive wind speed is a headwind.
5. **Treadmill safety rule.** Confirmed: the app never starts a treadmill belt; the user does.
6. **Simulated cadence and heart rate.** A simple fixed rule, flagged `simulated`: cadence 90 rpm
   while the simulated power is above zero (else 0 rpm); heart rate 60 bpm plus 0.4 bpm per watt,
   capped at 190 bpm.
   **ERG.** A new target applies as an immediate step on the next sample.
7. **Bluetooth SIG licence notice.** The owner confirms the project's standing.
8. **Simulated resistance** (owner decision, overrides 4.5 item 5 for this one command). The
   simulated trainer accepts a resistance level from 0 to 100 % and answers success. Its simulated
   power is then the scripted rider power times (0.6 + 0.008 × level): level 50 % gives the
   scripted power, 0 % gives 60 % of it, 100 % gives 140 %. The power stays flagged simulated.
9. **Rider mass for simulated speed.** The app passes the athlete's latest weight plus a stated
   9 kg bike. Without a weight, simulated speed is null and shows `--`.
