// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import { memoryDoneActivityReader, memoryWorkoutTitleReader } from '../../domain/memory';
import type {
	AppliedRule,
	AuditEntry,
	CoachDecision,
	DoneActivity,
	Plan,
	PlannedSession
} from '../../domain/model';
import type { CoachOverviewDto } from '../dto';
import { dayNote, dayReasons, warningsOfToday, type CoachDay, type DayCheckIn } from './coach-day';
import { ReadCoachRoad } from './read-coach-road';

const TODAY = '2027-02-04';
const at = Date.parse(`${TODAY}T09:00:00Z`);
const rule = (id: string): AppliedRule => ({ id, explanation: id });

const session = (over: Partial<PlannedSession> = {}): PlannedSession => ({
	id: 'today' as ID,
	date: TODAY,
	status: 'planned',
	phase: 'base',
	workoutId: 'w1' as ID,
	minutes: 60,
	intensity: 'hard',
	estimatedTss: 70,
	appliedRules: [],
	...over
});

const activity = (day: string, over: Partial<DoneActivity> = {}): DoneActivity => ({
	id: `a-${day}` as ID,
	sport: 'ride',
	day,
	durationMinutes: 90,
	tss: 60,
	simulated: false,
	name: null,
	...over
});

const adapted = (rules: string[], over: Partial<AuditEntry> = {}): AuditEntry =>
	({
		kind: 'plan-adapted',
		id: `audit-${rules.join()}`,
		planId: 'plan',
		at,
		explanation: '',
		confidence: 'medium',
		appliedRules: rules.map(rule),
		unavailableRules: [],
		fromRevision: 1,
		toRevision: 2,
		missedSessionIds: [],
		changedSessionIds: ['other'],
		...over
	}) as AuditEntry;

async function day(input: {
	sessions?: PlannedSession[];
	decision?: Partial<CoachDecision>;
	audit?: AuditEntry[];
	activities?: DoneActivity[];
	plan?: Partial<Plan>;
}): Promise<CoachDay> {
	const plan = {
		id: 'plan',
		goal: { id: 'goal', name: 'Gran fondo', date: '2027-04-18', priority: 'A' },
		startDate: '2027-02-01',
		generatedAt: 0,
		revision: 2,
		phase: 'base',
		periodization: 'linear',
		availability: [{ weekday: 6, minutes: 90, sport: 'ride' }],
		polarizationTargets: null,
		confidence: 'medium',
		workoutIds: [],
		appliedRules: [],
		weeks: [
			{
				id: 'week',
				startDate: '2027-02-01',
				endDate: '2027-02-07',
				phase: 'base',
				targetMinutes: 300,
				scheduledMinutes: 300,
				targetTss: null,
				scheduledTss: null,
				rampRate: 0,
				sessions: input.sessions ?? [session()],
				appliedRules: []
			}
		],
		...input.plan
	} as unknown as Plan;
	const overview = {
		plan,
		decision: {
			id: 'decision',
			planId: 'plan',
			date: TODAY,
			at,
			session: null,
			explanation: '',
			confidence: 'medium',
			appliedRules: [],
			...input.decision
		},
		audit: input.audit ?? []
	} as CoachOverviewDto;
	const read = await ReadCoachRoad(
		memoryDoneActivityReader(input.activities ?? []),
		memoryWorkoutTitleReader(new Map([['w1' as ID, 'Sweet spot']]))
	)(overview);
	if (!read.ok) throw new Error(read.error);
	return read.value;
}

const quiet = { checkIn: null, goalWarnings: [], checksFailed: false, launchError: '' };
const checkIn = (over: Partial<DayCheckIn> = {}): DayCheckIn => ({
	at: Date.parse(`${TODAY}T08:00:00Z`),
	sleep: 2,
	fatigue: 2,
	stress: 2,
	soreness: 6,
	...over
});
const reasons = (value: CoachDay) => dayReasons(value).map(({ text }) => text);

describe('dayNote', () => {
	it('blames soreness for a session soreness held back, though rides are recorded', async () => {
		const held = await day({
			sessions: [
				session({
					status: 'withheld',
					appliedRules: [rule('ramp-rate'), rule('guardrail-soreness')]
				})
			],
			decision: { appliedRules: [rule('missing-or-limited-evidence')] },
			activities: [activity('2027-02-02')]
		});
		expect(dayNote(held, { ...quiet, checkIn: checkIn() })?.text).toBe(
			'Soreness 6 of 7: keep today easy.'
		);
		expect(reasons(held)).toEqual([
			'You reported high soreness.',
			'The rest of your plan has not changed.'
		]);
	});

	it('counts days since the last real activity of the sport, however long ago', async () => {
		const held = await day({
			activities: [
				activity('2026-10-01'),
				activity('2027-02-03', { sport: 'run' }),
				activity('2027-02-02', { simulated: true })
			]
		});
		expect(dayNote(held, quiet)?.text).toBe(
			'No ride recorded for 126 days, so no hard ride today.'
		);
		expect(reasons(held)[0]).toBe('No ride recorded since 1 October.');
	});

	it('speaks of runs in a running plan', async () => {
		const held = await day({ sessions: [session({ sport: 'run' })] });
		expect(dayNote(held, quiet)?.text).toBe('No runs recorded yet, so no hard run today.');
	});

	it('reads the plan’s own checks, but only a run of today', async () => {
		const easy = session({ intensity: 'easy' });
		const input = { sessions: [easy], decision: { session: easy } };
		const fired = await day({ ...input, audit: [adapted(['guardrail-hrv-below-baseline'])] });
		expect(dayNote(fired, quiet)?.text).toBe('HRV is below your usual: keep today easy.');
		const stale = await day({
			...input,
			audit: [adapted(['guardrail-hrv-below-baseline'], { at: at - 2 * 86_400_000 })]
		});
		expect(dayNote(stale, quiet)).toBeNull();
		expect(dayNote(await day(input), quiet)).toBeNull();
	});

	it('reads goal warnings for an event plan and warns about an unconfirmed hard session', async () => {
		const hard = session();
		const event = await day({
			sessions: [hard],
			decision: { session: hard, appliedRules: [rule('goal-hard-session-warning')] },
			plan: { planningMode: 'goal-directed' }
		});
		expect(dayNote(event, quiet)?.text).toBe(
			'Little recent training recorded: take this ride with care.'
		);
		const goalWarnings = [
			{
				id: 'w',
				ruleId: 'guardrail-hooper-load',
				status: 'warning' as const,
				explanation: '',
				planId: 'plan' as ID,
				planRevision: 2
			}
		];
		expect(dayNote(event, { ...quiet, goalWarnings, checkIn: checkIn() })?.text).toBe(
			'Wellness score 12 of 28: keep today easy.'
		);
	});

	it('says the training days are unknown only when no plan field holds them', async () => {
		const easy = session({ intensity: 'easy' });
		const input = { sessions: [easy], decision: { session: easy } };
		const imported = await day({ ...input, plan: { availability: [] } });
		expect(dayNote(imported, quiet)?.text).toContain('came without your training days');
		// A plan for an event keeps its days apart, without minutes.
		const event = await day({
			...input,
			plan: { planningMode: 'goal-directed', availability: [], goalDays: [{ weekday: 6 }] }
		});
		expect(dayNote(event, quiet)).toBeNull();
	});

	it('ignores a check-in of another day and one without every answer', async () => {
		const easy = session({ intensity: 'easy' });
		const ready = await day({ sessions: [easy], decision: { session: easy } });
		expect(
			dayNote(ready, { ...quiet, checkIn: checkIn({ at: Date.parse('2027-02-03T08:00:00Z') }) })
		).toBeNull();
		expect(dayNote(ready, { ...quiet, checkIn: checkIn({ stress: null, soreness: 1 }) })).toEqual({
			tone: 'ok',
			text: 'Nothing stands in the way today.'
		});
	});
});

describe('dayReasons', () => {
	it('knows the last hard session and the longest recent activity', async () => {
		const today = session();
		const ride = await day({
			sessions: [
				session({
					id: 'monday' as ID,
					date: '2027-02-01',
					status: 'completed',
					completedBy: { recordingId: 'a-2027-02-01' as ID, match: 'linked' }
				}),
				today
			],
			decision: { session: today },
			activities: [activity('2027-02-01'), activity('2026-12-01', { durationMinutes: 400 })]
		});
		expect(reasons(ride)).toEqual([
			'Week 1 has 2 hard rides.',
			'Your last hard ride was 3 days ago.',
			'1 h is within your longest ride of the last 30 days, 1 h 30.'
		]);
	});

	it('does not call the week unchanged on a day the plan changed', async () => {
		const done = session({
			status: 'completed',
			completedBy: { recordingId: `a-${TODAY}` as ID, match: 'linked' }
		});
		const input = { sessions: [done], activities: [activity(TODAY, { durationMinutes: 65 })] };
		expect(reasons(await day(input))).toEqual([
			'Planned 1 h, done 1 h 05.',
			'The rest of the week stays as planned.'
		]);
		const changed = { ...input, audit: [adapted(['plan-replanned'])] };
		expect(reasons(await day(changed))).toEqual(['Planned 1 h, done 1 h 05.']);
	});

	it('looks around a rest day', async () => {
		const rest = await day({
			sessions: [
				session({
					id: 'wed' as ID,
					date: '2027-02-03',
					status: 'completed',
					completedBy: { recordingId: 'a' as ID, match: 'linked' }
				}),
				session({ id: 'sun' as ID, date: '2027-02-07', intensity: 'easy', minutes: 180 })
			]
		});
		expect(reasons(rest)).toEqual([
			'No ride planned on Thursday.',
			'Yesterday was your hard ride.',
			'Sunday is your long ride.'
		]);
	});
});

describe('ReadCoachRoad', () => {
	const overview = async () => (await day({})).overview;

	it('keeps a failed activity read an error', async () => {
		const read = await ReadCoachRoad(
			memoryDoneActivityReader({ error: 'disk' }),
			memoryWorkoutTitleReader(new Map())
		)(await overview());
		expect(read).toEqual({ ok: false, error: 'Cannot read your saved activities: disk' });
	});

	it('shows the road without titles when the catalog cannot be read', async () => {
		const read = await ReadCoachRoad(
			memoryDoneActivityReader([]),
			memoryWorkoutTitleReader({ error: 'offline' })
		)(await overview());
		expect(read.ok && read.value.road.weeks[0].days[3].session?.title).toBeNull();
	});
});

it('takes the warnings of an evaluation of today only', async () => {
	const { overview } = await day({});
	const warnings = [{ id: 'w', ruleId: 'guardrail-soreness' }] as never;
	const evaluation = { planId: 'plan', planRevision: 2, auditId: 'a', checkedAt: at, warnings };
	expect(warningsOfToday(overview, evaluation)).toBe(warnings);
	expect(warningsOfToday(overview, { ...evaluation, checkedAt: at - 86_400_000 })).toBeNull();
	expect(warningsOfToday(overview, null)).toBeNull();
});
