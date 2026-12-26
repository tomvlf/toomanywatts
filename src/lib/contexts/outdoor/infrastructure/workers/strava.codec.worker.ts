// SPDX-License-Identifier: Apache-2.0
/**
 * @file The worker that reads activity files and archives.
 */

import {
	MAX_NAME_LENGTH,
	decodeStravaFile,
	openStravaZip,
	type StravaActivityFile,
	type StravaArchiveEntry
} from '$lib/formats/strava';
import type { ByteSource } from '$lib/formats/zip';
import { defaultSport, type SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { ImportEntry } from '../../domain/model';
import { importedFromFit, importedFromGpx } from '../../domain/services/imported';
import { ok, type Result } from '$lib/shared-kernel/types';

/** How many decoded entries, and how many samples plus track points, one batch may hold. */
export type BatchLimits = Readonly<{ entries: number; points: number }>;

/**
 * A batch closes at whichever limit it reaches first. Points bound memory and the main
 * thread's per-batch storage work: one long ride can fill a batch alone, while short or
 * refused entries fill it by count.
 */
export const BATCH_LIMITS: BatchLimits = Object.freeze({ entries: 20, points: 100_000 });

/** One import request: a bulk export archive or a single activity file. */
export type StravaRequest =
	/** The chosen file, with other limits in tests. */
	{ zip: Blob; limits?: BatchLimits } | { file: { name: string; bytes: Uint8Array } };

/** Only workers have it, so the DOM types leave it out. */
declare const FileReaderSync: new () => { readAsArrayBuffer(blob: Blob): ArrayBuffer };

/** Read the chosen file from disk piece by piece; photos and videos in it are never touched. */
const fileSource = (file: Blob): ByteSource => ({
	size: file.size,
	read: (start, end) =>
		new Uint8Array(new FileReaderSync().readAsArrayBuffer(file.slice(start, end)))
});

/** The main thread took the last batch: decode the next one. */
export type StravaAck = { next: true };

/** Decode progress of an archive: manifest rows decoded or refused so far, of all rows. */
export type StravaProgress = { progress: { done: number; total: number } };

/** A full batch of an archive's entries; the worker waits for a StravaAck before going on. */
export type StravaBatch = { batch: readonly ImportEntry[]; total: number };

/**
 * Everything the worker posts: progress and batches while it decodes, then exactly one
 * final Result carrying the entries not yet sent (a single file's one entry).
 */
export type StravaReply = StravaProgress | StravaBatch | Result<readonly ImportEntry[]>;

/** At most this often (ms) a progress message crosses to the main thread, plus first and last. */
export const PROGRESS_INTERVAL_MS = 200;

/**
 * A single file carries no manifest row, so its own metadata decides the sport and a
 * file without one defaults to ride, like every legacy record.
 */
function fileSport(file: StravaActivityFile): SportId {
	return file.kind === 'fit'
		? (file.activity.sport ?? defaultSport)
		: (file.route.sport ?? defaultSport);
}

/** Normalize one decoded file to a stored-ready activity, or keep the honest failure. */
function normalize(filename: string, sport: SportId, file: StravaActivityFile): ImportEntry {
	if (file.kind === 'fit') return importedFromFit(filename, sport, file.activity);
	return importedFromGpx(filename, sport, file.route);
}

/** Give a stored-ready activity its title and kind; a blank title is no title. */
function described(
	entry: ImportEntry,
	name: string | null,
	kind: ActivityKind | null
): ImportEntry {
	if (!entry.ok) return entry;
	const title = name?.trim().slice(0, MAX_NAME_LENGTH);
	return {
		...entry,
		activity: { ...entry.activity, ...(title && { name: title }), ...(kind && { kind }) }
	};
}

/** Manifest facts become skipped entries; missing or corrupt files become failed entries. */
function toEntry(row: StravaArchiveEntry): ImportEntry {
	if (!row.ok) return { ok: false, kind: row.kind, filename: row.filename, reason: row.reason };
	return described(normalize(row.filename, row.sport, row.file), row.name, row.kind);
}

/** The memory an entry holds while it waits to be stored. */
function weight(entry: ImportEntry): number {
	if (!entry.ok) return 0;
	let points = entry.activity.samples.length;
	for (const segment of entry.activity.segments) points += segment.points.length;
	return points;
}

/**
 * Forward decode progress without flooding the main thread: the first report (the total is
 * known), the last one (all rows done) and otherwise at most one per interval.
 */
function throttledProgress(post: (reply: StravaReply) => void) {
	let last = -Infinity;
	return (done: number, total: number) => {
		const now = performance.now();
		if (done !== 0 && done !== total && now - last < PROGRESS_INTERVAL_MS) return;
		last = now;
		post({ progress: { done, total } });
	};
}

/** An archive being decoded: where it stopped, and how to report. */
type Job = {
	/** The activities that still have to be read. */
	rows: Iterator<StravaArchiveEntry>;
	/** How many there are. */
	total: number;
	/** How many are finished. */
	done: number;
	/** How large a batch may be. */
	limits: BatchLimits;
	/** Hears how far it is. */
	progress: (done: number, total: number) => void;
};

/** The archive being read; null when there is none. */
let job: Job | null = null;

/**
 * Decode rows until a batch is full, post it and stop; an ack resumes here. At most one
 * batch waits in this worker and one is stored on the main thread, so memory stays flat
 * however many activities the archive holds.
 */
function pump(current: Job, post: (reply: StravaReply) => void) {
	const batch: ImportEntry[] = [];
	let points = 0;
	for (;;) {
		const step = current.rows.next();
		if (step.done) {
			job = null;
			post(ok(batch));
			return;
		}
		const entry = toEntry(step.value);
		batch.push(entry);
		points += weight(entry);
		current.done++;
		current.progress(current.done, current.total);
		if (batch.length >= current.limits.entries || points >= current.limits.points) {
			post({ batch, total: current.total });
			return;
		}
	}
}

/**
 * Decode one request so the main thread never inflates archives or parses activity
 * files. An archive streams in batches; a single file answers at once.
 */
function start(request: StravaRequest, post: (reply: StravaReply) => void) {
	if ('file' in request) {
		const decoded = decodeStravaFile(request.file.name, request.file.bytes);
		post(
			ok([
				decoded.ok
					? described(
							normalize(request.file.name, fileSport(decoded.value), decoded.value),
							decoded.value.kind === 'fit' ? null : decoded.value.route.name,
							decoded.value.kind === 'fit' ? (decoded.value.activity.kind ?? null) : null
						)
					: { ok: false, kind: 'failed', filename: request.file.name, reason: decoded.error }
			])
		);
		return;
	}
	const archive = openStravaZip(fileSource(request.zip));
	if (!archive.ok) {
		post(archive);
		return;
	}
	const progress = throttledProgress(post);
	progress(0, archive.value.total);
	job = {
		rows: archive.value.entries(),
		total: archive.value.total,
		done: 0,
		limits: request.limits ?? BATCH_LIMITS,
		progress
	};
	pump(job, post);
}

self.onmessage = ({ data }: MessageEvent<StravaRequest | StravaAck>) => {
	/** Send an answer to the page. */
	const post = (reply: StravaReply) => self.postMessage(reply);
	if ('next' in data) {
		if (job) pump(job, post);
		return;
	}
	start(data, post);
};
