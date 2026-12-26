// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import { defaultSport } from '$lib/shared-kernel/sports';
import type { Recording } from '../../analysis/application/dto';
import {
	OUTLINE_SHAPE,
	SUMMARY_SHAPE,
	outlinePages,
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
	/** The month it is about. */
	id: string;
	/** The version of its layout; another one is not used. */
	shape: number;
	/** The summaries. */
	rows: readonly RecordingSummary[];
}>;
/** Every measured climb; `count` is the number of stored climbs it was made from. */
export type ClimbDigest = Readonly<{
	/** Its fixed name. */
	id: string;
	/** The version of its layout; another one is not used. */
	shape: number;
	count: number;
	/** The climbs, without their paths. */
	rows: readonly ClimbOutline[];
}>;

/** The name of the digest of all climbs. */
const CLIMBS = 'climbs';
/** What the names of the months start with. */
const MONTH = 'recordings:';
// ';' follows ':' in code-unit order, so this range is exactly the prefix.
const months = () => IDBKeyRange.bound(MONTH, 'recordings;', false, true);
/** Rows read per task while making a digest, so a long history never blocks the page. */
const PAGE = 100;
/** Climbs outlined per task; leaving out a path costs far less than reading a row. */
const OUTLINES_PER_TASK = 250;

/** Supply a missing sport on read only; leave existing sport identifiers untouched. */
export function withSport<T extends { id: string }>(row: T) {
	return 'sport' in row ? row : { ...row, sport: defaultSport };
}

/** The digest an activity belongs in, by the month it started in. */
function monthOf(recordedAt: number | null | undefined): string {
	const at = new Date(recordedAt ?? NaN);
	return MONTH + (Number.isNaN(at.getTime()) ? 'undated' : at.toISOString().slice(0, 7));
}

/** A change of the database that either succeeds as a whole or not at all. */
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

/** Read a store page by page, each page its own task but all in one consistent transaction. */
async function readPages<T extends { id: string }>(
	db: IDBPDatabase<Schema>,
	name: 'analysis.recordings' | 'analysis.climbs',
	visit: (row: T) => void
) {
	const { store } = db.transaction(name);
	let after: IDBKeyRange | undefined;
	for (;;) {
		const page = (await store.getAll(after, PAGE)) as unknown as T[];
		page.forEach(visit);
		if (page.length < PAGE) return;
		after = IDBKeyRange.lowerBound(page.at(-1)!.id, true);
	}
}

/** Every summary from the activities themselves, for a page that cannot wait for its digest. */
export const summariesFromRows = () =>
	withTrainingDB(async (db) => {
		const rows: RecordingSummary[] = [];
		await readPages<Recording>(db, 'analysis.recordings', (row) =>
			rows.push(summarizeRecording(withSport(row)))
		);
		return rows;
	});

/** Every outline from the climbs themselves, with the number of climbs they were made from. */
async function outlinesOf(db: IDBPDatabase<Schema>) {
	const climbs: StoredClimb[] = [];
	await readPages<StoredClimb>(db, 'analysis.climbs', (row) => climbs.push(row));
	const rows: ClimbOutline[] = [];
	for (const page of outlinePages(climbs, OUTLINES_PER_TASK)) {
		rows.push(...page);
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
	return { rows, count: climbs.length };
}

/** The outlines for a page that cannot wait for their digest. */
export const outlinesFromRows = async () => (await withTrainingDB(outlinesOf)).rows;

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
	const made = await outlinesOf(db);
	await db.put('analysis.digests', { id: CLIMBS, shape: OUTLINE_SHAPE, ...made });
});

/** Climbs change once per analyzed ride; wait until a run of them is over. */
const OUTLINES_AFTER_MS = 3_000;
/** The planned rebuild of the climbs. */
let timer: ReturnType<typeof setTimeout> | undefined;
/** Plan a rebuild; a later change pushes it back. */
function scheduleOutlines() {
	clearTimeout(timer);
	timer = setTimeout(() => void rebuildOutlines(), OUTLINES_AFTER_MS);
	// Node, in tests, would otherwise stay open for it.
	(timer as { unref?: () => void }).unref?.();
}
