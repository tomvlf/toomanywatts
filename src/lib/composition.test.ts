import { it, expect } from 'vitest';
import { application } from '$lib/composition';
import { openTrainingDB } from './contexts/persistence/infrastructure/database';
it('persists built-ins and records their schema migration', async () => {
	const app = await application();
	expect((await app.list()).ok).toBe(true);
	expect(await app.coachOverview()).toMatchObject({ ok: true, value: null });
	const db = await openTrainingDB();
	const recordedAt = Date.UTC(2026, 0, 1);
	await db.put('analysis.recordings', {
		id: 'coaching-recording-test',
		recordedAt,
		durationMinutes: 30,
		tss: 40
	});
	expect(await app.readRecordingForCoaching('coaching-recording-test')).toEqual({
		ok: true,
		value: { id: 'coaching-recording-test', durationMinutes: 30, tss: 40 }
	});
	expect(await app.readCoachingAdaptationEvidence(recordedAt, recordedAt)).toMatchObject({
		ok: true,
		value: {
			recordings: [{ id: 'coaching-recording-test', recordedAt, durationMinutes: 30, tss: 40 }],
			recordingsComplete: false,
			wellness: [],
			wellnessComplete: false
		}
	});
	expect(await db.get('persistence.migrations', 'workouts-001.ts')).toMatchObject({
		name: 'workouts-001.ts',
		appliedAt: expect.any(String)
	});
	expect(await db.count('workouts.items')).toBe(3);
	expect(await app.get('cadence')).toMatchObject({ ok: true, value: { minutes: 30 } });
	db.close();
});
