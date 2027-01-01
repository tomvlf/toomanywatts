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

describe('localPoolProgress', () => {
	it('keeps completed steps on this device and clamps them to the workout', () => {
		const local = storage();
		const progress = localPoolProgress(() => local);
		expect(progress.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
		expect(progress.write('library:swim', 3, 8)).toMatchObject({ ok: true, value: 3 });
		expect(localPoolProgress(() => local).read('library:swim', 8)).toMatchObject({
			ok: true,
			value: 3
		});
		expect(progress.write('library:swim', 99, 8)).toMatchObject({ ok: true, value: 8 });
		expect(progress.read('library:swim', 4)).toMatchObject({ ok: true, value: 4 });
		expect(progress.clear('library:swim')).toMatchObject({ ok: true });
		expect(progress.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
	});

	it('treats malformed values as no progress and reports blocked storage', () => {
		const local = storage();
		local.setItem('tmw:pool-progress:library%3Aswim', 'not-a-number');
		const progress = localPoolProgress(() => local);
		expect(progress.read('library:swim', 8)).toMatchObject({ ok: true, value: 0 });
		expect(progress.write('library:swim', Number.NaN, 8)).toMatchObject({ ok: true, value: 0 });
		expect(localPoolProgress(() => undefined).read('x', 1).ok).toBe(false);
		expect(
			localPoolProgress(() => ({
				getItem: () => {
					throw new Error('blocked');
				},
				setItem: () => {},
				removeItem: () => {}
			})).read('x', 1).ok
		).toBe(false);
	});
});
