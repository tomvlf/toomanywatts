# ai-chat

## Glossary, subdomains, aggregates and invariants

Conversation and Message: advice via selected conversation and one explicitly attached workoutId, planId or activityId. The advisor may inspect local data through public queries/DTOs and change plans, targets and workouts only through command ports other contexts explicitly bind for AI; every such write appends a versioned revision with an audit entry (source, model, tool call, overridden rules). No in-place overwrites, for any writer. No AI request while a ride session is active.

The prompt includes only explicitly selected sports, with descriptor labels and units.
No sport is inferred from local history. The UTF-8 limit includes the context prefix.

- Events: ConversationStarted MessageReceived AiConnected AiDisconnected
- Use cases (including planned): StartConversation StartConversationAbout AskAdvisor ConnectAiProvider DisconnectAiProvider ChooseAiModel
- Ports: ChatRepository ToolGateway AiKeyStore AiModelCatalog Clock RideInProgress ToolHandler InspectDeps AttachmentReader

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI writes only through bound, audited command ports; no AI request during a ride; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=ai-chat npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.
