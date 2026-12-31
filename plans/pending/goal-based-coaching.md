# Goal-based coaching: current state

Ticket: `TODO.md` (GB). Context: `coaching`, with public contracts from `analysis`, `workouts`,
`persistence` and `ai-chat`.

Status: **active remaining work is GB 7.1 and GB 7.2.** Goal creation uses six owner-approved
templates with explicit template choice. The goal-specificity feature was removed, and replanning
lives in `AdaptGoalPlan` with full saved-mode dispatch. The athlete no longer chooses a coaching
mode; the goal does. Saved plans keep their mode.

`TODO.md` tracks the verified current statuses. The 2026-12-23 code reconciliation is recorded in
[the reconciliation proposal](../../proposals/todo-reconciliation/README.md).

## Remaining work

| Step  | Task | Blocked by | Status |
| ----- | ---- | ---------- | ------ |
| GB 7.1 | Backup/restore, offline existing catalog, question-driven E2E and docs | GB 4.3, GB 5.2, GB 6.3 | partial — goal-field backup round-trip test added; activity-driven replanning E2E still open |
| GB 7.2 | Full verification and staged rollout with legacy default | GB 7.1 | open |

## Sessions

The original product/architecture decisions, phase details, and session history are preserved in
[the archived goal-coaching plan](../archive/goal-based-coaching.md#sessions). They are historical
context, not current execution instructions.
