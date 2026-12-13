// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StoredClimb } from '../../domain/terrain/rows';
import { readClimbs } from './climbs';

const columns = [
	'id',
	'trackId',
	'startIdx',
	'endIdx',
	'startM',
	'endM',
	'lengthM',
	'gain',
	'loss',
	'avgGradePercent',
	'steepest100GradePercent',
	'steepest100StartM',
	'steepest100EndM',
	'steepest500GradePercent',
	'steepest500StartM',
	'steepest500EndM',
	'steepest1000GradePercent',
	'steepest1000StartM',
	'steepest1000EndM',
	'fiets',
	'category'
] as const;

/** Minimal CSV quoting: only what the value itself needs, never fabricated data. */
function cell(value: number | string | null): string {
	if (value == null) return '';
	const text = String(value);
	return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One climb as a CSV row, in the order of `columns`. */
function row(climb: StoredClimb): string {
	const values = [
		climb.id,
		climb.trackId,
		climb.startIdx,
		climb.endIdx,
		climb.startM,
		climb.endM,
		climb.lengthM,
		climb.gain,
		climb.loss,
		climb.avgGrade,
		climb.steepest100?.grade ?? null,
		climb.steepest100?.startM ?? null,
		climb.steepest100?.endM ?? null,
		climb.steepest500?.grade ?? null,
		climb.steepest500?.startM ?? null,
		climb.steepest500?.endM ?? null,
		climb.steepest1000?.grade ?? null,
		climb.steepest1000?.startM ?? null,
		climb.steepest1000?.endM ?? null,
		climb.fiets,
		climb.category
	];
	return values.map(cell).join(',');
}

/** Export every stored climb as CSV text for a local file download. */
export const exportClimbsCsv =
	(climbs: Parameters<typeof readClimbs>[0]) => async (): Promise<Result<string>> => {
		const found = await readClimbs(climbs)();
		if (!found.ok) return err(`Cannot export climbs: ${found.error}`);
		return ok([columns.join(','), ...found.value.map(row)].join('\r\n'));
	};
