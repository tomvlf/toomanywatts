# Ubiquitous language

| Term                                                     | Context     | Type                      |
| -------------------------------------------------------- | ----------- | ------------------------- |
| Structured exercise prescription                         | workouts    | Workout                   |
| Indoor or outdoor execution                              | riding      | RideSession               |
| Measured input (null when not measured)                  | devices     | SensorSample              |
| Protocol adapter for one sensor or trainer               | devices     | DeviceGateway             |
| Requested trainer load: ERG watts, resistance %, slope % | devices     | ControlTarget             |
| Hardware-free scripted trainer                           | devices     | SimulatedTrainerGateway   |
| Link recovery with escalating delays                     | devices     | Reconnector               |
| Remembered paired device                                 | devices     | SavedDevice               |
| Intended path                                            | outdoor     | Route                     |
| Observed path                                            | outdoor     | Track                     |
| Completed activity for analysis                          | analysis    | Recording                 |
| Deterministic schedule                                   | coaching    | Plan                      |
| Selected advisory exchange                               | ai-chat     | Conversation, Message     |
| Recovery copy                                            | persistence | Snapshot                  |
| Versioned copy saved to a local file                     | persistence | BackupV3                  |
| Append-only storage schema change                        | persistence | MigrationRecord           |
| SHA-256 digest used to verify backup or snapshot bytes   | persistence | Checksum                  |
| Confirmed removal of all origin-local app data           | persistence | Erase                     |
| Browser-estimated space used and allowed for this origin | persistence | Storage quota             |
| Offline registration                                     | app-shell   | ServiceWorkerRegistration |
