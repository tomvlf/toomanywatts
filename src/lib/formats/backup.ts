// SPDX-License-Identifier: Apache-2.0
import { gzipSync, strFromU8, strToU8 } from 'fflate';
import * as z from 'zod/mini';
import { SPORTS } from '$lib/shared-kernel/sports';

/** Compress checked JSON bytes without embedding the current time in the gzip header. */
export const gzipBackup = (bytes: Uint8Array) => gzipSync(bytes, { mtime: 0 });
/** Encode a binary checkpoint as base64, mapping each byte to one character rather than UTF-8. */
export const encodeBackupBytes = (bytes: Uint8Array) => btoa(strFromU8(bytes, true));
/** Recover the original gzip bytes for digest verification; malformed base64 can throw. */
export const decodeBackupBytes = (encoded: string) => strToU8(atob(encoded), true);

// The decoded-size limit applies before parsing, including to gzip files with a bogus size footer.
/**
 * Decompress and strictly decode UTF-8 for the backup worker. Count actual output
 * bytes, cancel on overflow and leave version, checksum and row checks to the caller.
 */
export async function readBackupJson(file: Blob, decodedLimit: number): Promise<unknown> {
	const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
	const reader = stream.getReader();
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let total = 0;
	const chunks: string[] = [];
	try {
		for (let next = await reader.read(); !next.done; next = await reader.read()) {
			total += next.value.byteLength;
			if (total > decodedLimit) {
				await reader.cancel();
				throw new Error(
					`Backup exceeds the ${decodedLimit / (1024 * 1024)} MiB decoded size limit.`
				);
			}
			// A code point may span chunks. The final flush rejects an incomplete sequence.
			chunks.push(decoder.decode(next.value, { stream: true }));
		}
		chunks.push(decoder.decode());
	} finally {
		reader.releaseLock();
	}
	try {
		return JSON.parse(chunks.join(''));
	} catch {
		throw new Error('Backup contains invalid JSON.');
	}
}

const nonempty = z.string().check(z.minLength(1));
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
export const backupRows = z.array(
	z.intersection(z.object({ id: nonempty }), z.record(z.string(), z.json()))
);
/** Legacy migration names can predate timestamp tracking; null preserves that distinction. */
export const backupMigrations = z.array(
	z.strictObject({
		name: z.string().check(z.regex(/^[a-z-]+-\d{3}\.ts$/)),
		appliedAt: z.nullable(z.iso.datetime())
	})
);
/** File metadata only: the worker decodes and verifies the base64 content separately. */
export const backupSnapshots = z.array(
	z.strictObject({
		id: nonempty,
		at: z.iso.datetime(),
		bytes: nonempty,
		sha256: sha256Hex,
		reason: z.enum(['manual', 'restore', 'erase', 'migration'])
	})
);

const text = z.string();
const number = z.number();
const maybeNumber = z.nullable(number);
// A v3 file may predate sports or carry nonblank IDs unknown to this build.
const sport = z.optional(z.union([z.enum(Object.keys(SPORTS)), z.string().check(z.regex(/\S/))]));
const positive = z.number().check(z.positive());
const target = z.union([
	z.object({ kind: z.literal('power'), watts: positive }),
	z
		.object({ kind: z.enum(['pace', 'hr']), min: positive, max: positive })
		.check(z.refine((range) => range.min <= range.max))
]);
const point = z.object({ lat: number, lng: number });
// Compact rows store polyline-encoded segments with measured sidecar arrays, omitted
// while a sidecar holds no measurement at all. Legacy rows carry point arrays instead.
const sidecar = z.optional(z.array(maybeNumber));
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
const routeSegment = z.object({
	poly: z.string(),
	alt: sidecar,
	time: sidecar
});
const hooper = z.nullable(z.int().check(z.minimum(1), z.maximum(7)));
const phase = z.enum(['base', 'build', 'peak', 'taper', 'recovery']);
const confidence = z.enum(['low', 'medium']);
const rules = z.array(z.object({ id: text, explanation: text }));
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
				'goal-warnings'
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
			appliedRules: rules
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
