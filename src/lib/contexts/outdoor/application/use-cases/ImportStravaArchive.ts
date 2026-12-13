// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import { ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { EventBus } from '$lib/shared-kernel/events';
import type { ImportEntry, ImportedActivity, Track } from '../../domain/model';
import type { StravaImporter } from '../../domain/ports';
import type { ImportedActivityStore } from '../dto';
import type { Recording } from '../../../analysis/application/dto';
import '../../domain/events';

/** One import request: a Strava bulk export archive or a single FIT/GPX activity file. */
export type ImportSource =
	Readonly<{ zip: Uint8Array }> | Readonly<{ file: { name: string; bytes: Uint8Array } }>;

/** Honest import outcome; every refused entry keeps its filename and reason. */
export type ImportSummary = {
	imported: number;
	/** Stored before, detected by (startedAt, sport); a subset of the skipped count. */
	duplicates: number;
	skipped: number;
	failed: number;
	reasons: readonly { filename: string | null; reason: string }[];
};

/** The stored analysis record of one imported activity; no load is invented on import. */
function toRecording(activity: ImportedActivity, id: ID, trackId: ID | undefined): Recording {
	return {
		id,
		sport: activity.sport,
		recordedAt: activity.startedAt,
		...(trackId !== undefined && { trackId }),
		durationMinutes: (activity.endedAt - activity.startedAt) / 60_000,
		samples: activity.samples
	};
}

/**
 * Import one Strava bulk export archive or a single activity file. Every entry is decoded
 * off the main thread, normalized to a Recording with its optional Track, checked against
 * the stored (startedAt, sport) identities and committed atomically. Refused entries are
 * counted and reported, never hidden; progress events for both phases (decoding the
 * archive, then storing each entry) let the UI update without polling.
 */
export const ImportStravaArchive =
	(deps: {
		importer: StravaImporter;
		store: ImportedActivityStore;
		bus: EventBus;
		newId: () => ID;
	}) =>
	async (input: { source: ImportSource }): Promise<Result<ImportSummary>> => {
		const decoded =
			'zip' in input.source
				? await deps.importer.archive(input.source.zip, (progress) =>
						deps.bus.emit('ImportDecoding', { ...progress })
					)
				: await deps.importer.file(input.source.file.name, input.source.file.bytes);
		if (!decoded.ok) return decoded;
		// The single-file path decodes one entry; the archive path already holds the list.
		const entries: readonly ImportEntry[] = Array.isArray(decoded.value)
			? decoded.value
			: [decoded.value];
		const identities = await deps.store.identities();
		if (!identities.ok) return identities;
		const seen = new Set(identities.value.map((row) => `${row.startedAt}:${sportId(row.sport)}`));
		let imported = 0;
		let duplicates = 0;
		let skipped = 0;
		let failed = 0;
		const reasons: { filename: string | null; reason: string }[] = [];
		deps.bus.emit('ImportStarted', { total: entries.length });
		for (const [index, entry] of entries.entries()) {
			if (entry.ok) {
				const identity = `${entry.activity.startedAt}:${sportId(entry.activity.sport)}`;
				if (seen.has(identity)) {
					duplicates++;
					reasons.push({ filename: entry.activity.filename, reason: 'Already imported.' });
				} else {
					const trackId = entry.activity.segments.length ? deps.newId() : undefined;
					const track: Track | undefined =
						trackId !== undefined
							? {
									id: trackId,
									sport: entry.activity.sport,
									startedAt: entry.activity.startedAt,
									status: 'saved',
									segments: entry.activity.segments
								}
							: undefined;
					const saved = await deps.store.save(
						toRecording(entry.activity, deps.newId(), trackId),
						track
					);
					if (!saved.ok) {
						failed++;
						reasons.push({ filename: entry.activity.filename, reason: saved.error });
					} else {
						imported++;
						seen.add(identity);
						// Saved tracks join the same pipeline as a recorded ride's track.
						if (track) deps.bus.emit('TrackSaved', { id: track.id });
					}
				}
			} else {
				if (entry.kind === 'skipped') skipped++;
				else failed++;
				reasons.push({ filename: entry.filename, reason: entry.reason });
			}
			deps.bus.emit('ImportProgress', { done: index + 1, total: entries.length });
		}
		deps.bus.emit('ImportFinished', { imported, duplicates, skipped, failed });
		return ok({ imported, duplicates, skipped, failed, reasons });
	};
