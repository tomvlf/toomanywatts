# ai-chat

## Glossary, subdomains, aggregates and invariants

Conversation and Message: advice via the selected conversation and at most one explicitly attached workout, plan or activity, which goes with that one question only. The advisor may inspect local data through public queries/DTOs. It never writes by itself: its plan tools return a Proposal, and `AcceptProposal` runs the bound command port only after the athlete's button. Every write appends a versioned revision with an audit entry (source, model, tool call, overridden rules); Undo appends another. No in-place overwrites, for any writer. No AI request while a ride session is active, and no write either.

A message keeps what was sent for it (`used`) and what became of its suggestion (`proposed`). The next question tells the model whether the athlete accepted, refused or put back the change. A new question refuses a suggestion that was still open.

The coach's background checks can save a new plan revision at any moment. So the card is drawn on the plan as it is now and drawn again when the athlete says yes; a different card asks again instead of saving.

The card on screen shows the app's own words for a change and the coach's own checks, never the model's. The prompt names each sport's own display unit, including min/100 m for swimming and watts for rowing, and activity starters use the shared swim and row icons.

- Events: AiConnected AiDisconnected
- Use cases: AskAdvisor AcceptProposal ConnectAiProvider DisconnectAiProvider ChooseAiModel
- Ports: ChatRepository ToolGateway AiKeyStore AiModelCatalog Clock RideInProgress ToolHandler InspectDeps AiCommandDeps AttachmentReader

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI writes only through bound, audited command ports; no AI request during a ride; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=ai-chat npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.
