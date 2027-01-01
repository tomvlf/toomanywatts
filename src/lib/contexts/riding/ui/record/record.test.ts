// SPDX-License-Identifier: Apache-2.0
/**
 * The golden replay. record.golden.json holds 52 frames (13 states, 4 sizes) with a print of
 * every canvas call the prototype made; this test replays them through record.ts and compares
 * the prints, call by call. `notes`, `same`, `print` and `mine` are ported from
 * proposals/ride-record-cockpit/golden.mjs, which proves the prototype and record.ts agree.
 * The pen writes down its calls and gives back what was set; record.ts never reads a value back.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import golden from './record.golden.json';
import {
	dialRests,
	drawRecord,
	feelOf,
	Groove,
	GROOVE_POINTS,
	measureRecord,
	restDial,
	roadPieces,
	turnDial,
	wattSlack
} from './record';
import type { Dial, PathSink, Pen, Piece, RecordPaint } from './record';

type Op = [string, ...unknown[]];
type Recorder = Pen & { ops: Op[] };

const round = (value: unknown) =>
	typeof value === 'number' ? Math.round(value * 1e4) / 1e4 + 0 : (value ?? null);

/** A pen that writes down what it is asked to draw. */
function notes(): Recorder {
	const ops: Op[] = [];
	const set: Record<string, unknown> = {};
	const plain = (v: unknown) =>
		v && typeof v === 'object' && 'ops' in v ? (v as Recorder).ops : round(v);
	return new Proxy({ ops } as Recorder, {
		get: (_, key) => {
			if (key === 'ops') return ops;
			// A real canvas gives back what was set.
			if (key in set) return set[key as string];
			return (...args: unknown[]) => void ops.push([String(key), ...args.map(plain)]);
		},
		set: (_, key, value) => {
			set[key as string] = value;
			ops.push(['=' + String(key), round(value)]);
			return true;
		}
	});
}

/** The first point of a path is its start, whichever call puts it there. */
const same = (ops: Op[]): Op[] =>
	ops.map((op) =>
		op[0] === 'stroke' && Array.isArray(op[1]) && op[1].length
			? [
					'stroke',
					[
						['moveTo', ...((op[1] as unknown[][])[0] as unknown[]).slice(1)],
						...((op[1] as unknown[][]).slice(1) as unknown[])
					]
				]
			: op
	);

const print = (ops: Op[]) =>
	createHash('sha256').update(JSON.stringify(ops)).digest('hex').slice(0, 16);

/** No call may carry a NaN (or an Infinity); JSON writes both as null. */
const expectNoNaN = (ops: Op[]) =>
	expect(JSON.stringify(ops).replaceAll('["drawImage",null', '')).not.toContain('null');

/** The prototype's look, in the shape record.ts takes. */
const ZONES = ['', '#9d8fb5', '#5fa8ee', '#5fcf94', '#f3c04a', '#ff9350', '#ff6257', '#d17af0'];
const ROAD = ['', '#5fcf94', '#f3c04a', '#ff9350', '#ff5a6e'];
const paint = (road: boolean): RecordPaint => ({
	tones: road ? ROAD : ZONES,
	vinyl: '#1b0b22',
	fine: 'rgb(255 255 255 / 0.05)',
	hub: '#3d2248',
	mark: '#fff',
	map: { land: 'land', track: 'track', me: 'me' },
	labels: { on: [109, 68, 137], under: [38, 98, 205], over: [201, 54, 44] }
});
const zone = (share: number) =>
	[0.55, 0.75, 0.9, 1.05, 1.2, 1.5, 99].findIndex((top) => Math.round(share * 100) / 100 <= top) +
	1;

type GoldInput = {
	total: number;
	ftp: number;
	parts: [number, number, number, number][] | null;
	road: number[] | null;
	trace: [number, number][] | null;
	at: number | null;
	bias: number;
	start: { value: number; target: number } | null;
	readings: [number, number, number][];
	outside: boolean;
};

/** The same state through record.ts, as golden.mjs runs it. */
function mine([w, h]: [number, number], input: GoldInput): Op[] {
	const { total, at, bias, readings, start } = input;
	const pieces: Piece[] = input.road
		? roadPieces(input.road, 10)
		: (input.parts as [number, number, number, number][]).map(([from, to, p0, p1]) => ({
				from,
				to,
				tone: zone((p0 + p1) / 2),
				heights: [p0 / 1.3, p1 / 1.3],
				gap: true
			}));
	const look = paint(!!input.road);
	const ring = at !== null && !input.road;
	const { inner, deep } = measureRecord(w, h, ring);
	let groove: Recorder | null = null;
	if (input.trace) {
		const cuts = new Groove();
		for (const [x, p] of input.trace) cuts.add(x, p);
		groove = notes();
		cuts.path(groove, { total, threshold: input.ftp, inner, deep });
	}
	let dial: Dial | null = null;
	if (ring) {
		dial = restDial(start as { value: number; target: number }, look.labels);
		for (const [dt, value, target] of readings)
			dial = turnDial(dial, { value, target }, look.labels, dt);
	}
	const pen = notes();
	const map = input.outside && {
		kind: 'map' as const,
		draw: (c: Pen, radius: number) =>
			(c as unknown as { drawImage: (...args: unknown[]) => void }).drawImage(
				null,
				-radius,
				-radius,
				radius * 2,
				radius * 2
			)
	};
	const middle = ring ? { kind: 'ring' as const, dial } : map || { kind: 'plain' as const };
	drawRecord(
		pen,
		{
			width: w,
			height: h,
			total,
			pieces,
			at,
			bias,
			groove: groove as unknown as Path2D | null,
			middle
		},
		look
	);
	return pen.ops;
}

/** Seconds that follow on from each other as one run, back to single seconds. */
const unrun = (list: [number, number[]][] | null): [number, number][] | null =>
	list?.flatMap(([x, ps]) => ps.map((p, i) => [x + i, p] as [number, number])) ?? null;

type GoldenFile = {
	rides: Record<
		string,
		{
			total: number;
			ftp: number;
			parts: [number, number, number, number][] | null;
			road: number[] | null;
			runs: [number, number[]][] | null;
		}
	>;
	frames: {
		state: string;
		size: [number, number];
		at: number | null;
		bias: number;
		start: { value: number; target: number } | null;
		readings: [number, number, number][];
		print: string;
	}[];
};

describe('the golden frames', () => {
	const file = golden as unknown as GoldenFile;
	it('replays all 52 frames call by call', () => {
		expect(file.frames).toHaveLength(52);
		for (const frame of file.frames) {
			const ride = file.rides[frame.state]!;
			const ops = mine(frame.size, {
				total: ride.total,
				ftp: ride.ftp,
				parts: ride.parts,
				road: ride.road,
				trace: unrun(ride.runs),
				at: frame.at,
				bias: frame.bias,
				start: frame.start,
				readings: frame.readings,
				outside: frame.state === 'outside'
			});
			expectNoNaN(ops);
			expect(print(same(ops)), `${frame.state} at ${frame.size.join(' x ')}`).toBe(frame.print);
		}
	});
});

/** The calls a groove's path makes, through a sink that writes them down. */
function pathOf(
	groove: Groove,
	o: { total: number; threshold: number; inner: number; deep: number }
): Op[] {
	const ops: Op[] = [];
	const sink: PathSink = {
		moveTo: (x, y) => void ops.push(['moveTo', x, y]),
		lineTo: (x, y) => void ops.push(['lineTo', x, y])
	};
	groove.path(sink, o);
	return ops;
}

describe('the record beyond the golden frames', () => {
	it('keeps a groove of 20,000 seconds under 1,440 points and keeps its gaps', () => {
		const groove = new Groove();
		for (let x = 0; x < 10000; x++) groove.add(x, 200);
		// A skip: the place on the disc jumps, and the line must lift there.
		for (let x = 20000; x < 30000; x++) groove.add(x, 200);
		expect(groove.length).toBeLessThanOrEqual(GROOVE_POINTS);
		const ops = pathOf(groove, { total: 30000, threshold: 250, inner: 100, deep: 50 });
		expectNoNaN(ops);
		expect(ops.filter(([k]) => k === 'moveTo').length).toBeGreaterThan(1);
	});

	it('lifts the line where a second has no reading', () => {
		const groove = new Groove();
		for (let x = 0; x < 5; x++) groove.add(x, 200);
		for (let x = 5; x < 10; x++) groove.add(x, null);
		for (let x = 10; x < 15; x++) groove.add(x, 200);
		const ops = pathOf(groove, { total: 15, threshold: 250, inner: 100, deep: 50 });
		expect(ops.map(([k]) => k)).toEqual(['moveTo', 'moveTo']);
	});

	it('draws a record of one piece, and falls back to tone 0 for an unknown tone', () => {
		const pen = notes();
		drawRecord(
			pen,
			{
				width: 378,
				height: 372,
				total: 300,
				pieces: [
					{ from: 0, to: 300, tone: 3, heights: [0.4, 0.9], gap: true },
					{ from: 300, to: 600, tone: 9, heights: [0.5, 0.5], gap: true }
				],
				at: 150,
				middle: { kind: 'plain' }
			},
			paint(false)
		);
		expectNoNaN(pen.ops);
		expect(pen.ops).toContainEqual(['=fillStyle', ZONES[3]]);
		expect(pen.ops).toContainEqual(['=fillStyle', ZONES[0]]);
	});

	it('cuts a road of 10 m, a flat road and one of 180 km', () => {
		expect(roadPieces([100], 10)).toEqual([]);
		const short = roadPieces([100, 103], 10);
		expect(short).toHaveLength(1);
		expect(short[0]!.from).toBe(0);
		expect(short[0]!.to).toBe(10);
		const flat = roadPieces([100, 100, 100], 10);
		expect(flat).toHaveLength(1);
		let alt = 100;
		const alts: number[] = [];
		const rates = [0.2, 0.5, 0.8, 1.2];
		for (let i = 0; i <= 18000; i++) {
			alts.push(alt);
			alt += rates[Math.floor(i / 4500) % rates.length]!;
		}
		const long = roadPieces(alts, 10);
		expect(long.at(-1)!.to).toBe(180000);
		expect(long.length).toBeGreaterThan(1);
		expect(long.length).toBeLessThanOrEqual(400);
		for (const pieces of [short, flat, long]) {
			const pen = notes();
			drawRecord(
				pen,
				{
					width: 720,
					height: 852,
					total: pieces.at(-1)!.to,
					pieces,
					at: null,
					middle: { kind: 'plain' }
				},
				paint(true)
			);
			expectNoNaN(pen.ops);
		}
	});

	it('draws an unplanned ride bright behind the needle and faded ahead', () => {
		const alphas = (unplanned: boolean) => {
			const pen = notes();
			drawRecord(
				pen,
				{
					width: 378,
					height: 372,
					total: 3600,
					pieces: [{ from: 0, to: 3600, tone: 2, heights: [0.5, 0.5], gap: false }],
					at: 1800,
					unplanned,
					middle: { kind: 'plain' }
				},
				paint(false)
			);
			expectNoNaN(pen.ops);
			return pen.ops.filter(([k]) => k === '=globalAlpha').map(([, v]) => v);
		};
		expect(alphas(true)).toEqual([1, 1, 0.34, 1]);
		expect(alphas(false)).toEqual([0.34, 1, 1, 1]);
	});

	it('draws the target ring around a plain label when the dial is null', () => {
		const pen = notes();
		drawRecord(
			pen,
			{
				width: 378,
				height: 372,
				total: 3360,
				pieces: [{ from: 0, to: 3360, tone: 2, heights: [0.5, 0.5], gap: true }],
				at: 100,
				middle: { kind: 'ring', dial: null }
			},
			paint(false)
		);
		expectNoNaN(pen.ops);
		const fills = pen.ops.filter(([k]) => k === '=fillStyle').map(([, v]) => v);
		expect(fills).toContain('#3d2248');
		expect(fills.some((f) => typeof f === 'string' && f.startsWith('rgb('))).toBe(false);
		expect(pen.ops).toContainEqual(['=strokeStyle', '#fff']);
	});

	it('draws nothing in a box too small for a disc', () => {
		const pen = notes();
		const frame = { total: 60, pieces: [], at: null };
		drawRecord(pen, { ...frame, width: 30, height: 30, middle: { kind: 'plain' } }, paint(false));
		expect(pen.ops).toEqual([]);
	});

	it('rests the dial when another frame would not move it, and jumps with Infinity', () => {
		const labels = paint(false).labels;
		const reading = { value: 250, target: 250 };
		const rest = restDial(reading, labels);
		expect(dialRests(rest, reading, labels, 100)).toBe(true);
		const moving = turnDial(rest, { value: 200, target: 250 }, labels, 0.1);
		expect(dialRests(moving, { value: 200, target: 250 }, labels, 100)).toBe(false);
		const jumped = turnDial(moving, { value: 200, target: 250 }, labels, Infinity);
		expect(jumped.value).toBe(200);
		expect(jumped.target).toBe(250);
		expect(dialRests(jumped, { value: 200, target: 250 }, labels, 100)).toBe(true);
	});

	it('keeps the label at rest size when the target is zero', () => {
		const labels = paint(false).labels;
		const dial = turnDial(
			restDial({ value: 0, target: 0 }, labels),
			{ value: 100, target: 0 },
			labels,
			0.1
		);
		expect(dial.size).toBe(1);
		expectNoNaN([['dial', dial.value, dial.target, dial.size, ...dial.rgb]]);
	});

	it('feels the power against its target with the watt slack', () => {
		expect(wattSlack(100)).toBe(8);
		expect(wattSlack(1000)).toBe(50);
		expect(feelOf({ value: 250, target: 250 })).toBe('on');
		expect(feelOf({ value: 200, target: 250 })).toBe('under');
		expect(feelOf({ value: 300, target: 250 })).toBe('over');
		expect(feelOf({ value: 100, target: 100 }, () => 0)).toBe('on');
	});
});
