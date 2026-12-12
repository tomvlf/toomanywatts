import { it, expect } from 'vitest';
import { application } from '$lib/composition';
import { openTrainingDB } from './contexts/persistence/infrastructure/database';
it('persists built-ins and records their schema migration', async () => {
	const app = await application();
	expect((await app.list()).ok).toBe(true);
	const db = await openTrainingDB();
	expect(await db.get('persistence.migrations', 'workouts-001.ts')).toMatchObject({
		name: 'workouts-001.ts',
		appliedAt: expect.any(String)
	});
	expect(await db.count('workouts.items')).toBe(3);
	expect(await app.get('cadence')).toMatchObject({ ok: true, value: { minutes: 30 } });
	db.close();
});
