// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import type { ThresholdOverview } from '$lib/contexts/analysis/application/dto';
import { setLocale } from '$lib/shared-kernel/locale';
import { movedEstimate } from './plan-signals';

afterEach(() => setLocale('en'));

/** What the app knows of a threshold, with these estimates. */
const view = (values: object) =>
	({
		sport: 'ride',
		unit: 'watts',
		usesHr: true,
		asOf: 0,
		primary: null,
		hr: null,
		suggestion: null,
		hrSuggestion: null,
		...values
	}) as unknown as ThresholdOverview;

describe('movedEstimate', () => {
	it('is silent without an estimate or when it is close to the value in use', () => {
		expect(movedEstimate(view({}))).toBeNull();
		expect(movedEstimate(view({ suggestion: { value: 250, comparison: 'similar' } }))).toBeNull();
	});
	it('names the power and the heart rate that moved, in the active language', () => {
		const moved = view({
			suggestion: { value: 247, comparison: 'higher' },
			hrSuggestion: { value: 167, comparison: 'lower' }
		});
		expect(movedEstimate(moved)?.text).toContain('FTP 247 W, threshold heart rate 167 bpm');
		setLocale('fr');
		expect(movedEstimate(moved)?.text).toContain('FTP 247 W, fréquence cardiaque seuil 167 bpm');
		setLocale('nl');
		expect(movedEstimate(moved)?.text).toContain('FTP 247 W, drempelhartslag 167 bpm');
	});
	it('writes a pace for a sport that is measured in pace', () => {
		const moved = view({
			sport: 'run',
			unit: 'pace',
			suggestion: { value: 270, comparison: 'higher' }
		});
		expect(movedEstimate(moved)?.text).toMatch(/threshold pace 4:30/);
	});
});
