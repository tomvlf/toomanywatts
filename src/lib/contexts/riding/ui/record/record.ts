// SPDX-License-Identifier: Apache-2.0
/**
 * The record: a whole ride wound once round a disc, turned so that now is under the needle.
 * Ported one to one from docs/prototypes/ride/p07-record.js; golden.mjs proves it call by call.
 * Pure: no DOM, no tokens, no clock. The component reads the colors and hands over the canvas.
 */

const TAU = Math.PI * 2;

/** The part of a 2D canvas context the record draws with. */
export type Pen = Pick<
	CanvasRenderingContext2D,
	| 'arc'
	| 'beginPath'
	| 'clip'
	| 'fill'
	| 'fillStyle'
	| 'globalAlpha'
	| 'lineJoin'
	| 'lineTo'
	| 'lineWidth'
	| 'moveTo'
	| 'restore'
	| 'rotate'
	| 'save'
	| 'stroke'
	| 'strokeStyle'
	| 'translate'
>;

/** One piece of the ride in its own unit: seconds of a workout, metres of a road. */
export type Piece = Readonly<{
	/** Where it begins. */
	from: number;
	/** Where it ends. */
	to: number;
	/** Index into `RecordPaint.tones`: a power zone, a steepness, or 0 for neither. */
	tone: number;
	/** Heights from 0 to 1 at evenly spaced places from `from` to `to`; two or more. */
	heights: readonly number[];
	/** A workout step ends in a gap; pieces of road run into each other. */
	gap: boolean;
}>;

/** A color as red, green and blue, each from 0 to 255. */
export type Rgb = readonly [number, number, number];
/** How the power sits against its target. */
export type Feel = 'under' | 'on' | 'over';

/** All colors of the record. */
export type RecordPaint = Readonly<{
	/** Indexed by `Piece.tone`. */
	tones: readonly string[];
	/** The record itself. */
	vinyl: string;
	/** The fine rings in the vinyl. */
	fine: string;
	/** The label without a target. */
	hub: string;
	/** Needle, target ring and engraved line. */
	mark: string;
	/** The outside label's plain land, the ridden track and the rider. */
	map: Readonly<{ land: string; track: string; me: string }>;
	/** The color of the label when under, on or over the target. */
	labels: Readonly<Record<Feel, Rgb>>;
}>;

/** What the middle of the record shows. */
export type Middle =
	/** The power against its ring; no dial while there is no reading, so nothing looks on target. */
	| Readonly<{ kind: 'ring'; dial: Dial | null }>
	/** Only words. */
	| Readonly<{ kind: 'plain' }>
	/** Draws inside the clipped circle, with the origin in its centre. */
	| Readonly<{ kind: 'map'; draw: (pen: Pen, radius: number) => void }>;

/** Everything needed to draw the record once. */
export type RecordFrame = Readonly<{
	/** The canvas in CSS pixels. */
	width: number;
	/** The height of the canvas in pixels. */
	height: number;
	/** The ride's length, in the unit of the pieces. */
	total: number;
	/** The pieces of the ride. */
	pieces: readonly Piece[];
	/** Where the ride is now; null for a record at rest, on the shelf and on the finish screen. */
	at: number | null;
	/**
	 * A ride without a plan: the pieces are what was ridden, so they stay bright and what is left
	 * of the turn before fades. The prototype does not draw this one.
	 */
	unplanned?: boolean;
	/** The workout's intensity, 1 as prescribed; it counts from the current step on. */
	bias?: number;
	/** What was really ridden, from `Groove.path`. */
	groove?: Path2D | null;
	/** What the middle shows. */
	middle: Middle;
}>;

/** Radii in CSS pixels: the edge, where the pieces stand, and the label. */
export function measureRecord(width: number, height: number, ring: boolean) {
	const r = Math.min(width, height) / 2 - 16;
	const inner = r * (ring ? 0.67 : 0.6);
	return { r, inner, deep: r - 6 - inner, hub: inner - 6, ring: (inner - 6) * 0.84 };
}

/** The height of a piece at a place in it. */
function heightAt(piece: Piece, x: number): number {
	const { from, to, heights } = piece;
	const last = heights.length - 1;
	const place = Math.min(1, Math.max(0, (x - from) / (to - from))) * last;
	const i = Math.min(last - 1, Math.floor(place));
	return heights[i]! + (heights[i + 1]! - heights[i]!) * (place - i);
}

/** Draw one frame. The canvas is cleared and scaled to CSS pixels before this. */
export function drawRecord(c: Pen, frame: RecordFrame, paint: RecordPaint): void {
	const { width, height, total, at, middle } = frame;
	const { r, inner, deep, hub, ring } = measureRecord(width, height, middle.kind === 'ring');
	// Too small for a disc, for example while the page is still being laid out.
	if (Math.min(r, inner, hub) <= 0) return;
	const turn = at === null ? 0 : (at / total) * TAU;
	c.translate(width / 2, height / 2 + 6);
	c.fillStyle = paint.vinyl;
	c.beginPath();
	c.arc(0, 0, r, 0, 7);
	c.fill();
	c.strokeStyle = paint.fine;
	c.lineWidth = 1;
	for (let q = inner + 6; q < r; q += 7) {
		c.beginPath();
		c.arc(0, 0, q, 0, 7);
		c.stroke();
	}

	/** The angle on the disc for a moment in the workout. */
	const angle = (x: number) => (x / total) * TAU - TAU / 4 - turn;
	const now = at ?? 0;
	/** Draws a part of the ring. */
	const strip = (piece: Piece, from: number, to: number, alpha: number) => {
		if (to <= from) return;
		const a = angle(from);
		const b = angle(to) - (piece.gap && to === piece.to ? 0.014 : -0.004);
		const hard = at !== null && piece.to > at ? (frame.bias ?? 1) : 1;
		c.globalAlpha = alpha;
		c.fillStyle = paint.tones[piece.tone] ?? paint.tones[0]!;
		c.beginPath();
		const n = Math.max(2, Math.ceil(Math.abs(b - a) / 0.03));
		for (let i = 0; i <= n; i++) {
			const t = a + ((b - a) * i) / n;
			// Half a unit before the end, so a step never reads its neighbour's height.
			const x = Math.min(from + ((to - from) * i) / n, piece.to - 0.5);
			const q = inner + deep * Math.min(1, heightAt(piece, x) * hard);
			c.lineTo(Math.cos(t) * q, Math.sin(t) * q);
		}
		c.arc(0, 0, inner, b, a, true);
		c.fill();
		c.globalAlpha = 1;
	};
	const [behind, ahead] = frame.unplanned ? [1, 0.34] : [0.34, 1];
	for (const piece of frame.pieces) {
		strip(piece, piece.from, Math.min(piece.to, now), behind);
		// On the finish screen the prescription steps back behind what was ridden.
		strip(piece, Math.max(piece.from, now), piece.to, at === null && frame.groove ? 0.5 : ahead);
	}

	if (frame.groove) {
		c.save();
		c.rotate(-turn);
		c.strokeStyle = paint.mark;
		c.lineWidth = Math.max(2, r / 90);
		c.lineJoin = 'round';
		c.stroke(frame.groove);
		c.restore();
	}

	if (middle.kind === 'map') {
		c.save();
		c.beginPath();
		c.arc(0, 0, hub, 0, 7);
		c.clip();
		middle.draw(c, inner);
		c.restore();
	} else {
		const dial = middle.kind === 'ring' ? middle.dial : null;
		c.fillStyle = dial ? `rgb(${dial.rgb.map(Math.round).join(' ')})` : paint.hub;
		c.beginPath();
		c.arc(0, 0, dial ? ring * dial.size : hub, 0, 7);
		c.fill();
		if (middle.kind === 'ring') {
			const line = Math.max(3, r / 55);
			c.strokeStyle = paint.mark;
			c.lineWidth = line;
			c.beginPath();
			c.arc(0, 0, ring + line / 2, 0, 7);
			c.stroke();
		}
	}

	if (at !== null) {
		c.fillStyle = paint.mark;
		c.beginPath();
		c.moveTo(0, -inner + 4);
		c.lineTo(-13, -r - 14);
		c.lineTo(13, -r - 14);
		c.fill();
	}
}

/** What the label follows: the power (or speed) now and what the step asks for. */
export type Reading = Readonly<{ value: number; target: number }>;
/** How far from the target still counts as on it, in the unit of the target. */
export type Slack = (target: number) => number;
/** Watts: 5%, and at least 8 W so that an easy step does not nag. */
export const wattSlack: Slack = (target) => Math.max(8, target * 0.05);

/** Whether a reading is under, on or over its target. */
export function feelOf({ value, target }: Reading, slack: Slack = wattSlack): Feel {
	const off = value - target;
	return off < -slack(target) ? 'under' : off > slack(target) ? 'over' : 'on';
}

/** The moving label: the reading as it glides, its size against the ring, and its color. */
export type Dial = Readonly<{ value: number; target: number; size: number; rgb: Rgb }>;

/** A dial that starts on target, for the first reading of a ride. */
export const restDial = ({ value, target }: Reading, labels: RecordPaint['labels']): Dial => ({
	value,
	target,
	size: 1,
	rgb: labels.on
});

/** The label's size for a reading: close to its ring when on target, then twice the gap. */
function sizeFor(value: number, target: number, asked: number, slack: Slack): number {
	if (!asked) return 1;
	const gap = value / target - 1;
	const free = slack(asked) / asked;
	const size = Math.abs(gap) < free ? gap * 0.25 : gap - Math.sign(gap) * free * 0.75;
	return Math.min(1.19, Math.max(0.5, 1 + size * 2));
}

/** Move the dial toward a reading by `dt` seconds. `Infinity` jumps, for reduced motion. */
export function turnDial(
	dial: Dial,
	reading: Reading,
	labels: RecordPaint['labels'],
	dt: number,
	slack: Slack = wattSlack
): Dial {
	const glide = 1 - Math.exp(-dt * 3.2);
	const value = dial.value + (reading.value - dial.value) * glide;
	const target = dial.target + (reading.target - dial.target) * glide;
	const ease = Math.min(1, dt * 5);
	const goal = labels[feelOf(reading, slack)];
	const size = dial.size + (sizeFor(value, target, reading.target, slack) - dial.size) * ease;
	/** Mixes the red, green or blue of the old and the new colour. */
	const mix = (i: 0 | 1 | 2) => dial.rgb[i] + (goal[i] - dial.rgb[i]) * ease;
	return { value, target, size, rgb: [mix(0), mix(1), mix(2)] };
}

/** True once another frame would not visibly move the label, so drawing can stop. */
export function dialRests(
	dial: Dial,
	reading: Reading,
	labels: RecordPaint['labels'],
	ring: number,
	slack: Slack = wattSlack
): boolean {
	const end = turnDial(dial, reading, labels, Infinity, slack);
	return (
		Math.abs(end.size - dial.size) * ring < 0.25 &&
		end.rgb.every((part, i) => Math.abs(part - dial.rgb[i]!) < 1)
	);
}

/** Seconds in one point of the engraved line. */
export const GROOVE_SECONDS = 5;
/** Beyond this many points neighbours merge, so a long ride never costs more to draw. */
export const GROOVE_POINTS = 1440;

/** One point of the line, made of one or more seconds. */
type Cut = { x: number; sum: number; read: number; seconds: number };
/** Where a path is drawn; `Path2D` in the app. */
export type PathSink = Readonly<{
	/** Go to a place without drawing. */
	moveTo(x: number, y: number): void;
	/** Draw a line to a place. */
	lineTo(x: number, y: number): void;
}>;

/** What was really ridden, cut into the record one second at a time. */
export class Groove {
	/** The points so far. */
	#cuts: Cut[] = [];
	/** How many seconds one point holds now. */
	#seconds = GROOVE_SECONDS;

	/** How many points there are. */
	get length(): number {
		return this.#cuts.length;
	}

	/** One recorded second: where the ride was, and the reading, or null when there was none. */
	add(x: number, value: number | null): void {
		let cut = this.#cuts.at(-1);
		if (!cut || cut.seconds >= this.#seconds) {
			if (this.#cuts.length >= GROOVE_POINTS) this.#merge();
			cut = { x, sum: 0, read: 0, seconds: 0 };
			this.#cuts.push(cut);
		}
		cut.seconds++;
		if (value === null) return;
		cut.sum += value;
		cut.read++;
	}

	/** Join points two by two, except across a skip or a step back. */
	#merge(): void {
		const merged: Cut[] = [];
		for (let i = 0; i < this.#cuts.length; i++) {
			const cut = this.#cuts[i]!;
			const next = this.#cuts[i + 1];
			if (!next || jumps(cut, next)) merged.push(cut);
			else {
				merged.push({
					x: cut.x,
					sum: cut.sum + next.sum,
					read: cut.read + next.read,
					seconds: cut.seconds + next.seconds
				});
				i++;
			}
		}
		this.#cuts = merged;
		this.#seconds *= 2;
	}

	/**
	 * Draw the line for a record of these radii, unturned. `threshold` is the FTP, or the threshold
	 * speed. The needle lifts where the ride jumped and where nothing was measured.
	 */
	path(
		sink: PathSink,
		/** The length of the ride, the threshold, and where the line lies on the record. */
		o: Readonly<{ total: number; threshold: number; inner: number; deep: number }>
	): void {
		let before: Cut | null = null;
		for (const cut of this.#cuts) {
			if (!cut.read) {
				before = null;
				continue;
			}
			const a = (cut.x / o.total) * TAU - TAU / 4;
			const q = o.inner + o.deep * Math.min(1, cut.sum / cut.read / o.threshold / 1.3);
			sink[before && !jumps(before, cut) ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
			before = cut;
		}
	}
}

/** The next point does not follow on from this one: the rider skipped or went back. */
const jumps = (a: Cut, b: Cut) => Math.abs(b.x - a.x) > a.seconds * 2;

/** Four bands for a road, by its grade in percent: easy, steady, steep, very steep. */
export const steepness = (grade: number) => (grade < 3 ? 1 : grade < 6 ? 2 : grade < 9 ? 3 : 4);

/** At most this many looks at a road; a long course is cut in longer lengths. */
const ROAD_CUTS = 400;

/**
 * A road as pieces of one steepness. `altitudes` lie `every` metres apart from the start to the end.
 */
export function roadPieces(altitudes: readonly number[], every: number): Piece[] {
	const last = altitudes.length - 1;
	if (last < 1) return [];
	const low = altitudes.reduce((a, b) => Math.min(a, b));
	const high = altitudes.reduce((a, b) => Math.max(a, b));
	/** The height of the road at a point, as a share of the picture. */
	const height = (i: number) => 0.14 + 0.82 * ((altitudes[i]! - low) / (high - low || 1));
	const cut = Math.max(Math.round(100 / every), Math.ceil(last / ROAD_CUTS));
	const bands: { from: number; to: number; tone: number }[] = [];
	for (let i = 0; i < last; i += cut) {
		const to = Math.min(last, i + cut);
		const grade = ((altitudes[to]! - altitudes[i]!) / Math.max(1, (to - i) * every)) * 100;
		const tone = steepness(grade);
		const band = bands.at(-1);
		if (band?.tone === tone) band.to = to;
		else bands.push({ from: i, to, tone });
	}
	return bands.map(({ from, to, tone }) => ({
		from: from * every,
		to: to * every,
		tone,
		heights: Array.from({ length: to - from + 1 }, (_, i) => height(from + i)),
		gap: false
	}));
}
