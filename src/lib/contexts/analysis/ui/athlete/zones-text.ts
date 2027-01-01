// SPDX-License-Identifier: Apache-2.0
// The words of one training zone's range, shared by the Athlete page's zones table and sheet.
// Extracted from the old TrainingZones component; pace reads slowest to fastest.
import { formatClock } from '$lib/shared-kernel/units';
import type { TrainingZone } from '../../application/dto';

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
