// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { encodeFit, parseFit, subSportKind, type ParsedActivity } from './fit';
import { FORMAT_LIMITS } from './limits';

const fixture = (name: string) =>
	new Uint8Array(readFileSync(new URL(`__fixtures__/${name}`, import.meta.url)));
const start = Date.parse('2026-01-01T10:00:00Z');

describe('FIT normalized activity codec', () => {
	it.each([
		['ride.fit', 'ride'],
		['run.fit', 'run']
	])('decodes %s in SI units with known sport %s', (file, sport) => {
		const result = parseFit(fixture(file));
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value).toMatchObject({
			sport,
			startedAt: start,
			laps: [{ startedAt: start, endedAt: start + 1000 }]
		});
		const [first, second] = result.value.samples;
		expect(first).toMatchObject({ at: start, power: 180, hr: 135, cadence: 85, speed: 8.5 });
		expect(first.alt).toBeCloseTo(12.4, 8);
		expect(first.lat).toBeCloseTo(51, 6);
		expect(first.lng).toBeCloseTo(4, 6);
		expect(second).toEqual({
			at: start + 1000,
			power: 0,
			hr: null,
			cadence: null,
			speed: null,
			lat: null,
			lng: null,
			alt: null
		});
	});

	it('preserves FIT invalid sentinels as missing, not sensor zeroes', () => {
		const result = parseFit(fixture('missing.fit'));
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value.samples[1]).toEqual({
			at: start + 1000,
			power: null,
			hr: null,
			cadence: null,
			speed: null,
			lat: null,
			lng: null,
			alt: null
		});
	});

	it('does not guess an unsupported sport', () => {
		const result = parseFit(fixture('unknown-sport.fit'));
		expect(result.ok && result.value.sport).toBeNull();
	});

	it('reads pool lengths, active and rest distance, and the session summary', () => {
		const result = parseFit(fixture('pool-swim.fit'));
		expect(result).toMatchObject({
			ok: true,
			value: {
				sport: 'swim',
				kind: 'pool',
				poolLength: 100,
				distanceM: 300,
				durationSeconds: 230,
				samples: [],
				lengths: [
					{ seconds: 50, metres: 100, strokes: 20, rest: false },
					{ seconds: 50, metres: 100, strokes: 20, rest: false },
					{ seconds: 30, metres: 0, strokes: 0, rest: true },
					{ seconds: 100, metres: 100, strokes: 40, rest: false }
				]
			}
		});
	});

	it('keeps session distance and duration when a pool file has no length messages', () => {
		expect(parseFit(fixture('session-swim.fit'))).toMatchObject({
			ok: true,
			value: {
				sport: 'swim',
				kind: 'pool',
				poolLength: 25,
				distanceM: 1000,
				durationSeconds: 600,
				samples: []
			}
		});
		const result = parseFit(fixture('session-swim.fit'));
		expect(result.ok && result.value.lengths).toBeUndefined();
	});

	it('takes the exact pool length, not the rounded speed times the time', () => {
		const at = Date.parse('2027-01-01T10:00:00Z');
		const lengths = Array.from({ length: 16 }, (_, index) => ({
			startedAt: at + index * 23_000,
			endedAt: at + (index + 1) * 23_000,
			seconds: 23,
			metres: 25,
			strokes: 18,
			rest: false
		}));
		const encoded = encodeFit({
			sport: 'swim',
			kind: 'pool',
			startedAt: at,
			samples: [],
			laps: [],
			poolLength: 25,
			lengths
		});
		if (!encoded.ok) throw new Error(encoded.error);
		const read = parseFit(encoded.value);
		expect(read).toMatchObject({ ok: true, value: { distanceM: 400 } });
		expect(read.ok && read.value.lengths).toEqual(lengths);
	});

	it('refuses a ride with only a distance, and gives rides no swim parts', () => {
		const ride = parseFit(fixture('ride.fit'));
		if (!ride.ok) throw new Error(ride.error);
		for (const key of ['poolLength', 'lengths', 'distanceM', 'durationSeconds'])
			expect(ride.value).not.toHaveProperty(key);
		const swim = fixture('session-swim.fit');
		// The same file, but of a ride: byte for byte a session without any record.
		const encoder = new FitEncoder();
		const start = FitEncoder.toFitTimestamp(new Date('2026-01-01T10:00:00Z'));
		encoder.writeMessage(0, [{ number: 0, baseType: FitBaseType.Enum, size: 1, value: 4 }]);
		encoder.writeMessage(18, [
			{ number: 2, baseType: FitBaseType.Uint32, size: 4, value: start },
			{ number: 253, baseType: FitBaseType.Uint32, size: 4, value: start + 600 },
			{ number: 5, baseType: FitBaseType.Enum, size: 1, value: 2 },
			{ number: 9, baseType: FitBaseType.Uint32, size: 4, value: 100000 }
		]);
		expect(parseFit(encoder.close()).ok).toBe(false);
		expect(parseFit(swim).ok).toBe(true);
	});

	it('reads open-water records without turning them into pool lengths', () => {
		const result = parseFit(fixture('open-water-swim.fit'));
		expect(result).toMatchObject({
			ok: true,
			value: { sport: 'swim', kind: 'open-water', distanceM: 6, durationSeconds: 3 }
		});
		expect(result.ok && result.value.samples.map((sample) => sample.speed)).toEqual([
			1.5, 1.5, 1.5, 1.5
		]);
		expect(result.ok && result.value.lengths).toBeUndefined();
	});

	it.each(['ride.fit', 'run.fit', 'pool-swim.fit', 'session-swim.fit', 'open-water-swim.fit'])(
		'round-trips the supported subset of %s',
		(name) => {
			const parsed = parseFit(fixture(name));
			if (!parsed.ok) throw new Error(parsed.error);
			const encoded = encodeFit(parsed.value);
			if (!encoded.ok) throw new Error(encoded.error);
			expect(parseFit(encoded.value)).toEqual(parsed);
		}
	);

	it('honors byte views and bounded stream inputs', async () => {
		const bytes = fixture('ride.fit');
		const padded = new Uint8Array(bytes.length + 20);
		padded.set(bytes, 10);
		const view = padded.subarray(10, -10);
		expect(parseFit(view)).toEqual(parseFit(bytes));
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				for (let i = 0; i < view.length; i += 17) controller.enqueue(view.subarray(i, i + 17));
				controller.close();
			}
		});
		expect(await parseFit(stream)).toEqual(parseFit(bytes));
	});

	it('rejects CRC damage, truncation, non-FIT bytes and an oversized file', () => {
		const damaged = fixture('ride.fit');
		damaged[damaged.length - 1] ^= 0xff;
		for (const bytes of [
			damaged,
			fixture('ride.fit').subarray(0, -1),
			new Uint8Array([0, 1, 2]),
			new Uint8Array(FORMAT_LIMITS.inputBytes + 1)
		]) {
			expect(parseFit(bytes).ok).toBe(false);
		}
	});

	it('rejects records without timestamps rather than dropping or inventing samples', () => {
		const encoder = new FitEncoder();
		encoder.writeMessage(20, [{ number: 7, baseType: FitBaseType.Uint16, size: 2, value: 100 }]);
		expect(parseFit(encoder.close()).ok).toBe(false);
	});

	it('keeps a ride with one impossible position, and leaves that position out', () => {
		// FIT stores a place as a whole number that also reaches past the poles: this is 120° north.
		const degrees = (value: number) => Math.round((value * 2 ** 31) / 180);
		const stamp = FitEncoder.toFitTimestamp(new Date(start));
		const encoder = new FitEncoder();
		[51, 120, 51.0001].forEach((lat, i) =>
			encoder.writeMessage(20, [
				{ number: 253, baseType: FitBaseType.Uint32, size: 4, value: stamp + i },
				{ number: 0, baseType: FitBaseType.Sint32, size: 4, value: degrees(lat) },
				{ number: 1, baseType: FitBaseType.Sint32, size: 4, value: degrees(4) },
				{ number: 7, baseType: FitBaseType.Uint16, size: 2, value: 200 }
			])
		);
		const result = parseFit(encoder.close());
		if (!result.ok) throw new Error(result.error);
		expect(result.value.samples.map((sample) => sample.power)).toEqual([200, 200, 200]);
		// Half a position is no position: both numbers go.
		expect(result.value.samples[1]).toMatchObject({ lat: null, lng: null });
		expect(result.value.samples[2].lat).toBeCloseTo(51.0001, 5);
	});

	it('rejects unsupported, unordered or unrepresentable export values', () => {
		const parsed = parseFit(fixture('ride.fit'));
		if (!parsed.ok) throw new Error(parsed.error);
		const activity = parsed.value;
		const invalid: ParsedActivity[] = [
			{ ...activity, sport: null },
			{ ...activity, startedAt: null },
			{ ...activity, samples: [] },
			{ ...activity, samples: [...activity.samples].reverse() },
			{ ...activity, samples: [{ ...activity.samples[0], power: NaN }] },
			{ ...activity, samples: [{ ...activity.samples[0], hr: 255 }] },
			{ ...activity, samples: [{ ...activity.samples[0], at: start + 1 }] },
			{ ...activity, laps: [{ startedAt: start, endedAt: start + 3000 }] }
		];
		for (const value of invalid) expect(encodeFit(value).ok).toBe(false);
	});
});

it.each([
	['indoor', 'indoor'],
	['on-water', null]
] as const)('writes and reads a row, %s', (kind, read) => {
	const encoded = encodeFit({
		sport: 'row',
		kind,
		startedAt: start,
		samples: Array.from({ length: 3 }, (_, second) => ({
			at: start + second * 1000,
			power: 180,
			hr: 140,
			cadence: 24,
			speed: 4,
			lat: null,
			lng: null,
			alt: null
		})),
		laps: []
	});
	if (!encoded.ok) throw new Error(encoded.error);
	// FIT has no sub-sport for a boat, so the kind of a row outside comes from its positions.
	expect(parseFit(encoded.value)).toMatchObject({
		ok: true,
		value: { sport: 'row', kind: read, samples: [{ power: 180, cadence: 24 }, {}, {}] }
	});
});

it('maps FIT sub-sports onto display kinds and leaves the rest unknown', () => {
	expect(subSportKind('mountain')).toBe('mtb');
	expect(subSportKind('gravel_cycling')).toBe('gravel');
	expect(subSportKind('e_bike_mountain')).toBe('ebike');
	expect(subSportKind('virtual_activity')).toBe('indoor');
	expect(subSportKind('treadmill')).toBe('indoor');
	expect(subSportKind('trail')).toBe('trail');
	expect(subSportKind('lap_swimming')).toBe('pool');
	expect(subSportKind('open_water')).toBe('open-water');
	expect(subSportKind('indoor_rowing')).toBe('indoor');
	expect(subSportKind('generic')).toBeNull();
	expect(subSportKind(58)).toBeNull();
	expect(subSportKind(undefined)).toBeNull();
});
