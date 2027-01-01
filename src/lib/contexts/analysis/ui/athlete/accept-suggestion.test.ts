// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { ThresholdOverview } from '../../application/dto';
import { acceptNotice, acceptSuggestion, suggestionMark } from './accept-suggestion';

const overview = (more: Partial<ThresholdOverview>): ThresholdOverview => ({
	sport: 'ride',
	unit: 'watts',
	usesHr: true,
	asOf: Date.UTC(2026, 11, 12, 12),
	primary: null,
	hr: null,
	suggestion: null,
	hrSuggestion: null,
	...more
});

const suggested = (
	value: number,
	comparison: 'stronger' | 'weaker' | 'higher' | 'lower' | 'similar' = 'weaker'
) => ({
	value,
	effectiveFrom: Date.UTC(2026, 10, 2),
	comparison
});

it('maps a label and its suggestion to the edit the sheet would save', () => {
	expect(acceptSuggestion(overview({ suggestion: suggested(247) }), 'main')).toEqual({
		sport: 'ride',
		effectiveFrom: '2026-11-02',
		field: 'ftp',
		value: 247
	});
	expect(
		acceptSuggestion(
			overview({ sport: 'run', unit: 'pace', suggestion: suggested(270, 'stronger') }),
			'main'
		)
	).toEqual({ sport: 'run', effectiveFrom: '2026-11-02', field: 'paceSeconds', value: 270 });
	expect(acceptSuggestion(overview({ hrSuggestion: suggested(172, 'higher') }), 'hr')).toEqual({
		sport: 'ride',
		effectiveFrom: '2026-11-02',
		field: 'hr',
		value: 172
	});
});

it('has nothing to accept for weight, a missing suggestion or a similar value', () => {
	const view = overview({ suggestion: suggested(247), hrSuggestion: suggested(172) });
	expect(acceptSuggestion(view, 'kg')).toBeNull();
	expect(acceptSuggestion(overview({}), 'main')).toBeNull();
	expect(acceptSuggestion(overview({ suggestion: suggested(247, 'similar') }), 'main')).toBeNull();
	// The heart rate label reads its own suggestion, never the main one.
	expect(acceptSuggestion(overview({ suggestion: suggested(247) }), 'hr')).toBeNull();
});

it('words the mark as the use button, with the field named for screen readers', () => {
	expect(suggestionMark(overview({ suggestion: suggested(247) }), 'main')).toEqual({
		text: 'Use 247 W',
		suffix: ' as your new FTP'
	});
	expect(
		suggestionMark(
			overview({ sport: 'run', unit: 'pace', suggestion: suggested(270, 'stronger') }),
			'main'
		)
	).toEqual({ text: 'Use 4:30 /km', suffix: ' as your new threshold pace' });
	expect(
		suggestionMark(
			overview({ sport: 'swim', unit: 'pace', suggestion: suggested(1250, 'stronger') }),
			'main'
		)
	).toEqual({ text: 'Use 2:05 /100 m', suffix: ' as your new threshold pace' });
	expect(suggestionMark(overview({ hrSuggestion: suggested(172) }), 'hr')).toEqual({
		text: 'Use 172 bpm',
		suffix: ' as your new threshold heart rate'
	});
	expect(suggestionMark(overview({}), 'main')).toBeNull();
	expect(suggestionMark(overview({ suggestion: suggested(247) }), 'kg')).toBeNull();
});

it('reports what one tap saved, with its date, or why it did not save', () => {
	const view = overview({ suggestion: suggested(247) });
	expect(acceptNotice(view, 'main', ok(null))).toEqual({
		ok: true,
		text: 'Saved FTP 247 W from 2 Nov 2026'
	});
	expect(acceptNotice(view, 'main', err('Cannot read your threshold history.'))).toEqual({
		ok: false,
		text: 'Cannot read your threshold history.'
	});
	expect(acceptNotice(overview({}), 'main', ok(null))).toBeNull();
	expect(acceptNotice(overview({ hrSuggestion: suggested(172) }), 'hr', ok(null))?.text).toBe(
		'Saved threshold heart rate 172 bpm from 2 Nov 2026'
	);
});
