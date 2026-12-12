// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { PreviewSavedEffortFtp } from './PreviewSavedEffortFtp';

it('uses only the chosen test duration and applies its own conversion', () => {
	const efforts = { eightMinuteWatts: 260, twentyMinuteWatts: 240 };
	expect(PreviewSavedEffortFtp(efforts, 'eight-minute')).toMatchObject({
		ok: true,
		value: { watts: 234, bestMeanWatts: 260, seconds: 480 }
	});
	expect(PreviewSavedEffortFtp(efforts, 'twenty-minute')).toMatchObject({
		ok: true,
		value: { watts: 228, bestMeanWatts: 240, seconds: 1200 }
	});
});

it('never substitutes a different duration or reports invalid saved power as an estimate', () => {
	const efforts = { eightMinuteWatts: null, twentyMinuteWatts: 240 };
	expect(PreviewSavedEffortFtp(efforts, 'eight-minute')).toEqual({ ok: true, value: null });
	expect(PreviewSavedEffortFtp({ ...efforts, eightMinuteWatts: 0 }, 'eight-minute')).toEqual({
		ok: true,
		value: null
	});
	expect(PreviewSavedEffortFtp({ ...efforts, eightMinuteWatts: Infinity }, 'eight-minute').ok).toBe(
		false
	);
});
