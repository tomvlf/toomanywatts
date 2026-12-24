// SPDX-License-Identifier: Apache-2.0
// The words of one training zone's range, shared by the Athlete page's zones table and sheet.
// Extracted from the old TrainingZones component; pace reads slowest to fastest.
import { formatPace } from '$lib/shared-kernel/units';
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
	const clock = (seconds: number) => formatPace(seconds).replace(' min/km', '');
	return `${clock(zone.low)}–${formatPace(zone.high)}`;
}

/** The range text for a zone set's kind. */
export function zoneRange(kind: 'power' | 'pace' | 'heartRate', zone: TrainingZone): string {
	return kind === 'power' ? wattsRange(zone) : kind === 'pace' ? paceRange(zone) : bpmRange(zone);
}
