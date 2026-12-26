// SPDX-License-Identifier: Apache-2.0
// The words of one training zone's range, shared by the Athlete page's zones table and sheet.
// Extracted from the old TrainingZones component; pace reads slowest to fastest.
import { formatClock, formatPace } from '$lib/shared-kernel/units';
import type { TrainingZone } from '../../application/dto';

/** Heart rate zone range in bpm; an open end reads "up to" or "and up". */
export function bpmRange(zone: TrainingZone): string {
	if (zone.low === null) return `up to ${zone.high} bpm`;
	if (zone.high === null) return `${zone.low} bpm and up`;
	return `${zone.low}–${zone.high} bpm`;
}

/** Power zone range in watts; an open end reads "up to" or "and up". */
export function wattsRange(zone: TrainingZone): string {
	if (zone.low === null) return `up to ${zone.high} W`;
	if (zone.high === null) return `${zone.low} W and up`;
	return `${zone.low}–${zone.high} W`;
}

/** Pace zone range per km; `low` is the slowest end and `high` the fastest. */
export function paceRange(zone: TrainingZone): string {
	if (zone.low === null) return `slower than ${formatPace(zone.high)}`;
	if (zone.high === null) return `faster than ${formatPace(zone.low)}`;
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
