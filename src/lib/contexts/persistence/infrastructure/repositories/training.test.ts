// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { PlanDto } from '../../../coaching/application/dto';
import { withTrainingDB } from '../db';
import { readBackupSource } from '../backup';
import { decodeBackup, encodeBackup } from '../workers/backup.codec.worker';
import {
	conversationRepository,
	planRepository,
	recordingRepository,
	routeRepository,
	trackRepository
} from './training';

afterEach(async () => deleteDB('tmw'));

it('reads each aggregate from its own store across connections', async () => {
	const id = 'same-id';
	const conversation = { id, messages: [] };
	const recording = { id, trackId: id };
	const route = { id, path: [{ lat: 51.2, lng: 4.4 }] };
	const track = { id, points: [null, { lat: 51.3, lng: 4.5 }] };
	await withTrainingDB(async (db) => {
		await db.put('ai-chat.conversations', conversation);
		await db.put('analysis.recordings', recording);
		await db.put('outdoor.routes', route);
		await db.put('outdoor.tracks', track);
	});
	expect(await conversationRepository().get(id)).toEqual(conversation);
	expect(await recordingRepository().list()).toEqual([{ ...recording, sport: 'ride' }]);
	// Legacy outdoor rows are upgraded on read: sport defaults to ride and flat points
	// with null separators become segment boundaries.
	expect(await routeRepository().get(id)).toEqual({
		id,
		name: null,
		sport: 'ride',
		segments: [[{ lat: 51.2, lng: 4.4, alt: null, time: null }]]
	});
	expect(await trackRepository().list()).toEqual([
		{
			id,
			sport: 'ride',
			startedAt: 0,
			status: 'saved',
			segments: [{ points: [{ lat: 51.3, lng: 4.5 }] }]
		}
	]);
});

const plan: PlanDto = {
	id: 'plan',
	goal: { id: 'goal', name: 'Club ride', date: '2026-03-01', priority: 'B' },
	startDate: '2026-01-01',
	generatedAt: 0,
	revision: 1,
	phase: 'base',
	periodization: 'linear',
	volumeTier: 'low',
	availability: [],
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
	weeks: [],
	workoutIds: [],
	appliedRules: []
};

it('persists plan and audit together and never leaves an orphaned plan or overwrites an existing one', async () => {
	const repo = planRepository();
	const audit = {
		id: 'audit',
		planId: plan.id,
		at: 0,
		kind: 'plan-generated' as const,
		confidence: plan.confidence,
		explanation: 'Initial plan.',
		appliedRules: []
	};
	expect(await repo.saveGenerated(plan, audit)).toEqual(ok(undefined));
	expect(await planRepository().get(plan.id)).toEqual(ok(plan));
	expect(await repo.listAudit(plan.id)).toEqual(ok([audit]));
	expect(await repo.saveGenerated({ ...plan, revision: 2 }, audit)).toEqual(
		err('Plan plan already exists.')
	);
	const other = { ...plan, id: 'other' };
	expect((await repo.saveGenerated(other, { ...audit, planId: other.id })).ok).toBe(false);
	expect(await repo.get(other.id)).toEqual(ok(null));
	expect(await repo.listAudit(other.id)).toEqual(ok([]));
	expect(await repo.get(plan.id)).toEqual(ok(plan));
	const encoded = await encodeBackup(await readBackupSource('2026-01-01T00:00:00.000Z'));
	const restored = await decodeBackup(encoded.bytes);
	expect(restored.data['coaching.plan']).toEqual([plan]);
	expect(restored.data['coaching.audit']).toEqual([audit]);
});
