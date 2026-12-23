// SPDX-License-Identifier: Apache-2.0
// Runs the prototype's own drawing code, notes every canvas call it makes, and checks that
// record.ts makes the same ones. Usage:
// node proposals/ride-record-cockpit/golden.mjs [--write]   (--write renews record.golden.json)
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Groove, drawRecord, measureRecord, restDial, roadPieces, turnDial } from './record.ts';

const page7 = new URL('../../docs/prototypes/ride/index.html', import.meta.url);
const file = new URL('record.golden.json', import.meta.url);
/** The disc's canvas on a phone, a small phone, a phone on its side and a desktop. */
const SIZES = [
	[378, 372],
	[348, 196],
	[372, 378],
	[720, 852]
];
/** [name, screen, ride, legs, what happens first] */
const STATES = [
	['shelf workout', 'start', 'workout'],
	['shelf climb', 'start', 'climb'],
	['on', 'ride', 'workout', 0],
	['under', 'ride', 'workout', -1],
	['over', 'ride', 'workout', 1],
	['bias', 'ride', 'workout', 0, 'bias'],
	['extended', 'ride', 'workout', 0, 'extend'],
	['skipped', 'ride', 'workout', 0, 'skip'],
	['back', 'ride', 'workout', 0, 'back'],
	['climb', 'ride', 'climb', 0],
	['outside', 'ride', 'outside', 0],
	['finish workout', 'done', 'workout', 0],
	['finish climb', 'done', 'climb', 0]
];
const FRAMES = [0.016, 0.016, 0.033, 0.05, 0.1];

const round = (value) =>
	typeof value === 'number' ? Math.round(value * 1e4) / 1e4 + 0 : (value ?? null);
/** A pen that writes down what it is asked to draw. */
function notes() {
	const ops = [];
	const set = {};
	const plain = (v) => (v && v.ops ? v.ops : round(v));
	return new Proxy(
		{ ops },
		{
			get: (_, key) => {
				if (key === 'ops') return ops;
				// A real canvas gives back what was set, and the prototype reads its line width.
				if (key in set) return set[key];
				return (...args) => void ops.push([String(key), ...args.map(plain)]);
			},
			set: (_, key, value) => {
				set[key] = value;
				ops.push(['=' + String(key), round(value)]);
				return true;
			}
		}
	);
}
/** The first point of a path is its start, whichever call puts it there. */
const same = (ops) =>
	ops.map((op) =>
		op[0] === 'stroke' && Array.isArray(op[1]) && op[1].length
			? ['stroke', [['moveTo', ...op[1][0].slice(1)], ...op[1].slice(1)]]
			: op
	);
const print = (ops) => createHash('sha256').update(JSON.stringify(ops)).digest('hex').slice(0, 16);

/** Runs in the prototype: draw one state at one size and read back the calls and what went in. */
function run([size, [, screen, ride, legs = 0, first], frames, source]) {
	const make = new Function(`const round = ${source.round}; return ${source.notes}`)();
	window.Path2D = function () {
		return make();
	};
	const proto = K.list.find((p) => p.id === 'record');
	const root = document.createElement('div');
	document.body.append(root);
	let pen;
	let wanted = null;
	K.fit = (canvas) => {
		const own = make();
		if (!wanted || canvas.matches?.(wanted)) pen = own;
		return { c: own, w: size[0], h: size[1] };
	};
	K.map = () => {};
	const at = { workout: 1706, climb: 5290, outside: 11300 }[ride];
	R.load(ride, screen === 'done' ? 1e9 : at);
	R.legs = legs;
	const live = screen === 'ride';
	const quiet = () => {
		for (const row of R.s.trace) row.p = Math.round(row.p * 10) / 10;
	};
	const readings = [];
	const said = () => [R.v.power, R.v.target];
	quiet();
	let start = null;
	let view;
	if (live) {
		// Let the legs and the action settle into the ride, then stop short of the next second.
		for (let i = 0; i < 160; i++) R.run(0.25);
		if (first === 'bias') R.setBias(112);
		else if (first) R.do(first);
		if (first === 'skip' || first === 'back') for (let i = 0; i < 80; i++) R.run(0.25);
		quiet();
		view = proto.ride(root);
		start = { value: R.e.power, target: R.e.target };
		for (const dt of frames) {
			R.run(dt);
			readings.push([dt, ...said()]);
			view.frame(dt);
		}
	} else {
		if (screen === 'start') wanted = `[data-ride="${ride}"]`;
		view = screen === 'start' ? proto.start(root) : proto.done(root);
		view.frame(0);
	}
	const shape = R.peek(ride);
	const now = screen === 'start' ? shape : R.ride;
	return {
		ops: pen.ops,
		total: now.total,
		at: live ? R.e.x : null,
		bias: live && ride === 'workout' ? R.s.bias / 100 : 1,
		parts: ride === 'workout' ? now.parts.map((p) => [p.from, p.to, p.p0, p.p1]) : null,
		road: now.ele
			? Array.from({ length: Math.round(now.total / 10) + 1 }, (_, i) => now.ele(i * 10))
			: null,
		trace: ride === 'workout' && screen !== 'start' ? R.s.trace.map((t) => [t.x, t.p]) : null,
		ftp: R.ftp,
		start,
		readings
	};
}

/** The prototype's look, in the shape record.ts takes. */
const ZONES = ['', '#9d8fb5', '#5fa8ee', '#5fcf94', '#f3c04a', '#ff9350', '#ff6257', '#d17af0'];
const ROAD = ['', '#5fcf94', '#f3c04a', '#ff9350', '#ff5a6e'];
const paint = (road) => ({
	tones: road ? ROAD : ZONES,
	vinyl: '#1b0b22',
	fine: 'rgb(255 255 255 / 0.05)',
	hub: '#3d2248',
	mark: '#fff',
	labels: { on: [109, 68, 137], under: [38, 98, 205], over: [201, 54, 44] }
});
const zone = (share) =>
	[0.55, 0.75, 0.9, 1.05, 1.2, 1.5, 99].findIndex((top) => Math.round(share * 100) / 100 <= top) +
	1;

/** The same state through record.ts. */
function mine([w, h], input) {
	const { total, at, bias, readings, start } = input;
	const pieces = input.road
		? roadPieces(input.road, 10)
		: input.parts.map(([from, to, p0, p1]) => ({
				from,
				to,
				tone: zone((p0 + p1) / 2),
				heights: [p0 / 1.3, p1 / 1.3],
				gap: true
			}));
	const look = paint(!!input.road);
	const ring = at !== null && !input.road;
	const { inner, deep } = measureRecord(w, h, ring);
	let groove = null;
	if (input.trace) {
		const cuts = new Groove();
		for (const [x, p] of input.trace) cuts.add(x, p);
		groove = notes();
		cuts.path(groove, { total, threshold: input.ftp, inner, deep });
	}
	let dial = null;
	if (ring) {
		dial = restDial(start, look.labels);
		for (const [dt, value, target] of readings)
			dial = turnDial(dial, { value, target }, look.labels, dt);
	}
	const pen = notes();
	const map = input.outside && {
		kind: 'map',
		draw: (c, radius) => c.drawImage(null, -radius, -radius, radius * 2, radius * 2)
	};
	const middle = ring ? { kind: 'ring', dial } : map || { kind: 'plain' };
	drawRecord(pen, { width: w, height: h, total, pieces, at, bias, groove, middle }, look);
	return pen.ops;
}

/** Seconds that follow on from each other as one run: [first x, [watts, ...]]. */
const runs = (trace) =>
	trace?.reduce((out, [x, p]) => {
		const last = out.at(-1);
		if (last && x === last[0] + last[1].length) last[1].push(p);
		else out.push([x, [p]]);
		return out;
	}, []) ?? null;
const unrun = (list) => list?.flatMap(([x, ps]) => ps.map((p, i) => [x + i, p])) ?? null;
const tenth = (value) => Math.round(value * 10) / 10;

const browser = await chromium.launch();
const golden = { rides: {}, frames: [] };
let wrong = 0;
let count = 0;
let calls = 0;
try {
	const context = await browser.newContext({ reducedMotion: 'no-preference' });
	// The page's own loop must not draw in between.
	await context.addInitScript(() => (window.requestAnimationFrame = () => 0));
	for (const state of STATES) {
		const page = await context.newPage();
		await page.goto(page7.href + '#record--start', { waitUntil: 'domcontentloaded' });
		for (const size of SIZES) {
			await page.reload({ waitUntil: 'domcontentloaded' });
			const source = { round: String(round), notes: String(notes) };
			const input = await page.evaluate(run, [size, state, FRAMES, source]);
			input.outside = state[0] === 'outside';
			const theirs = same(input.ops).map((op) =>
				op[0] === 'drawImage' ? [op[0], null, ...op.slice(2)] : op
			);
			const ours = same(mine(size, input));
			count++;
			calls += theirs.reduce((n, op) => n + (Array.isArray(op[1]) ? op[1].length : 1), 0);
			if (/null/.test(JSON.stringify([theirs, ours]).replaceAll('["drawImage",null', '')))
				throw new Error(`${state[0]}: a call without a number`);
			const at = theirs.findIndex((op, i) => JSON.stringify(op) !== JSON.stringify(ours[i]));
			if (at >= 0 || theirs.length !== ours.length) {
				wrong++;
				const show = (op) => JSON.stringify(op)?.slice(0, 160);
				console.error(
					`${state[0]} at ${size.join(' x ')}: call ${at} of ${theirs.length}/${ours.length}`
				);
				console.error(`  prototype ${show(theirs[at])}\n  record.ts ${show(ours[at])}`);
			}
			// The stored numbers are short, so the prints are of record.ts on those short numbers.
			const { parts, road, trace } = input;
			golden.rides[state[0]] ??= {
				total: input.total,
				ftp: input.ftp,
				parts,
				road: road?.map(tenth) ?? null,
				runs: runs(trace)
			};
			const short = {
				state: state[0],
				size,
				at: round(input.at),
				bias: input.bias,
				start: input.start && {
					value: round(input.start.value),
					target: round(input.start.target)
				},
				readings: input.readings
			};
			const ride = golden.rides[state[0]];
			const kept = { ...ride, trace: unrun(ride.runs), ...short, outside: input.outside };
			golden.frames.push({ ...short, print: print(same(mine(size, kept))) });
		}
		await page.close();
	}
} finally {
	await browser.close();
}
console.log(`${count - wrong} of ${count} frames are the same, ${calls} calls`);
const text = JSON.stringify(golden).replace(/\},\{"state"/g, '},\n{"state"') + '\n';
if (process.argv.includes('--write')) writeFileSync(file, text);
else if (existsSync(file) && readFileSync(file, 'utf8') !== text) {
	console.error('record.golden.json is out of date: run with --write');
	wrong++;
}
process.exit(wrong ? 1 : 0);
