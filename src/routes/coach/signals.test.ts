// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { readSignals } from './signals';

type App = Parameters<typeof readSignals>[0];
type Plan = Parameters<typeof readSignals>[1];

const plan = {
	evidence: { sport: 'ride' },
	availability: [{ day: 'monday', minutes: 60, sport: 'ride' }],
	weeks: []
} as unknown as Plan;
const form = { day: '2026-12-25', ctl: 50, atl: 60, tsb: -10 };
const app = (parts: object) =>
	({
		combinedForm: async () => ok(form),
		readThresholdOverview: async () => err('No thresholds.'),
		readAerobicSignals: async () => err('No heart rate.'),
		...parts
	}) as unknown as App;

it('keeps what could be read and says why the rest could not', async () => {
	expect(await readSignals(app({}), plan)).toEqual({
		form,
		aerobic: [],
		moved: [],
		formError: '',
		heartError: 'No heart rate.'
	});
});

it('reports a read that throws like one that fails', async () => {
	const combinedForm = async () => {
		throw new Error('Storage is closed.');
	};
	const read = await readSignals(app({ combinedForm }), plan);
	expect(read.form).toBeNull();
	expect(read.formError).toContain('Storage is closed.');
});
