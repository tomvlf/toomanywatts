// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import { defaultSport } from '$lib/shared-kernel/sports';
import type { Recording } from '../../analysis/application/dto';
import {
	OUTLINE_SHAPE,
	SUMMARY_SHAPE,
	outlineClimbs,
	summarizeRecording,
	type ClimbOutline,
	type RecordingSummary,
	type StoredClimb
} from '../../analysis/domain/ports';
import { withTrainingDB, type Schema } from './db';
import { withStorageWrite } from './write-lock';

/*
 * Small copies of what pages list. Every writer keeps them in its own transaction, so they
 * never lag behind. Each read also compares the row count with the original store: a digest
 * that is missing, of an older shape, or bypassed by some writer is not used, and is made
 * again in the background.
 */

/** The summaries of the activities that started in one UTC month. */
export type MonthDigest = Readonly<{
	id: string;
	shape: number;
	rows: readonly RecordingSummary[];
}>;
/** Every measured climb; `count` is the number of stored climbs it was made from. */
export type ClimbDigest = Readonly<{
	id: string;
	shape: number;
	count: number;
	rows: readonly ClimbOutline[];
}>;

const CLIMBS = 'climbs';
const MONTH = 'recordings:';
// ';' follows ':' in code-unit order, so this range is exactly the prefix.
const months = () => IDBKeyRange.bound(MONTH, 'recordings;', false, true);
/** Rows read per task while making a digest, so a long history never blocks the page. */
const PAGE = 100;

/** Supply a missing sport on read only; leave existing sport identifiers untouched. */
export function withSport<T extends { id: string }>(row: T) {
	return 'sport' in row ? row : { ...row, sport: defaultSport };
}

function monthOf(recordedAt: number | null | undefined): string {
	const at = new Date(recordedAt ?? NaN);
	return MONTH + (Number.isNaN(at.getTime()) ? 'undated' : at.toISOString().slice(0, 7));
}

type Writing = IDBPTransaction<Schema, StoreNames<Schema>[], 'readwrite'>;

/** Keep the summaries of these stored activities; call inside the transaction that stores them. */
export async function keepSummaries(tx: unknown, recordings: readonly Recording[]) {
	const store = (tx as Writing).objectStore('analysis.digests');
	const changed = new Map<string, Map<string, RecordingSummary>>();
	for (const recording of recordings) {
		const id = monthOf(recording.recordedAt);
		const rows = changed.get(id) ?? new Map<string, RecordingSummary>();
		rows.set(recording.id, summarizeRecording(withSport(recording)));
		changed.set(id, rows);
	}
	for (const [id, rows] of changed) {
		const stored = (await store.get(id)) as MonthDigest | undefined;
		const kept = stored?.shape === SUMMARY_SHAPE ? stored.rows : [];
		await store.put({
			id,
			shape: SUMMARY_SHAPE,
			rows: [...kept.filter((row) => !rows.has(row.id)), ...rows.values()]
		});
	}
}

/** Drop every summary, for a writer that changes activities all over the history. */
export const dropSummaries = (tx: unknown) =>
	(tx as Writing).objectStore('analysis.digests').delete(months());

/** Drop the climb outlines; call inside the transaction that changes climbs. */
export async function dropOutlines(tx: unknown) {
	await (tx as Writing).objectStore('analysis.digests').delete(CLIMBS);
	scheduleOutlines();
}

/** The stored summaries in ID order, like the activities; null when they cannot be used. */
export async function storedSummaries(): Promise<RecordingSummary[] | null> {
	const [digests, count] = await withTrainingDB((db) => {
		const tx = db.transaction(['analysis.digests', 'analysis.recordings']);
		return Promise.all([
			tx.objectStore('analysis.digests').getAll(months()) as Promise<MonthDigest[]>,
			tx.objectStore('analysis.recordings').count()
		]);
	});
	const rows = digests.flatMap((digest) => (digest.shape === SUMMARY_SHAPE ? digest.rows : []));
	if (rows.length !== count) return null;
	return rows.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The stored climb outlines; null when they cannot be used. */
export async function storedOutlines(): Promise<ClimbOutline[] | null> {
	const [digest, count] = await withTrainingDB((db) => {
		const tx = db.transaction(['analysis.digests', 'analysis.climbs']);
		return Promise.all([
			tx.objectStore('analysis.digests').get(CLIMBS) as Promise<ClimbDigest | undefined>,
			tx.objectStore('analysis.climbs').count()
		]);
	});
	if (!count) return [];
	return digest?.shape === OUTLINE_SHAPE && digest.count === count ? [...digest.rows] : null;
}

/** Read a store page by page, each page its own task. */
async function readPages<T extends { id: string }>(
	db: IDBPDatabase<Schema>,
	store: 'analysis.recordings' | 'analysis.climbs',
	visit: (row: T) => void
) {
	let after: string | undefined;
	for (;;) {
		const page = (await db.getAll(
			store,
			after === undefined ? undefined : IDBKeyRange.lowerBound(after, true),
			PAGE
		)) as unknown as T[];
		page.forEach(visit);
		if (page.length < PAGE) return;
		after = page.at(-1)!.id;
	}
}

/**
 * One rebuild at a time per digest. All writers take the storage lock, so nothing changes
 * between reading the rows and storing what was made of them. Failing costs only speed: the
 * next read uses the original rows and tries again.
 */
function rebuilder(make: (db: IDBPDatabase<Schema>) => Promise<void>) {
	let running: Promise<void> | undefined;
	return () =>
		(running ??= withStorageWrite(() => withTrainingDB(make))
			.catch(() => undefined)
			.finally(() => (running = undefined)));
}

/** Make every month's summaries again. */
export const rebuildSummaries = rebuilder(async (db) => {
	const made = new Map<string, RecordingSummary[]>();
	await readPages<Recording>(db, 'analysis.recordings', (row) => {
		const id = monthOf(row.recordedAt);
		const summary = summarizeRecording(withSport(row));
		const rows = made.get(id);
		if (rows) rows.push(summary);
		else made.set(id, [summary]);
	});
	const tx = db.transaction('analysis.digests', 'readwrite');
	await Promise.all([
		tx.store.delete(months()),
		...[...made].map(([id, rows]) => tx.store.put({ id, shape: SUMMARY_SHAPE, rows })),
		tx.done
	]);
});

/** Make the climb outlines again. */
export const rebuildOutlines = rebuilder(async (db) => {
	const climbs: StoredClimb[] = [];
	await readPages<StoredClimb>(db, 'analysis.climbs', (row) => climbs.push(row));
	await db.put('analysis.digests', {
		id: CLIMBS,
		shape: OUTLINE_SHAPE,
		count: climbs.length,
		rows: outlineClimbs(climbs)
	});
});

/** Climbs change once per analyzed ride; wait until a run of them is over. */
const OUTLINES_AFTER_MS = 3_000;
let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleOutlines() {
	clearTimeout(timer);
	timer = setTimeout(() => void rebuildOutlines(), OUTLINES_AFTER_MS);
	// Node, in tests, would otherwise stay open for it.
	(timer as { unref?: () => void }).unref?.();
}
