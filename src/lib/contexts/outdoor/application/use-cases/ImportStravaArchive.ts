// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
import { err, ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { EventBus } from '$lib/shared-kernel/events';
import type { ImportEntry, ImportedActivity, Track } from '../../domain/model';
import type { StravaImporter } from '../../domain/ports';
import type { ImportedActivityStore, ImportedBundle } from '../dto';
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

/** A stored activity's 20-minute best (null without one), reported with ImportFinished. */
type ImportedEffort = {
	recordingId: ID;
	sport: ImportedActivity['sport'];
	startedAt: number;
	twentyMinuteWatts: number | null;
};

/** One entry's outcome in manifest order; a stored-ready one is filled in once saved. */
type Outcome =
	| { kind: 'imported'; track?: ID; effort?: ImportedEffort }
	| { kind: 'duplicate' | 'skipped' | 'failed'; filename: string | null; reason: string };

/**
 * Import one Strava bulk export archive or a single activity file. Every entry is decoded
 * off the main thread and arrives in batches; each batch is normalized to Recordings with
 * their optional Tracks, checked against the stored (startedAt, sport) identities and
 * committed in one transaction, then released before the next batch is decoded further.
 * Memory therefore stays flat however large the archive is. A batch that cannot be
 * committed is retried one activity at a time, so a single bad entry fails alone with its
 * reason. Refused entries are counted and reported, never hidden; progress events for both
 * phases (decoding the first rows, then storing each entry) let the UI update without
 * polling. Once storing began, ImportFinished always follows, also after a failure.
 */
export const ImportStravaArchive =
	(deps: {
		importer: StravaImporter;
		store: ImportedActivityStore;
		bus: EventBus;
		newId: () => ID;
	}) =>
	async (input: { source: ImportSource }): Promise<Result<ImportSummary>> => {
		// Identities first: duplicates must be known before the first batch arrives.
		const identities = await deps.store.identities();
		if (!identities.ok) return identities;
		const seen = new Set(identities.value.map((row) => `${row.startedAt}:${sportId(row.sport)}`));
		let imported = 0;
		let duplicates = 0;
		let skipped = 0;
		let failed = 0;
		let done = 0;
		let total: number | null = null;
		const reasons: { filename: string | null; reason: string }[] = [];
		const efforts: ImportedEffort[] = [];
		const finished = () =>
			deps.bus.emit('ImportFinished', { imported, duplicates, skipped, failed, efforts });

		const begin = (count: number) => {
			if (total !== null) return;
			total = count;
			deps.bus.emit('ImportStarted', { total });
		};

		/** Commit the batch at once, or each bundle alone to find the ones that fail. */
		const commit = async (bundles: readonly ImportedBundle[]): Promise<Result<void>[]> => {
			if (!bundles.length) return [];
			const together = await deps.store.saveAll(bundles);
			if (together.ok || bundles.length === 1) return bundles.map(() => together);
			const alone: Result<void>[] = [];
			for (const bundle of bundles) alone.push(await deps.store.saveAll([bundle]));
			return alone;
		};

		const store = async (entries: readonly ImportEntry[], count: number) => {
			begin(count);
			const outcomes: Outcome[] = [];
			const pending: { at: number; identity: string; filename: string; bundle: ImportedBundle }[] =
				[];
			for (const entry of entries) {
				if (!entry.ok) {
					outcomes.push({ kind: entry.kind, filename: entry.filename, reason: entry.reason });
					continue;
				}
				const { activity } = entry;
				const identity = `${activity.startedAt}:${sportId(activity.sport)}`;
				if (seen.has(identity)) {
					outcomes.push({
						kind: 'duplicate',
						filename: activity.filename,
						reason: 'Already imported.'
					});
					continue;
				}
				// Claimed now so a repeat later in the archive counts as a duplicate.
				seen.add(identity);
				const trackId = activity.segments.length ? deps.newId() : undefined;
				const track: Track | undefined =
					trackId !== undefined
						? {
								id: trackId,
								sport: activity.sport,
								startedAt: activity.startedAt,
								status: 'saved',
								segments: activity.segments
							}
						: undefined;
				const recording = toRecording(activity, deps.newId(), trackId);
				pending.push({
					at: outcomes.length,
					identity,
					filename: activity.filename,
					bundle: { recording, track }
				});
				outcomes.push({
					kind: 'imported',
					track: trackId,
					effort: {
						recordingId: recording.id,
						sport: activity.sport,
						startedAt: activity.startedAt,
						twentyMinuteWatts: activity.twentyMinuteWatts
					}
				});
			}
			const saved = await commit(pending.map(({ bundle }) => bundle));
			for (const [index, { at, identity, filename }] of pending.entries()) {
				const result = saved[index];
				if (result.ok) continue;
				// Not stored: a later copy of the same activity may still be imported.
				seen.delete(identity);
				outcomes[at] = { kind: 'failed', filename, reason: result.error };
			}
			for (const outcome of outcomes) {
				if (outcome.kind === 'imported') {
					imported++;
					if (outcome.effort) efforts.push(outcome.effort);
					// Saved tracks join the same pipeline as a recorded ride's track.
					if (outcome.track !== undefined) deps.bus.emit('TrackSaved', { id: outcome.track });
				} else {
					if (outcome.kind === 'duplicate') duplicates++;
					else if (outcome.kind === 'skipped') skipped++;
					else failed++;
					reasons.push({ filename: outcome.filename, reason: outcome.reason });
				}
				done++;
				deps.bus.emit('ImportProgress', { done, total: total ?? count });
			}
		};

		let decoded: Result<void>;
		if ('zip' in input.source) {
			decoded = await deps.importer.archive(input.source.zip, store, (progress) => {
				// Decoding and storing interleave; once storing shows, its count is the progress.
				if (total === null) deps.bus.emit('ImportDecoding', { ...progress });
			});
		} else {
			const file = await deps.importer.file(input.source.file.name, input.source.file.bytes);
			if (file.ok) await store([file.value], 1);
			decoded = file.ok ? ok(undefined) : file;
		}
		if (!decoded.ok) {
			if (total === null) return decoded;
			finished();
			return err(
				imported
					? `${decoded.error} ${imported} ${imported === 1 ? 'activity was' : 'activities were'} stored before the import stopped; importing the same file again skips them.`
					: decoded.error
			);
		}
		// An archive without manifest rows still starts and finishes honestly.
		begin(0);
		finished();
		return ok({ imported, duplicates, skipped, failed, reasons });
	};
