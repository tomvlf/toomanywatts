// SPDX-License-Identifier: Apache-2.0
/**
 * @file Imports activities from a Strava archive or a single file. It works in small batches, so even ten
 * years of rides fit in a phone's memory.
 */

import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import { err, ok } from '$lib/shared-kernel/types';
import { activityIdentities, activityIdentity } from '$lib/shared-kernel/activity-identity';
import { isBelievable } from '$lib/shared-kernel/believable-date';
import type { EventBus } from '$lib/shared-kernel/events';
import type { ImportEntry, ImportedActivity, Track } from '../../domain/model';
import type { StravaImporter } from '../../domain/ports';
import type { ActivityStart, EarlierDetails, ImportedActivityStore, ImportedBundle } from '../dto';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { Recording } from '../../../analysis/application/dto';
import '../../domain/events';

/**
 * One import request: a Strava bulk export archive or a single FIT/GPX activity file. A
 * file's title and kind come from its source (an Intervals.icu activity) and win over its own.
 */
export type ImportSource =
	/** An archive with many activities. */
	| Readonly<{ zip: Blob }>
	| Readonly<{
			/** One activity file. */
			file: { name: string; bytes: Uint8Array; title?: string; kind?: ActivityKind };
	  }>;

/** Honest import outcome; every refused entry keeps its filename and reason. */
export type ImportSummary = {
	/** How many were stored. */
	imported: number;
	/** Stored before, detected by (startedAt, sport). */
	duplicates: number;
	/** How many were left out for another reason. */
	skipped: number;
	/** How many could not be read or stored. */
	failed: number;
	/** How many of the failed ones were readable but could not be stored; none when absent. */
	unsaved?: number;
	/** Why, one line per activity. */
	reasons: readonly { filename: string | null; reason: string }[];
};

/** The stored analysis record of one imported activity; no load is invented on import. */
function toRecording(activity: ImportedActivity, id: ID, trackId: ID | undefined): Recording {
	return {
		id,
		...(activity.name && { name: activity.name }),
		...(activity.kind && { kind: activity.kind }),
		sport: activity.sport,
		...(activity.swim && { swim: activity.swim }),
		recordedAt: activity.startedAt,
		...(trackId !== undefined && { trackId }),
		durationMinutes: (activity.endedAt - activity.startedAt) / 60_000,
		samples: activity.samples
	};
}

/** A source's title and kind win over the file's own; a blank title is no title. */
function fromSource(
	entry: ImportEntry,
	source: Readonly<{ title?: string; kind?: ActivityKind }>
): ImportEntry {
	if (!entry.ok) return entry;
	const name = source.title?.trim() || entry.activity.name;
	const kind = source.kind ?? entry.activity.kind;
	return {
		...entry,
		activity: { ...entry.activity, ...(name && { name }), ...(kind && { kind }) }
	};
}

/** A stored activity's 20-minute best (null without one), reported with ImportFinished. */
type ImportedEffort = {
	/** The stored activity. */
	recordingId: ID;
	/** Its sport. */
	sport: ImportedActivity['sport'];
	/** Its start, in Unix milliseconds. */
	startedAt: number;
	/** The best average power over 20 minutes. */
	twentyMinuteWatts: number | null;
};

/** One entry's outcome in manifest order; a stored-ready one is filled in once saved. */
type Outcome =
	/** It was stored. */
	| { kind: 'imported'; filename: string | null; track?: ID; effort?: ImportedEffort }
	/** It was not, with the reason. */
	| { kind: 'duplicate' | 'skipped' | 'failed'; filename: string | null; reason: string };

/** What an import needs. */
type ImportDeps = Readonly<{
	/** Reads the files. */
	importer: StravaImporter;
	/** Stores the activities. */
	store: ImportedActivityStore;
	/** Announces the progress. */
	bus: EventBus;
	/** Makes a new unique name. */
	newId: () => ID;
	/** The current time, to notice a date that cannot be right. */
	clock: ClockPort;
}>;

/** Whether the activity is in a list of identities. */
const isIn = (known: ReadonlySet<string>, { startedAt, sport }: ImportedActivity) =>
	activityIdentities(startedAt, sport).some((identity) => known.has(identity));

/** The activities an import leaves alone, by their identity. */
type Known = Readonly<{
	/** Stored already; this run adds its own. */
	seen: Set<string>;
	/** Deleted by the athlete. */
	deleted: ReadonlySet<string>;
}>;

/**
 * One import run over one or more sources, announced once: ImportStarted when the first
 * entry is stored, and one ImportFinished on close carrying every stored activity's effort.
 * A run fed file by file (an Intervals.icu history) therefore holds the background analysis
 * and estimates FTP once for the whole run, as a Strava archive does, instead of once per
 * file against rides that are not analyzed yet.
 */
export type ImportSession = Readonly<{
	/** Import one source; the summary counts that source only. */
	import(source: ImportSource): Promise<Result<ImportSummary>>;
	/** End the run: ImportFinished follows once storing began, also after a failure. */
	close(): void;
}>;

/**
 * Open an import run. Every entry is decoded off the main thread and arrives in batches;
 * each batch is normalized to Recordings with their optional Tracks, checked against the
 * stored starts and sports and committed in one transaction, then released
 * before the next batch is decoded further. Memory therefore stays flat however large the
 * archive is. A batch that cannot be committed is retried one activity at a time, so a
 * single bad entry fails alone with its reason. Refused entries are counted and reported,
 * never hidden; progress events for both phases (decoding the first rows, then storing
 * each entry) let the UI update without polling.
 *
 * `leaveDeleted` passes over what the athlete deleted here: an import in the background must not
 * bring that back. A file the athlete chooses by hand is always imported.
 */
export const OpenImportSession =
	(deps: ImportDeps) =>
	async (options: Readonly<{ leaveDeleted?: boolean }> = {}): Promise<Result<ImportSession>> => {
		// Identities first: duplicates must be known before the first batch arrives, and
		// across every source of the run.
		const identities = await deps.store.identities();
		if (!identities.ok) return identities;
		const deleted = options.leaveDeleted ? await deps.store.deleted() : ok([]);
		if (!deleted.ok) return deleted;
		/** The identities of a list of activities. */
		const named = (rows: readonly ActivityStart[]) =>
			new Set(rows.map((row) => activityIdentity(row.startedAt, row.sport)));
		const known: Known = { seen: named(identities.value), deleted: named(deleted.value) };
		const run = { imported: 0, duplicates: 0, skipped: 0, failed: 0, done: 0, total: 0 };
		const efforts: ImportedEffort[] = [];
		let started = false;
		let closed = false;
		return ok({
			import: (source) =>
				importSource(deps, source, known, efforts, {
					progress: (count) => {
						run.done += count.done;
						deps.bus.emit('ImportProgress', { done: run.done, total: run.total });
					},
					begin: (total) => {
						run.total += total;
						if (started) return;
						started = true;
						deps.bus.emit('ImportStarted', { total: run.total });
					},
					counted: (summary) => {
						run.imported += summary.imported;
						run.duplicates += summary.duplicates;
						run.skipped += summary.skipped;
						run.failed += summary.failed;
					}
				}),
			/** Ends the import and tells the rest of the app the totals. */
			close() {
				if (closed || !started) return;
				closed = true;
				const { imported, duplicates, skipped, failed } = run;
				deps.bus.emit('ImportFinished', { imported, duplicates, skipped, failed, efforts });
			}
		});
	};

/**
 * Import one Strava bulk export archive or a single activity file as a run of its own.
 * Once storing began, ImportFinished always follows, also after a failure.
 */
export const ImportStravaArchive = (deps: ImportDeps) => {
	const open = OpenImportSession(deps);
	return async (input: { source: ImportSource }): Promise<Result<ImportSummary>> => {
		const session = await open();
		if (!session.ok) return session;
		try {
			return await session.value.import(input.source);
		} finally {
			session.value.close();
		}
	};
};

/** What the run wants to hear about each source. */
type SessionHooks = Readonly<{
	/** Storing began for this source with this many entries. */
	begin(total: number): void;
	/** So many entries are finished. */
	progress(count: { done: number }): void;
	/** The source is finished, with this result. */
	counted(summary: ImportSummary): void;
}>;

/**
 * Import one source: check each activity against what is stored, store it and count what happened.
 */
async function importSource(
	deps: ImportDeps,
	source: ImportSource,
	{ seen, deleted }: Known,
	efforts: ImportedEffort[],
	hooks: SessionHooks
): Promise<Result<ImportSummary>> {
	let imported = 0;
	let duplicates = 0;
	let skipped = 0;
	let failed = 0;
	let unsaved = 0;
	let total: number | null = null;
	/** Why activities were not stored. */
	const reasons: { filename: string | null; reason: string }[] = [];
	/** Titles and kinds for activities stored before without them, such as by an older version. */
	const earlier: EarlierDetails[] = [];
	/** Announce once how many entries there are. */
	const begin = (count: number) => {
		if (total !== null) return;
		total = count;
		hooks.begin(total);
	};

	/** Commit the batch at once, or each bundle alone to find the ones that fail. */
	const commit = async (bundles: readonly ImportedBundle[]): Promise<Result<readonly ID[]>[]> => {
		if (!bundles.length) return [];
		const together = await deps.store.saveAll(bundles);
		if (together.ok || bundles.length === 1) return bundles.map(() => together);
		const alone: Result<readonly ID[]>[] = [];
		for (const bundle of bundles) alone.push(await deps.store.saveAll([bundle]));
		return alone;
	};

	/** Store one batch, and note the outcome of each entry. */
	const store = async (entries: readonly ImportEntry[], count: number) => {
		begin(count);
		const outcomes: Outcome[] = [];
		/** New activities of this batch that still have to be stored. */
		const pending: { at: number; identity: string; filename: string; bundle: ImportedBundle }[] =
			[];
		for (const entry of entries) {
			if (!entry.ok) {
				outcomes.push({ kind: entry.kind, filename: entry.filename, reason: entry.reason });
				continue;
			}
			const { activity } = entry;
			const identity = activityIdentity(activity.startedAt, activity.sport);
			if (isIn(seen, activity)) {
				if (activity.name || activity.kind)
					earlier.push({
						startedAt: activity.startedAt,
						sport: activity.sport,
						...(activity.name && { name: activity.name }),
						...(activity.kind && { kind: activity.kind })
					});
				outcomes.push({
					kind: 'duplicate',
					filename: activity.filename,
					reason: 'Already imported.'
				});
				continue;
			}
			if (isIn(deleted, activity)) {
				outcomes.push({
					kind: 'skipped',
					filename: activity.filename,
					reason: 'Deleted on this device.'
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
				filename: activity.filename,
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
		for (const [index, { at, identity, filename, bundle }] of pending.entries()) {
			const result = saved[index];
			if (result.ok) {
				// Somebody else stored it since this run began, such as another tab.
				if (result.value.includes(bundle.recording.id))
					outcomes[at] = { kind: 'duplicate', filename, reason: 'Already imported.' };
				continue;
			}
			// Not stored: a later copy of the same activity may still be imported.
			seen.delete(identity);
			unsaved++;
			outcomes[at] = { kind: 'failed', filename, reason: result.error };
		}
		for (const outcome of outcomes) {
			if (outcome.kind === 'imported') {
				imported++;
				const at = outcome.effort?.startedAt;
				if (at !== undefined && !isBelievable(at, deps.clock.now()))
					reasons.push({
						filename: outcome.filename,
						reason: `Stored, but dated ${new Date(at).toISOString().slice(0, 10)}, which cannot be right. It does not count towards fitness or the coach.`
					});
				if (outcome.effort) efforts.push(outcome.effort);
				// Saved tracks join the same pipeline as a recorded ride's track.
				if (outcome.track !== undefined) deps.bus.emit('TrackSaved', { id: outcome.track });
			} else {
				if (outcome.kind === 'duplicate') duplicates++;
				else if (outcome.kind === 'skipped') skipped++;
				else failed++;
				reasons.push({ filename: outcome.filename, reason: outcome.reason });
			}
			hooks.progress({ done: 1 });
		}
	};

	let decoded: Result<void>;
	if ('zip' in source) {
		decoded = await deps.importer.archive(source.zip, store, (progress) => {
			// Decoding and storing interleave; once storing shows, its count is the progress.
			if (total === null) deps.bus.emit('ImportDecoding', { ...progress });
		});
	} else {
		const file = await deps.importer.file(source.file.name, source.file.bytes);
		if (file.ok) await store([fromSource(file.value, source.file)], 1);
		decoded = file.ok ? ok(undefined) : file;
	}
	if (earlier.length) {
		const completed = await deps.store.completeEarlier(earlier);
		if (!completed.ok)
			reasons.push({
				filename: null,
				reason: `Titles and kinds of activities imported before could not be added: ${completed.error}`
			});
	}
	const summary = {
		imported,
		duplicates,
		skipped,
		failed,
		...(unsaved && { unsaved }),
		reasons
	};
	hooks.counted(summary);
	if (!decoded.ok) {
		if (total === null) return decoded;
		return err(
			imported
				? `${decoded.error} ${imported} ${imported === 1 ? 'activity was' : 'activities were'} stored before the import stopped; importing the same file again skips them.`
				: decoded.error
		);
	}
	// An archive without manifest rows still starts and finishes honestly.
	begin(0);
	return ok(summary);
}
