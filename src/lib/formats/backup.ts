// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads and writes the backup file, and checks every row in it before anything is restored. A
 * backup can hold years of rides, far more than fits in a phone's memory, so it is written and read
 * in small pieces. A checksum, a kind of fingerprint, shows whether the file was damaged or
 * changed.
 */

import { Gzip, strFromU8, strToU8 } from 'fflate';
import * as z from 'zod/mini';
import { SPORTS } from '$lib/shared-kernel/sports';
import { Sha256 } from './sha256';

/** Encode a binary checkpoint as base64, mapping each byte to one character rather than UTF-8. */
export const encodeBackupBytes = (bytes: Uint8Array) => btoa(strFromU8(bytes, true));
/** Recover the original gzip bytes for digest verification; malformed base64 can throw. */
export const decodeBackupBytes = (encoded: string) => strToU8(atob(encoded), true);

/** Characters gathered before they are encoded, so small rows do not each cost a call. */
const TEXT_PART = 1 << 18;

/**
 * Write the text of a v3 backup row by row, exactly as `JSON.stringify` writes the whole
 * document. A large history exceeds the longest string a browser allows, so the document
 * never exists in one piece. The checksum covers the document without its checksum field.
 */
export class BackupDocument {
	/** The checksum so far. */
	#hash = new Sha256();
	/** Turns text into bytes. */
	#utf8 = new TextEncoder();
	/** Text that waits to be written. */
	#text: string[] = [];
	/** How many characters wait. */
	#held = 0;
	/** The store being written; null before the first one. */
	#store: string | null = null;
	/** Whether the next row is the first of its store, so it needs no comma before it. */
	#first = true;
	/** Receives the finished bytes. */
	#take: (bytes: Uint8Array) => void;

	constructor(
		{ exportedAt, device }: { exportedAt: string; device: string },
		/** Receives the bytes in order; the last part leaves out the closing brace. */
		take: (bytes: Uint8Array) => void = () => {}
	) {
		this.#take = take;
		this.#write(
			`{"version":3,"exportedAt":${JSON.stringify(exportedAt)},"device":${JSON.stringify(device)},"stores":{`
		);
	}

	/** Add rows, already as JSON, to a store. All rows of one store must follow each other. */
	add(store: string, rows: Iterable<string>) {
		if (store !== this.#store) {
			this.#write(`${this.#store === null ? '' : '],'}${JSON.stringify(store)}:[`);
			this.#store = store;
			this.#first = true;
		}
		for (const row of rows) {
			this.#write(this.#first ? row : `,${row}`);
			this.#first = false;
		}
	}

	/** End the document and return its checksum. */
	end(): string {
		this.#write(this.#store === null ? '}' : ']}');
		this.#flush();
		return this.#hash.update(this.#utf8.encode('}')).hex();
	}

	/** Add text and pass it on once there is enough of it. */
	#write(text: string) {
		this.#text.push(text);
		this.#held += text.length;
		if (this.#held >= TEXT_PART) this.#flush();
	}

	/** Turn the waiting text into bytes, count them in the checksum and hand them over. */
	#flush() {
		const bytes = this.#utf8.encode(this.#text.join(''));
		this.#text = [];
		this.#held = 0;
		this.#hash.update(bytes);
		this.#take(bytes);
	}
}

/** Compress a v3 backup while its rows arrive, without the current time in the gzip header. */
export function gzipBackup(exportedAt: string, decodedLimit: number) {
	const parts: Uint8Array[] = [];
	const gzip = new Gzip({ mtime: 0 }, (part) => parts.push(part));
	let decoded = 0;
	/** Adds bytes to the packed file and stops when it gets too large. */
	const push = (bytes: Uint8Array, last = false) => {
		decoded += bytes.length;
		if (decoded > decodedLimit)
			throw new Error(`Backup exceeds the ${sizeLabel(decodedLimit)} decoded size limit.`);
		gzip.push(bytes, last);
	};
	const document = new BackupDocument({ exportedAt, device: 'browser' }, push);
	return {
		add: (store: string, rows: Iterable<string>) => document.add(store, rows),
		/** Closes the file with its checksum and gives all bytes. */
		end(): Uint8Array<ArrayBuffer> {
			push(strToU8(`,"checksum":"${document.end()}"}`), true);
			const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
			let at = 0;
			for (const part of parts) {
				bytes.set(part, at);
				at += part.length;
			}
			return bytes;
		}
	};
}

/** A size in words for a message: "2 GiB" or "512 MiB". */
const sizeLabel = (bytes: number) =>
	bytes >= 1024 ** 3 ? `${bytes / 1024 ** 3} GiB` : `${bytes / 1024 ** 2} MiB`;

/** The byte values of the signs that shape a JSON file, to find where a row starts and ends. */
const [QUOTE, BACKSLASH, OPEN_ARRAY, CLOSE_ARRAY, OPEN_OBJECT, CLOSE_OBJECT] = strToU8('"\\[]{}');
/** Rows sit inside the document, its stores and one store's list. */
const ROW_DEPTH = 3;
/** The name before a list that just opened, at the end of the text so far. */
const LIST_NAME = /("(?:[^"\\]|\\.)*")\s*:\s*\[$/;

/** What reading a backup meets, in the order of the file. */
export type BackupPart =
	/** A store's list opens. `before` is the document's text up to here, without any rows. */
	| { kind: 'list'; name: string; before: string }
	/** One row of that list and how many characters it took. */
	| { kind: 'row'; row: unknown; size: number };

/**
 * Decompress and strictly decode UTF-8 for the backup worker, one row at a time, so a long
 * history never has to exist in memory as a whole. Count actual output bytes, so a bogus gzip
 * size footer changes nothing, stop on overflow and leave version, checksum and row checks to
 * the caller. The returned value is the document as `JSON.parse` gives it, with `{ row: n }` in
 * the place of the n-th row; parsing it checks all syntax around the rows.
 */
export async function* readBackup(
	file: Blob,
	decodedLimit: number
): AsyncGenerator<BackupPart, unknown, undefined> {
	const reader = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
	let outline = '';
	let row: string[] | null = null;
	let count = 0;
	const outlineText = new TextDecoder('utf-8', { fatal: true });
	const rowText = new TextDecoder('utf-8', { fatal: true });
	let total = 0;
	let depth = 0;
	let quoted = false;
	let escaped = false;
	let ended = false;
	try {
		for (let next = await reader.read(); !next.done; next = await reader.read()) {
			const bytes = next.value;
			total += bytes.byteLength;
			if (total > decodedLimit)
				throw new Error(`Backup exceeds the ${sizeLabel(decodedLimit)} decoded size limit.`);
			let from = 0;
			/** Move the bytes up to here to where they belong; a code point may span chunks. */
			const take = (to: number) => {
				const part = bytes.subarray(from, to);
				if (row) row.push(rowText.decode(part, { stream: true }));
				else outline += outlineText.decode(part, { stream: true });
				from = to;
			};
			for (let at = 0; at < bytes.length; at++) {
				const byte = bytes[at];
				if (quoted) {
					if (escaped) escaped = false;
					else if (byte === BACKSLASH) escaped = true;
					else if (byte === QUOTE) quoted = false;
				} else if (byte === QUOTE) quoted = true;
				else if (byte === OPEN_OBJECT || byte === OPEN_ARRAY) {
					if (depth === ROW_DEPTH && !row) {
						take(at);
						row = [];
					}
					depth++;
					if (depth === ROW_DEPTH && byte === OPEN_ARRAY) {
						take(at + 1);
						const name = LIST_NAME.exec(outline)?.[1];
						if (name) yield { kind: 'list', name: String(parse(name)), before: outline };
					}
				} else if (byte === CLOSE_OBJECT || byte === CLOSE_ARRAY) {
					depth--;
					if (depth === ROW_DEPTH && row) {
						take(at + 1);
						row.push(rowText.decode());
						const text = row.join('');
						row = null;
						outline += `{"row":${count++}}`;
						yield { kind: 'row', row: parse(text), size: text.length };
					}
				}
			}
			take(bytes.length);
		}
		ended = true;
		outline += outlineText.decode();
	} finally {
		// Also when the caller stops halfway.
		if (!ended) await reader.cancel().catch(() => {});
		reader.releaseLock();
	}
	if (row) throw new Error('Backup contains invalid JSON.');
	return parse(outline);
}

/** Read JSON; damaged text gives one clear message instead of a technical one. */
function parse(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		throw new Error('Backup contains invalid JSON.');
	}
}

/** A text that may not be empty. */
const nonempty = z.string().check(z.minLength(1));
/** A checksum: 64 hexadecimal digits. */
const sha256Hex = z.string().check(z.regex(/^[0-9a-f]{64}$/));
/** Validate the v3 header while preserving store contents for checksum and per-store checks. */
export const backupEnvelope = z.strictObject({
	version: z.literal(3),
	exportedAt: z.iso.datetime(),
	device: nonempty,
	stores: z.record(z.string(), z.unknown()),
	checksum: sha256Hex
});
/** Require a nonempty primary key while retaining context-specific JSON fields on each row. */
export const backupRow = z.intersection(z.object({ id: nonempty }), z.record(z.string(), z.json()));
/** Legacy migration names can predate timestamp tracking; null preserves that distinction. */
export const backupMigration = z.strictObject({
	name: z.string().check(z.regex(/^[a-z-]+-\d{3}\.ts$/)),
	appliedAt: z.nullable(z.iso.datetime())
});
/** File metadata only: the worker decodes and verifies the base64 content separately. */
export const backupSnapshot = z.strictObject({
	id: nonempty,
	at: z.iso.datetime(),
	bytes: nonempty,
	sha256: sha256Hex,
	reason: z.enum(['manual', 'restore', 'erase', 'migration'])
});

/** Short names for the building blocks of the checks below. */
const text = z.string();
/** Any number. */
const number = z.number();
/** A measurement that may be missing. */
const maybeNumber = z.nullable(number);
// A v3 file may predate sports or carry nonblank IDs unknown to this build.
const sport = z.optional(z.union([z.enum(Object.keys(SPORTS)), z.string().check(z.regex(/\S/))]));
/** A number above zero. */
const positive = z.number().check(z.positive());
/** What a workout step asks for: a power, or a range of pace or heart rate. */
const target = z.union([
	z.object({ kind: z.literal('power'), watts: positive }),
	z
		.object({ kind: z.enum(['pace', 'hr']), min: positive, max: positive })
		.check(z.refine((range) => range.min <= range.max))
]);
/** One GPS position. */
const point = z.object({ lat: number, lng: number });
// Compact rows store polyline-encoded segments with measured sidecar arrays, omitted
// while a sidecar holds no measurement at all. Legacy rows carry point arrays instead.
const sidecar = z.optional(z.array(maybeNumber));
/** One unbroken piece of a recorded track. */
const trackSegment = z.object({
	poly: z.string(),
	at: z.array(number),
	paused: z.array(number),
	elevation: sidecar,
	speed: sidecar,
	accuracy: sidecar,
	grade: sidecar,
	split: z.optional(z.array(z.int().check(z.gte(0))))
});
/** One piece of a planned route. */
const routeSegment = z.object({
	poly: z.string(),
	alt: sidecar,
	time: sidecar
});
/** A morning answer from 1 to 7, or no answer. */
const hooper = z.nullable(z.int().check(z.minimum(1), z.maximum(7)));
/** The parts of a training season. */
const phase = z.enum(['base', 'build', 'peak', 'taper', 'recovery']);
/** How sure the coach is of its data. */
const confidence = z.enum(['low', 'medium']);
/** The coach rules behind a decision, with their explanation. */
const rules = z.array(z.object({ id: text, explanation: text }));
/** Zero or more. */
const nonNegative = z.number().check(z.gte(0));
/** The workout a ride followed: laps, intensity history and one target per recorded sample. */
const workoutRecord = z.object({
	workoutId: z.string().check(z.regex(/\S/)),
	ftp: z.nullable(positive),
	laps: z.array(
		z.object({
			index: z.int().check(z.gte(0)),
			startedAt: nonNegative,
			seconds: nonNegative,
			extendedBy: nonNegative,
			status: z.enum(['completed', 'skipped', 'unfinished'])
		})
	),
	intensity: z.array(z.object({ at: nonNegative, bias: positive })),
	targetWatts: z.array(z.nullable(nonNegative)),
	/** The step in effect per recorded sample; absent on rides saved before December 2026. */
	steps: z.optional(z.array(z.nullable(z.int().check(z.gte(0)))))
});
/** One planned training day. */
const session = z.object({
	sport,
	id: text,
	date: text,
	phase,
	workoutId: text,
	minutes: number,
	intensity: z.enum(['easy', 'hard']),
	estimatedTss: maybeNumber,
	appliedRules: rules
});
/** One planned training week. */
const week = z.object({
	id: text,
	startDate: text,
	endDate: text,
	phase,
	targetMinutes: number,
	scheduledMinutes: number,
	targetTss: maybeNumber,
	scheduledTss: maybeNumber,
	rampRate: number,
	sessions: z.array(session),
	appliedRules: rules
});
// These are additional shape checks, not projections: the worker keeps the original JSON fields.
const aggregateSchemas = new Map<string, z.ZodMiniType>([
	[
		'ai-chat.conversations',
		z.object({
			messages: z.array(z.object({ text, role: z.enum(['user', 'assistant']) }))
		})
	],
	['workouts.saved', z.object({ savedAt: number })],
	['analysis.wishes', z.object({ savedAt: number })],
	['analysis.deleted', z.object({ startedAt: number, sport })],
	['riding.sessions', z.object({ sport, workout: z.optional(workoutRecord) })],
	['analysis.recordings', z.object({ sport, trackId: z.optional(text) })],
	[
		'analysis.wellness',
		z.object({
			id: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
			at: number,
			sleep: hooper,
			fatigue: hooper,
			stress: hooper,
			soreness: hooper
		})
	],
	[
		'analysis.morning',
		z.object({
			id: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
			source: z.literal('intervals.icu'),
			at: number
		})
	],
	[
		'analysis.coverage',
		z.object({ id: z.literal('recording-coverage'), since: number, declaredAt: number })
	],
	['analysis.samples', z.object({ samples: z.array(z.object({ at: number })) })],
	[
		'analysis.jobs',
		z.object({
			kind: z.enum(['performance', 'terrain', 'named']),
			targetId: nonempty,
			state: z.enum(['pending', 'done', 'failed']),
			version: z.int().check(z.minimum(0)),
			attempts: z.int().check(z.minimum(0)),
			lastError: z.nullable(text),
			updatedAt: number
		})
	],
	[
		'analysis.thresholds',
		z.object({
			id: z.string().check(z.regex(/^\S+:\d{4}-\d{2}-\d{2}$/)),
			sport: nonempty,
			effectiveFrom: number,
			ftp: z.nullable(positive),
			paceSeconds: z.nullable(positive),
			hr: z.nullable(positive),
			weightKg: z.optional(z.nullable(positive)),
			enteredAt: number,
			ftpOrigin: z.optional(z.literal('estimate')),
			paceOrigin: z.optional(z.literal('estimate')),
			hrOrigin: z.optional(z.literal('estimate'))
		})
	],
	[
		'coaching.audit',
		z.object({
			planId: text,
			at: number,
			// Every AuditEntry kind must be listed; tests/agentic/backup-audit-kinds.test.ts keeps
			// this enum in sync with the coaching domain (formats cannot import it).
			kind: z.enum([
				'plan-generated',
				'coach-decision-made',
				'session-reviewed',
				'plan-adapted',
				'goal-warnings',
				'plan-imported'
			]),
			sport,
			explanation: text,
			confidence,
			appliedRules: rules
		})
	],
	[
		'coaching.plan',
		z.object({
			goal: z.object({ id: text, name: text, date: text, priority: z.enum(['A', 'B', 'C']) }),
			startDate: text,
			generatedAt: number,
			revision: number,
			phase,
			periodization: z.enum(['linear', 'block', 'reverse-linear', 'polarized', 'pyramidal']),
			// Absent on plans capped only by their training days.
			volumeTier: z.optional(z.enum(['low', 'medium', 'high'])),
			evidence: z.object({
				sport,
				asOf: z.nullable(text),
				sufficiency: z.enum(['supported', 'limited', 'missing']),
				ftpWatts: maybeNumber,
				recentWeeklyMinutes: maybeNumber,
				recentWeeklyTss: maybeNumber,
				longestSessionMinutes: maybeNumber
			}),
			confidence,
			weeks: z.array(week),
			workoutIds: z.array(text),
			appliedRules: rules,
			// Only on plans made for a road of the athlete's own.
			goalRoute: z.optional(
				z.object({
					routeId: text,
					name: z.nullable(text),
					lengthM: number,
					climbedM: number,
					estimatedMinutes: number,
					required: z.object({
						weeklyMinutes: number,
						longestSessionMinutes: number,
						intensityMinutes: number
					})
				})
			)
		})
	],
	// A track or route row carries exactly one geometry: the compact encoded segments
	// or the legacy point array, never both and never neither.
	[
		'outdoor.routes',
		z
			.object({
				sport,
				segments: z.optional(z.array(routeSegment)),
				path: z.optional(z.array(point))
			})
			.check(
				z.refine(
					(row) => (row.segments === undefined) !== (row.path === undefined),
					'Expected exactly one of segments or path.'
				)
			)
	],
	[
		'outdoor.tracks',
		z
			.object({
				sport,
				segments: z.optional(z.array(trackSegment)),
				points: z.optional(z.array(z.nullable(point)))
			})
			.check(
				z.refine(
					(row) => (row.segments === undefined) !== (row.points === undefined),
					'Expected exactly one of segments or points.'
				)
			)
	],
	[
		'workouts.items',
		z.object({
			name: text,
			sport,
			// A step uses either the legacy percentage or a typed target, never both.
			steps: z.array(
				z.union([
					z.object({ minutes: number, percent: number, target: z.optional(z.never()) }),
					z.object({ minutes: positive, target, percent: z.optional(z.never()) })
				])
			)
		})
	]
]);

/**
 * Check a row against any additional constraints for its store. The caller must
 * first verify the store manifest and common row shape; a missing schema passes here.
 */
export function isBackupAggregateRecord(store: string, value: unknown): boolean {
	const schema = aggregateSchemas.get(store);
	return !schema || schema.safeParse(value).success;
}
