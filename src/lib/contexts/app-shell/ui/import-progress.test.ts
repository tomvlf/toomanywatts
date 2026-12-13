// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { formatRate, formatRemaining, MIN_ELAPSED_MS, progressView } from './import-progress';

it('labels both steps of an archive and the lone step of a single file', () => {
	const decoding = { phase: 'decoding', done: 0, total: 800, startedAt: 0 } as const;
	expect(progressView(decoding, 0, 2).label).toBe('Step 1 of 2: Reading activity files');
	expect(progressView({ ...decoding, phase: 'saving' }, 0, 2).label).toBe(
		'Step 2 of 2: Saving activities'
	);
	expect(progressView({ ...decoding, phase: 'saving', total: 1 }, 0, 1)).toEqual({
		label: 'Saving activities',
		count: '0 of 1 activity',
		rate: null,
		remaining: null
	});
});

it('measures nothing before work is done or the first second has passed', () => {
	const view = (done: number, now: number) =>
		progressView({ phase: 'decoding', done, total: 100, startedAt: 5_000 }, now, 2);
	expect(view(0, 60_000)).toMatchObject({ rate: null, remaining: null });
	expect(view(40, 5_000 + MIN_ELAPSED_MS - 1)).toMatchObject({ rate: null, remaining: null });
	expect(view(40, 5_000 + MIN_ELAPSED_MS)).toMatchObject({
		count: '40 of 100 activities',
		rate: '40 activities/s',
		remaining: 'A few seconds left'
	});
});

it('uses the phase average for the rate and the work left for the estimate', () => {
	// 120 of 800 in 10 s: 12/s, 680 left takes about 57 s, shown as a minute.
	expect(
		progressView({ phase: 'saving', done: 120, total: 800, startedAt: 1_000 }, 11_000, 2)
	).toEqual({
		label: 'Step 2 of 2: Saving activities',
		count: '120 of 800 activities',
		rate: '12 activities/s',
		remaining: 'About 1 min left'
	});
});

it('drops the estimate once a phase is complete but keeps its rate', () => {
	expect(
		progressView({ phase: 'decoding', done: 50, total: 50, startedAt: 0 }, 10_000, 2)
	).toMatchObject({ rate: '5 activities/s', remaining: null });
});

it('formats rates for fast, moderate and slow imports', () => {
	expect(formatRate(23.4)).toBe('23 activities/s');
	expect(formatRate(2.46)).toBe('2.5 activities/s');
	expect(formatRate(0.5)).toBe('30 activities/min');
	expect(formatRate(0.001)).toBe('1 activity/min');
});

it('rounds remaining time so it never pretends to be precise', () => {
	expect(formatRemaining(4)).toBe('A few seconds left');
	expect(formatRemaining(41)).toBe('About 45 s left');
	expect(formatRemaining(57)).toBe('About 1 min left');
	expect(formatRemaining(150)).toBe('About 3 min left');
	expect(formatRemaining(3_600)).toBe('About 1 h left');
	expect(formatRemaining(5_400)).toBe('About 1 h 30 min left');
});
