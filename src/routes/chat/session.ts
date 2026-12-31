// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows what the AI suggests before anything changes, and keeps the chat while the athlete looks at
 * other pages.
 */

import { advisor, application, ask, chats, previewPlanFromAi } from '$lib/composition';
import type { Proposal } from '$lib/contexts/ai-chat/application/dto';
import { ChatSession, type Shown } from '$lib/contexts/ai-chat/ui/chat-session.svelte';
import { messages } from '$lib/contexts/ai-chat/ui/messages';
import { sportLabel } from '$lib/contexts/coaching/application/dto';
import { ruleWords } from '$lib/contexts/coaching/application/queries/move-days';
import { mondayOf, shiftDay } from '$lib/contexts/coaching/application/queries/plan-calendar';
import {
	changeWords,
	longestDay,
	weekBars,
	type WeekBars
} from '$lib/contexts/coaching/application/queries/week-bars';
import { formatDate, hours } from '$lib/shared-kernel/format';
import type { Result } from '$lib/shared-kernel/types';

/** One week a change touches: as it is, and as it would be. */
export type WeekPicture = Readonly<{ name: string; now: WeekBars; then: WeekBars }>;

/** What the page draws of a suggestion. */
export type Picture =
	| Readonly<{
			/** A change to the plan. */
			kind: 'revise';
			/** The change in words. */
			summary: string;
			/** The weeks it touches. */
			weeks: readonly WeekPicture[];
			/** Minutes of the highest bar. */
			top: number;
			/** Coach rules it goes past, in words. */
			warnings: readonly string[];
	  }>
	/** A new plan: its name, one line about it, and whether it replaces the present plan. */
	| Readonly<{ kind: 'create'; name: string; line: string; replaces: boolean }>;

/** "This week", "Next week", "Week of 4 Jan". Reads the active locale when called. */
function weekName(start: string, today: string): string {
	const m = messages();
	const current = mondayOf(today);
	if (start === current) return m.this_week;
	return start === shiftDay(current, 7) ? m.next_week : m.week_of(formatDate(start, 'day'));
}

/** One kind of suggestion. */
type Of<Kind extends Proposal['kind']> = Extract<Proposal, { kind: Kind }>;

/** Works out what a change to the plan would look like. */
async function showChange(proposal: Of<'revise'>): Promise<Result<Shown<Picture>>> {
	const { planId, changes } = proposal.command;
	const app = await application();
	const [preview, calendar] = await Promise.all([
		app.previewRevision({ planId, changes }),
		app.planCalendar(...today())
	]);
	if (!preview.ok) return preview;
	if (!calendar.ok) return calendar;
	const day = calendar.value.today;
	const { sessions, overridden, revision } = preview.value;
	const weeks = preview.value.weeks.map(({ before, after }) => ({
		name: weekName(before.start, day),
		now: weekBars(before, day),
		then: weekBars(after, day, before)
	}));
	const summary = changeWords(sessions, day, sportLabel);
	return {
		ok: true,
		value: {
			summary,
			proposal: {
				...proposal,
				command: { ...proposal.command, expectedRevision: revision }
			},
			picture: {
				kind: 'revise',
				summary,
				weeks,
				top: longestDay(weeks.flatMap((week) => [week.now, week.then])),
				warnings: [...new Set(overridden.map((rule) => ruleWords(rule.id)))]
			}
		}
	};
}

/** Yesterday to tomorrow: a plan can count its days in another time zone. */
export function today(): [string, string] {
	const day = new Date().toISOString().slice(0, 10);
	return [shiftDay(day, -1), shiftDay(day, 1)];
}

/** Works out what a new plan would look like. */
async function showPlan(proposal: Of<'create'>): Promise<Result<Shown<Picture>>> {
	const { command } = proposal;
	const app = await application();
	const [size, calendar] = await Promise.all([
		previewPlanFromAi(command),
		app.planCalendar(...today())
	]);
	if (!size.ok) return size;
	if (!calendar.ok) return calendar;
	const m = messages();
	const { name, date } = command.goal;
	const line = m.plan_line(size.value.weeks, hours(size.value.biggestWeekMinutes));
	return {
		ok: true,
		value: {
			summary: m.plan_summary(name, formatDate(date), line),
			proposal,
			picture: {
				kind: 'create',
				name,
				line: m.plan_picture_line(formatDate(date), line),
				replaces: calendar.value.planId !== null
			}
		}
	};
}

/** The one chat of this visit to the app: it stays when the athlete looks at another page. */
export const session = new ChatSession<Picture>({
	ask,
	accept: async (proposal) => (await advisor()).accept(proposal),
	show: (proposal) => (proposal.kind === 'revise' ? showChange(proposal) : showPlan(proposal)),
	chats,
	now: () => Date.now(),
	newId: () => crypto.randomUUID()
});
