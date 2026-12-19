// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StoredClimb } from '../../domain/terrain/rows';
import { readClimbs } from './climbs';
import type { NamedClimbAttemptRepository } from '../../domain/ports';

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
	async (): Promise<Result<string>> => {
		const found = await readClimbs(climbs)();
		if (!found.ok) return err(`Cannot export climbs: ${found.error}`);
		const attempts = namedAttempts ? await namedAttempts.list() : [];
		const local = found.value.filter((item) => item.trackId);
		return ok(
			[
				columns.join(','),
				...found.value.map((climb) => {
					const named = attempts.find((attempt) => {
						if (attempt.trackId !== climb.trackId) return false;
						const overlap =
							Math.min(climb.endIdx, attempt.endIdx) -
							Math.max(climb.startIdx, attempt.startIdx) +
							1;
						const length = attempt.endIdx - attempt.startIdx + 1;
						return overlap >= Math.ceil(length * 0.5);
					});
					const position = local
						.filter((item) => item.trackId === climb.trackId)
						.sort((a, b) => a.startIdx - b.startIdx)
						.findIndex((item) => item.id === climb.id);
					const fallback = `Climb ${position >= 0 ? position + 1 : 1}`;
					return row(climb, named?.name ?? fallback);
				})
			].join('\r\n')
		);
	};
