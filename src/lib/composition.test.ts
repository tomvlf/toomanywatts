import { it, expect } from 'vitest';
import { application, bus } from '$lib/composition';
import { openTrainingDB } from './contexts/persistence/infrastructure/database';
import type { Plan } from './contexts/coaching/domain/model';

const recordedAt = Date.UTC(2026, 0, 1);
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
			targetMinutes: 30,
			scheduledMinutes: 30,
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
				}
			],
			appliedRules: []
		}
	],
	workoutIds: ['cadence'],
	appliedRules: []
};

it('persists built-ins and records their schema migration', async () => {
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
	let stopReview = () => {};
	let stopError = () => {};
	const reviewResult = new Promise<
		| { ok: true; event: unknown }
		| { ok: false; message: string }
	>((resolve) => {
		stopReview = bus.on('SessionReviewed', (event) => {
			stopReview();
			stopError();
			resolve({ ok: true, event });
		});
		stopError = bus.on('pwa:error', (message) => {
			stopReview();
			stopError();
			resolve({ ok: false, message });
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
		value: { id: session.recordingId, sport: 'ride', durationMinutes: 30, tss: 40 }
	});
	expect(await app.readCoachingAdaptationEvidence(recordedAt, recordedAt)).toMatchObject({
		ok: true,
		value: {
			recordings: [{ id: session.recordingId, recordedAt, durationMinutes: 30, tss: 40 }],
			recordingsComplete: false,
			wellness: [],
			wellnessComplete: false
		}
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
