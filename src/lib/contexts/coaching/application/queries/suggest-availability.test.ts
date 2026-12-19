// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { memoryDoneActivityReader } from '../../domain/memory';
import { SuggestAvailability } from './suggest-availability';

const localDay = (at: number) => new Date(at).toISOString().slice(0, 10);

it('reads saved activities on the local day and reports a failed read', async () => {
	const clock = fixedClock(Date.parse('2026-12-16T10:00:00Z'));
	expect(
		await SuggestAvailability(memoryDoneActivityReader([]), clock, localDay)(['ride'])
	).toEqual({ ok: true, value: [] });
	expect(
		await SuggestAvailability({ list: async () => err('disk') }, clock, localDay)(['ride'])
	).toEqual({ ok: false, error: 'Cannot read your saved activities: disk' });
	expect(
		(await SuggestAvailability(memoryDoneActivityReader([]), fixedClock(NaN), localDay)(['ride']))
			.ok
	).toBe(false);
});
