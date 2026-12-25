// SPDX-License-Identifier: Apache-2.0
import { createPlanFromAi } from './ai-plan-command';
import type {
	AskOptions,
	CreatePlanCommand,
	RevisePlanCommand
} from '../contexts/ai-chat/domain/model';
import { providerGateway } from '../contexts/ai-chat/infrastructure/gateways/provider';
import { localAiKeyStore } from '../contexts/ai-chat/infrastructure/repositories/ai-key.local';
import type { AdvisorApp, AiChatApp } from '../contexts/ai-chat/module';
import { localDay } from '../contexts/analysis/application/queries/activity-calendar';
import { bus, clock, loadOnce, rideInProgress } from './shared';
import { application } from './application';

/**
 * Advisory text streaming without giving the chat panel any repository writes. The gateway
 * refuses every request during a ride, before any network I/O, and reports when no key is
 * saved; the Mistral transport loads only on the first real request.
 */
const advisorGateway = () =>
	providerGateway({
		fetch: (url, init) => globalThis.fetch(url, init),
		online: () => globalThis.navigator?.onLine !== false,
		riding: rideInProgress,
		store: localAiKeyStore()
	});
/** The tool-enabled advisor, loaded only by the chat page; tools read through public queries. */
export const advisor = loadOnce<AdvisorApp>(() =>
	Promise.all([import('../contexts/ai-chat/module'), application()]).then(([mod, app]) =>
		mod.advisor({
			gateway: advisorGateway(),
			riding: rideInProgress,
			inspect: {
				planCalendar: (from, to) => app.planCalendar(from, to),
				workoutCatalog: (sport) => app.listCatalog({ sport }),
				activityDetail: (id) => app.activityDetail(id),
				planningHistory: () => app.readPlanningEvidence()
			},
			attachment: {
				getWorkout: (id) => app.get(id),
				activityDetail: (id) => app.activityDetail(id),
				planCalendar: (from, to) => app.planCalendar(from, to),
				today: () => localDay(clock.now())
			},
			commands: {
				/** Creation dispatches on the explicit planning mode and rereads fresh history. */
				createPlan: (command: CreatePlanCommand, toolCallId: string, model: string) =>
					createPlanFromAi(command, toolCallId, model, {
						generatePlan: (input) => app.generatePlan(input),
						createGoalPlan: (input) => app.createGoalPlan(input)
					}),
				revisePlan: (command: RevisePlanCommand, toolCallId: string, model: string) =>
					app.revisePlanByAi({
						planId: command.planId,
						expectedRevision: command.expectedRevision,
						changes: command.changes,
						reason: command.reason,
						source: { kind: 'ai', model, toolCallId }
					})
			},
			model: () => {
				const read = localAiKeyStore().read();
				return read.ok && read.value ? read.value.model : 'unknown';
			}
		})
	)
);
/** One explicit question to the advisor; every request is user-initiated from the chat UI. */
export async function* ask(question: string, options: AskOptions = {}) {
	yield* (await advisor()).ask(question, options);
}
/** AI advisor settings, loaded only by the pages that offer them. */
export const ai = loadOnce<AiChatApp>(() =>
	Promise.all([
		import('../contexts/ai-chat/module'),
		import('../contexts/ai-chat/infrastructure/gateways/mistral')
	]).then(([mod, mistral]) =>
		mod.aiChat({
			store: localAiKeyStore(),
			catalog: mistral.mistralModelCatalog(),
			clock,
			riding: rideInProgress,
			bus
		})
	)
);
