// SPDX-License-Identifier: Apache-2.0
/**
 * @file One tap on a label's mark accepts the app's suggestion: the same dated entry the
 * threshold sheet saves after Use and Save, without opening the sheet.
 */

import { formatDate } from '$lib/shared-kernel/format';
import { getSport } from '$lib/shared-kernel/sports';
import { formatPace } from '$lib/shared-kernel/units';
import type { Result } from '$lib/shared-kernel/types';
import type { ThresholdEditInput, ThresholdOverview } from '../../application/dto';
import type { LabelField } from './body-layout';
import { messages } from '../messages';

/** The name of the value a label holds, in words, lowercase for a sentence. */
const fieldName = (overview: ThresholdOverview, field: LabelField): string => {
	const m = messages();
	return field === 'hr'
		? m.threshold_heart_rate_lower
		: overview.unit === 'pace'
			? m.threshold_pace_lower
			: m.ftp;
};

/** A value as its label shows it: watts, the sport's own pace distance or bpm. */
const showValue = (overview: ThresholdOverview, field: LabelField, value: number): string => {
	if (field === 'hr') return `${value} bpm`;
	if (overview.unit === 'watts') return `${value} W`;
	const sport = getSport(overview.sport);
	return sport.ok ? formatPace(value, sport.value.paceMetres ?? 1000).replace(' min/', ' /') : '--';
};

/** UTC midnight as a date input holds it, such as 2026-12-26. */
const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);

/**
 * The edit that accepts the overview's suggestion for one label: the same entry the sheet
 * saves after Use and Save, dated as the suggestion dates it, so the value in effect changes
 * and the change is announced for rescoring. Null when there is nothing to accept: weight
 * never has a suggestion, and a value within 2% of the one in effect is not marked.
 */
export function acceptSuggestion(
	overview: ThresholdOverview,
	field: LabelField
): ThresholdEditInput | null {
	if (field === 'kg') return null;
	const suggestion = field === 'main' ? overview.suggestion : overview.hrSuggestion;
	if (!suggestion || suggestion.comparison === 'similar') return null;
	return {
		sport: overview.sport,
		effectiveFrom: isoDate(suggestion.effectiveFrom),
		field: field === 'hr' ? 'hr' : overview.unit === 'pace' ? 'paceSeconds' : 'ftp',
		value: suggestion.value
	};
}

/** The mark on a label: the pill's words and the hidden rest of its accessible name. */
export function suggestionMark(
	overview: ThresholdOverview,
	field: LabelField
): Readonly<{ text: string; suffix: string }> | null {
	const m = messages();
	const input = acceptSuggestion(overview, field);
	if (!input || input.value === null) return null;
	return {
		text: m.use_value(showValue(overview, field, input.value)),
		suffix: m.as_your_new(fieldName(overview, field))
	};
}

/**
 * What one tap on the mark did, in plain words: the saved value with the date it counts
 * from, or the reason it was not saved. Null when there was nothing to accept.
 */
export function acceptNotice(
	overview: ThresholdOverview,
	field: LabelField,
	saved: Result<unknown>
): Readonly<{ ok: boolean; text: string }> | null {
	const m = messages();
	const input = acceptSuggestion(overview, field);
	if (!input || input.value === null) return null;
	if (!saved.ok) return { ok: false, text: saved.error };
	return {
		ok: true,
		text: m.saved_notice(
			fieldName(overview, field),
			showValue(overview, field, input.value),
			formatDate(input.effectiveFrom, 'date', 'UTC')
		)
	};
}
