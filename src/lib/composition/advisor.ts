// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects the AI coach (the Chat page) to the app: what it may look at, and the few plan changes
 * it may make once the athlete has accepted them.
 */

import { createPlanFromAi } from './ai-plan-command';
import type { AskOptions, CreatePlanCommand } from '../contexts/ai-chat/domain/model';
import type { ChatRepository } from '../contexts/ai-chat/domain/ports';
import { ok, type Result } from '../shared-kernel/types';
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
/** The chat page's advisor; tools read through public queries, and only `accept` writes. */
export const advisor = loadOnce<AdvisorApp>(() =>
	Promise.all([
		import('../contexts/ai-chat/module'),
		import('../contexts/coaching/application/queries/advisor-calendar'),
		import('../contexts/workouts/application/queries/nearest-workouts'),
		application()
	]).then(([mod, { advisorCalendar, weekdayOf }, { nearestWorkouts }, app]) => {
		/** Today's date where the athlete is. */
		const today = () => localDay(clock.now());
		/** The training plan between two dates, in the short form the model reads. */
		const planCalendar = async (from: string, to: string) => {
			const read = await app.planCalendar(from, to);
			return read.ok ? ok(advisorCalendar(read.value)) : read;
		};
		return mod.advisor({
			gateway: advisorGateway(),
			riding: rideInProgress,
			today: () => ({ today: today(), weekday: weekdayOf(today()) }),
			inspect: {
				planCalendar,
				workouts: async (sport, wish) => {
					const read = await app.listCatalog({ sport });
					return read.ok ? ok(nearestWorkouts(read.value.items, wish)) : read;
				},
				goalTemplates: async () =>
					ok(app.goalTemplates().map(({ id, name, sport }) => ({ id, name, sport }))),
				activityDetail: (id) => app.activityDetail(id),
				planningHistory: () => app.readPlanningEvidence()
			},
			attachment: {
				getWorkout: (id) => app.get(id),
				activityDetail: (id) => app.activityDetail(id),
				planCalendar,
				today
			},
			commands: {
				previewCreate: (command) => previewPlanFromAi(command),
				/** The model needs to know what would change, not the whole weeks around it. */
				async previewRevise(command) {
					const preview = await app.previewRevision(command);
					if (!preview.ok) return preview;
					const { sessions, overridden } = preview.value;
					/**
					 * The few facts about a session that the chat may show: date, weekday, kind and minutes.
					 */
					const facts = ({ date, session }: (typeof sessions)[number]['from']) => ({
						date,
						weekday: weekdayOf(date),
						kind: session.kind,
						minutes: session.minutes,
						skipped: session.skipped
					});
					return ok({
						sessions: sessions.map(({ id, from, to }) => ({
							sessionId: id,
							from: facts(from),
							to: facts(to)
						})),
						coachRulesItGoesPast: overridden
					});
				},
				/** Creation dispatches on the explicit planning mode and rereads fresh history. */
				createPlan: (command, toolCallId, model) =>
					createPlanFromAi(command, toolCallId, model, {
						generatePlan: (input) => app.generatePlan(input),
						createGoalPlan: (input) => app.createGoalPlan(input)
					}),
				/** Change an existing plan and hand back a way to undo it. */
				async revisePlan({ planId, expectedRevision, changes, reason }, toolCallId, model) {
					const revised = await app.revisePlanByAi({
						planId,
						expectedRevision,
						changes,
						reason,
						source: { kind: 'ai', model, toolCallId }
					});
					if (!revised.ok) return revised;
					const { undo } = revised.value;
					return ok(undo && (() => app.undoRevision(undo)));
				}
			},
			model: () => {
				const read = localAiKeyStore().read();
				return read.ok && read.value ? read.value.model : 'unknown';
			}
		});
	})
);

/** The size of the plan a request would make. Nothing is saved. */
export async function previewPlanFromAi(
	command: CreatePlanCommand
): Promise<Result<Readonly<{ weeks: number; biggestWeekMinutes: number }>>> {
	const app = await application();
	// The mapping is the one a save uses, so both see the same request.
	const made = await createPlanFromAi(command, 'preview', 'preview', {
		generatePlan: async (input) => {
			const history = await app.readPlanningEvidence();
			return history.ok ? app.previewPlan(input, history.value) : history;
		},
		createGoalPlan: (input) => app.previewGoalPlan(input)
	});
	if (!made.ok) return made;
	const { weeks } = made.value;
	return ok({
		weeks: weeks.length,
		biggestWeekMinutes: Math.max(0, ...weeks.map((week) => week.scheduledMinutes))
	});
}

/** One explicit question to the advisor; every request is user-initiated from the chat page. */
export async function* ask(question: string, options: AskOptions = {}) {
	yield* (await advisor()).ask(question, options);
}

/** The chats kept on this device. */
export const chats = loadOnce<ChatRepository>(() =>
	Promise.all([
		import('../contexts/ai-chat/infrastructure/repositories/conversations.idb'),
		import('../contexts/persistence/infrastructure/database')
	]).then(([mod, db]) => mod.chatRepository(db.recordStore('ai-chat.conversations')))
);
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
