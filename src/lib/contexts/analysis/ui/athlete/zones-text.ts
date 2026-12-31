// SPDX-License-Identifier: Apache-2.0
// The words of one training zone's range, shared by the Athlete page's zones table and sheet.
// Extracted from the old TrainingZones component; pace reads slowest to fastest.
import { formatClock, formatPace } from '$lib/shared-kernel/units';
import type { TrainingZone } from '../../application/dto';
import { messages } from '../messages';

/** Heart rate zone range in bpm; an open end reads "up to" or "and up". */
export function bpmRange(zone: TrainingZone): string {
	const m = messages();
	if (zone.low === null) return m.bpm_up_to(String(zone.high));
	if (zone.high === null) return m.and_up_bpm(String(zone.low));
	return `${zone.low}–${zone.high} bpm`;
}

/** Power zone range in watts; an open end reads "up to" or "and up". */
export function wattsRange(zone: TrainingZone): string {
	const m = messages();
	if (zone.low === null) return m.watts_up_to(String(zone.high));
	if (zone.high === null) return m.watts_and_up(String(zone.low));
	return `${zone.low}–${zone.high} W`;
}

/** Pace zone range per km; `low` is the slowest end and `high` the fastest. */
export function paceRange(zone: TrainingZone): string {
	const m = messages();
	if (zone.low === null) return m.slower_than(formatPace(zone.high));
	if (zone.high === null) return m.faster_than(formatPace(zone.low));
	/** Writes a pace without its unit. */
	const clock = (seconds: number) => formatPace(seconds).replace(' min/km', '');
	return `${clock(zone.low)}–${formatPace(zone.high)}`;
}

/** The range text for a zone set's kind. */
export function zoneRange(kind: 'power' | 'pace' | 'heartRate', zone: TrainingZone): string {
	return kind === 'power' ? wattsRange(zone) : kind === 'pace' ? paceRange(zone) : bpmRange(zone);
}

/**
 * The range as the Your body table writes it, without units: "< 139", "140–193", "> 385". For
 * pace, slower is ">" and faster is "<", and the range reads fastest to slowest.
 */
export function zoneRangeShort(kind: 'power' | 'pace' | 'heartRate', zone: TrainingZone): string {
	if (kind === 'pace') {
		if (zone.low === null) return `> ${formatClock(zone.high!)}`;
		if (zone.high === null) return `< ${formatClock(zone.low)}`;
		return `${formatClock(zone.high)}–${formatClock(zone.low)}`;
	}
	if (zone.low === null) return `< ${zone.high}`;
	if (zone.high === null) return `> ${zone.low}`;
	return `${zone.low}–${zone.high}`;
}
