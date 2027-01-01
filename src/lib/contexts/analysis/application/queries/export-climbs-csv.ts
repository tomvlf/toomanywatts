// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes all climbs to a CSV file: a table that a spreadsheet can open.
 */

import { attempt, err, ok, type Result } from '$lib/shared-kernel/types';
import type { StoredClimb } from '../../domain/terrain/rows';
import { namedFor, readClimbs } from './climbs';
import type { NamedClimbAttemptRepository } from '../../domain/ports';

/** The names of the columns, in order. */
const columns = [
	'id',
	'name',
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
function row(climb: StoredClimb, name: string): string {
	const values = [
		climb.id,
		name,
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
	(climbs: Parameters<typeof readClimbs>[0], namedAttempts?: NamedClimbAttemptRepository) =>
	(): Promise<Result<string>> =>
		attempt('Cannot export climbs', async () => {
			const found = await readClimbs(climbs)();
			if (!found.ok) return err(`Cannot export climbs: ${found.error}`);
			const attempts = namedAttempts ? await namedAttempts.list() : [];
			/** The place of every climb on its own ride, counted from the start. */
			const places = new Map<string, number>();
			const counts = new Map<string, number>();
			for (const climb of [...found.value].sort((a, b) => a.startIdx - b.startIdx)) {
				const place = (counts.get(climb.trackId) ?? 0) + 1;
				counts.set(climb.trackId, place);
				places.set(climb.id, climb.trackId ? place : 1);
			}
			const rows = found.value.map((climb) =>
				row(climb, namedFor(climb, attempts)?.name ?? `Climb ${places.get(climb.id)}`)
			);
			return ok([columns.join(','), ...rows].join('\r\n'));
		});
