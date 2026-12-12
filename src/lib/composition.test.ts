import { it, expect } from 'vitest';
import { application, bus } from '$lib/composition';
import { openTrainingDB } from './contexts/persistence/infrastructure/database';
it('persists built-ins and records their schema migration', async () => {
	const app = await application();
	expect((await app.list()).ok).toBe(true);
	expect(await app.coachOverview()).toMatchObject({ ok: true, value: null });
	const received = new Promise((resolve) => bus.on('SessionSaved', resolve));
	const session = {
		id: 'ride-composition-test',
		recordingId: 'recording-composition-test',
		mode: 'indoor' as const,
		planId: 'plan-composition-test',
		plannedSessionId: 'session-composition-test'
	};
	expect(await app.saveSession(session)).toMatchObject({ ok: true });
	expect(await received).toEqual({
		id: session.recordingId,
		planId: session.planId,
		plannedSessionId: session.plannedSessionId
	});
	const db = await openTrainingDB();
	expect(await db.get('riding.sessions', session.id)).toEqual(session);
	expect(await db.get('persistence.migrations', 'workouts-001.ts')).toMatchObject({
		name: 'workouts-001.ts',
		appliedAt: expect.any(String)
	});
	expect(await db.count('workouts.items')).toBe(3);
	expect(await app.get('cadence')).toMatchObject({ ok: true, value: { minutes: 30 } });
	db.close();
});
