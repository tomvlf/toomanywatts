// SPDX-License-Identifier: Apache-2.0
import { deleteDB, openDB } from 'idb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { analysisSettled } from './analysis-settled.local';
import { withTrainingDB } from './db';

beforeEach(() => {
	const values = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key)
	});
});
afterEach(async () => {
	await deleteDB('tmw');
	vi.unstubAllGlobals();
});

it('holds until an activity, a track or a job is written', async () => {
	const settled = analysisSettled();
	await withTrainingDB((db) => db.count('analysis.jobs'));
	await settled.watch()('v1');
	expect(await settled.holds('v1')).toBe(true);
	expect(await settled.holds('v2')).toBe(false);
	await withTrainingDB((db) => db.put('analysis.thresholds', { id: 't' } as never));
	expect(await settled.holds('v1')).toBe(true);
	await withTrainingDB((db) => db.put('analysis.recordings', { id: 'a', sport: 'ride' }));
	expect(await settled.holds('v1')).toBe(false);
});

it('does not remember a check that a write overtook, and works without local storage', async () => {
	const settled = analysisSettled();
	const remember = settled.watch();
	await withTrainingDB((db) => db.put('analysis.recordings', { id: 'a', sport: 'ride' }));
	await remember('v1');
	expect(await settled.holds('v1')).toBe(false);
	vi.stubGlobal('localStorage', undefined);
	await settled.watch()('v1');
	expect(await settled.holds('v1')).toBe(false);
});

it('notices rows written by a tab that announces nothing', async () => {
	const settled = analysisSettled();
	await settled.watch()('v1');
	expect(await settled.holds('v1')).toBe(true);
	const other = await openDB('tmw');
	await other.put('analysis.recordings', { id: 'a', sport: 'ride' });
	other.close();
	expect(await settled.holds('v1')).toBe(false);
});
