// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { localPoolProgress } from './pool-progress.local';

function storage() {
	const rows = new Map<string, string>();
	return {
		rows,
		getItem: (key: string) => rows.get(key) ?? null,
		setItem: (key: string, value: string) => void rows.set(key, value),
		removeItem: (key: string) => void rows.delete(key)
	};
}
const today = () => '2027-01-01';

describe('localPoolProgress', () => {
	it('keeps completed steps on this device and clamps them to the workout', () => {
		const local = storage();
		const progress = localPoolProgress(today, () => local);
		expect(progress.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
		expect(progress.write('library:swim', 3, 8)).toMatchObject({ ok: true, value: 3 });
		expect(localPoolProgress(today, () => local).read('library:swim', 8)).toMatchObject({
			ok: true,
			value: 3
		});
		expect(progress.write('library:swim', 99, 8)).toMatchObject({ ok: true, value: 8 });
		expect(progress.read('library:swim', 4)).toMatchObject({ ok: true, value: 4 });
		expect(progress.clear('library:swim')).toMatchObject({ ok: true });
		expect(progress.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
	});

	it('starts the same swim at its first step again on another day', () => {
		const local = storage();
		localPoolProgress(today, () => local).write('library:swim', 8, 8);
		const nextWeek = localPoolProgress(
			() => '2027-01-08',
			() => local
		);
		expect(nextWeek.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
		nextWeek.write('library:swim', 2, 8);
		expect(nextWeek.read('library:swim', 8)).toMatchObject({ ok: true, value: 2 });
		expect(local.rows.size).toBe(1);
	});

	it('treats malformed values as no progress', () => {
		const local = storage();
		const progress = localPoolProgress(today, () => local);
		for (const value of ['not-a-number', '3', '2027-01-01', '2027-01-01 much']) {
			local.setItem('tmw:pool-progress:library%3Aswim', value);
			expect(progress.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
		}
		expect(progress.write('library:swim', Number.NaN, 8)).toMatchObject({ ok: true, value: 0 });
	});

	it('reports missing and blocked storage for every action', () => {
		const blocked = () => {
			throw new Error('blocked');
		};
		for (const local of [
			() => undefined,
			() => ({ getItem: blocked, setItem: blocked, removeItem: blocked })
		]) {
			const progress = localPoolProgress(today, local);
			expect(progress.read('x', 1).ok).toBe(false);
			expect(progress.write('x', 1, 1).ok).toBe(false);
			expect(progress.clear('x').ok).toBe(false);
		}
	});
});
