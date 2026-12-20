// SPDX-License-Identifier: Apache-2.0
import { afterEach, it, expect, vi } from 'vitest';
import { application, bus } from '$lib/composition';
import { openTrainingDB } from './contexts/persistence/infrastructure/database';
import type { Plan } from './contexts/coaching/domain/model';

const recordedAt = Date.UTC(2026, 0, 1);
afterEach(() => vi.restoreAllMocks());
/** Keep one recorded and one unrecorded past slot to verify reconciliation and confirmation conflicts. */
const plan: Plan = {
	id: 'plan-composition-test',
	goal: { id: 'event-composition-test', name: 'Test event', date: '2026-03-01', priority: 'A' },
	startDate: '2026-01-01',
	generatedAt: recordedAt,
	revision: 1,
	phase: 'base',
	periodization: 'linear',
	volumeTier: 'low',
	availability: [{ weekday: 1, minutes: 45 }],
	polarizationTargets: null,
	evidence: {
		asOf: null,
		sufficiency: 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	},
	confidence: 'low',
	weeks: [
		{
			id: 'week-composition-test',
			startDate: '2026-01-01',
			endDate: '2026-01-07',
			phase: 'base',
			targetMinutes: 90,
			scheduledMinutes: 90,
			targetTss: null,
			scheduledTss: null,
			rampRate: 0,
			sessions: [
				{
					id: 'session-composition-test',
					date: '2026-01-01',
					status: 'planned',
					phase: 'base',
					workoutId: 'cadence',
					minutes: 30,
					intensity: 'easy',
					estimatedTss: 35,
					appliedRules: []
				},
				{
					id: 'session-composition-test-missed',
					date: '2026-01-02',
					status: 'planned',
					phase: 'base',
					workoutId: 'endurance',
					minutes: 30,
					intensity: 'easy',
					estimatedTss: null,
					appliedRules: []
				},
				{
					id: 'session-composition-test-today',
					date: '2026-01-03',
					status: 'planned',
					phase: 'base',
					workoutId: 'cadence',
					minutes: 30,
					intensity: 'hard',
					estimatedTss: 35,
					appliedRules: []
				}
			],
			appliedRules: []
		}
	],
	workoutIds: ['cadence', 'endurance'],
	appliedRules: []
};

/** Verify composition binds the production evidence, catalog and atomic plan-adaptation ports. */
it('persists built-ins and records their schema migration', async () => {
	const now = Date.UTC(2026, 0, 3, 12);
	vi.spyOn(Date, 'now').mockReturnValue(now);
	const app = await application();
	expect((await app.list()).ok).toBe(true);
	expect(await app.coachOverview()).toMatchObject({ ok: true, value: null });
	const received = new Promise<unknown>((resolve) => {
		bus.on('SessionSaved', resolve);
	});
	const session = {
		id: 'ride-composition-test',
		recordingId: 'coaching-recording-test',
		mode: 'indoor' as const,
		planId: plan.id,
		plannedSessionId: 'session-composition-test'
	};
	const db = await openTrainingDB();
	await db.put('coaching.plan', plan);
	await db.put('analysis.recordings', {
		id: session.recordingId,
		recordedAt,
		durationMinutes: 30,
		tss: 40
	});
	await db.put('analysis.recordings', {
		id: 'recent-high-zone',
		recordedAt: now - 3_600_000,
		sport: 'ride',
		performance: {
			tss: null,
			loadMethod: 'none',
			measuredHighZone: {
				seconds: 1500,
				firstAt: now - 3_600_000,
				lastAt: now - 2_101_000
			}
		}
	});
	let stopReview = () => {};
	let stopError = () => {};
	const reviewResult = new Promise<{ ok: true; event: unknown } | { ok: false; message: string }>(
		(resolve) => {
			stopReview = bus.on('SessionReviewed', (event) => {
				stopReview();
				stopError();
				resolve({ ok: true, event });
			});
			stopError = bus.on('BackgroundTaskFailed', ({ message }) => {
				stopReview();
				stopError();
				resolve({ ok: false, message });
			});
		}
	);
	const autoAdapted = new Promise<void>((resolve) => {
		const stop = bus.on('PlanAdapted', () => {
			stop();
			resolve();
		});
	});
	expect(await app.saveSession(session)).toMatchObject({ ok: true });
	expect(await received).toEqual({
		id: session.recordingId,
		planId: session.planId,
		plannedSessionId: session.plannedSessionId
	});
	expect(await db.get('riding.sessions', session.id)).toEqual({ ...session, sport: 'ride' });
	expect(await app.readRecordingForCoaching(session.recordingId)).toEqual({
		ok: true,
		value: {
			id: session.recordingId,
			sport: 'ride',
			durationMinutes: 30,
			tss: 40,
			plannedSessionId: null
		}
	});
	expect(await app.readCoachingAdaptationEvidence(recordedAt, recordedAt)).toMatchObject({
		ok: true,
		value: {
			recordings: [{ id: session.recordingId, recordedAt, durationMinutes: 30, tss: 40 }],
			recordingsComplete: false,
			recordingsCompleteFrom: null,
			wellness: [],
			wellnessComplete: true
		}
	});
	// The same saved rides feed plan generation: dated volume is real, the missing FTP stays null.
	expect(await app.readPlanningEvidence()).toEqual({
		ok: true,
		value: [
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				asOf: '2026-01-03',
				sufficiency: 'limited',
				ftpWatts: null,
				thresholdPaceSeconds: null,
				thresholdPaceSource: null,
				recentWeeklyMinutes: 8,
				recentWeeklyTss: 10,
				longestSessionMinutes: 30,
				acuteTss: 4,
				chronicTss: 1
			}
		]
	});
	expect(await reviewResult).toEqual({
		ok: true,
		event: {
			id: `${plan.id}:review:${session.plannedSessionId}:${session.recordingId}`,
			planId: plan.id,
			plannedSessionId: session.plannedSessionId,
			recordingId: session.recordingId,
			auditId: `${plan.id}:review:${session.plannedSessionId}:${session.recordingId}`
		}
	});
	await autoAdapted;
	// The reviewed ride is newer history: Coach rereads it before the guardrail check.
	expect(await db.getAllFromIndex('coaching.audit', 'planId', plan.id)).toContainEqual(
		expect.objectContaining({
			kind: 'plan-adapted',
			fromRevision: 2,
			toRevision: 3,
			changedSessionIds: [],
			explanation: expect.stringContaining('ride powerTSS evidence dated 2026-01-03')
		})
	);
	const afterReview = await db.get('coaching.plan', plan.id);
	expect(afterReview?.revision).toBe(4);
	expect(afterReview?.weeks[0].sessions[1].status).toBe('planned');
	expect(afterReview?.weeks[0].sessions[2].status).toBe('withheld');
	expect(await db.getAllFromIndex('coaching.audit', 'planId', plan.id)).toContainEqual(
		expect.objectContaining({
			kind: 'plan-adapted',
			fromRevision: 3,
			toRevision: 4,
			missedSessionIds: [],
			changedSessionIds: ['session-composition-test-today'],
			explanation: expect.stringContaining(
				`automatic-session-review: Coach checked the plan after saved session review ${plan.id}:review:${session.plannedSessionId}:${session.recordingId}.`
			)
		})
	);
	expect(
		await app.adaptAfterMissedSessions({
			planId: plan.id,
			missedSessionIds: [session.plannedSessionId]
		})
	).toEqual({
		ok: false,
		error:
			'Session session-composition-test already has a saved review and cannot be marked missed.'
	});
	const adapted = await app.adaptAfterMissedSessions({
		planId: plan.id,
		missedSessionIds: ['session-composition-test-missed']
	});
	expect(adapted).toMatchObject({
		ok: true,
		value: {
			planRevision: 5,
			audit: {
				kind: 'plan-adapted',
				missedSessionIds: ['session-composition-test-missed'],
				unavailableRules: expect.arrayContaining([
					expect.objectContaining({ id: 'guardrail-soreness-unavailable' })
				])
			}
		}
	});
	expect(await db.get('coaching.plan', plan.id)).toMatchObject({
		revision: 5,
		weeks: [
			{
				sessions: [
					{ id: session.plannedSessionId, status: 'completed' },
					{ id: 'session-composition-test-missed', status: 'missed' },
					{ id: 'session-composition-test-today', status: 'withheld' }
				]
			}
		]
	});
	expect(await db.getAllFromIndex('coaching.audit', 'planId', plan.id)).toContainEqual(
		expect.objectContaining({
			kind: 'plan-adapted',
			fromRevision: 4,
			toRevision: 5,
			explanation: expect.stringContaining('missed-session-no-make-up')
		})
	);
	const checkIn = await app.checkInWellness({ sleep: 2, fatigue: 2, stress: 2, soreness: 2 });
	expect(checkIn).toMatchObject({ ok: true, value: { soreness: 2 } });
	expect(await app.readAthleteInputs()).toMatchObject({
		ok: true,
		value: { wellness: { soreness: 2 }, coverage: null }
	});
	expect(await db.getAllFromIndex('coaching.audit', 'planId', plan.id)).toContainEqual(
		expect.objectContaining({
			kind: 'plan-adapted',
			fromRevision: 5,
			explanation: expect.stringContaining(
				'automatic-evidence-check: Coach checked the plan after the wellness check-in'
			)
		})
	);
	expect(await db.getAllFromIndex('coaching.audit', 'planId', plan.id)).toContainEqual(
		expect.objectContaining({
			kind: 'session-reviewed',
			planId: plan.id,
			plannedSessionId: session.plannedSessionId,
			recordingId: session.recordingId,
			plannedMinutes: 30,
			actualMinutes: 30,
			plannedTss: 35,
			actualTss: 40,
			tssDelta: 5
		})
	);
	expect(await db.get('persistence.migrations', 'workouts-001.ts')).toMatchObject({
		name: 'workouts-001.ts',
		appliedAt: expect.any(String)
	});
	expect(await db.count('workouts.items')).toBe(3);
	expect(await app.get('cadence')).toMatchObject({ ok: true, value: { minutes: 30 } });
	db.close();
});
