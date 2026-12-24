// SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { measureRoad, roadFrame, type RoadSeason, type RoadSize } from './road';

const golden = JSON.parse(
	readFileSync(new URL('./road.golden.json', import.meta.url), 'utf8')
) as Array<{
	state: string;
	box: { w: number; h: number; card: number; head: number; wide: boolean };
	season: RoadSeason;
	frames: Array<Record<string, unknown> & { at: number }>;
}>;

const short = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const round = (value: number) => Math.round(value * 1e4) / 1e4;
const one = (value: number) => +value.toFixed(1);

/** One frame of road.ts in the same shape as the prototype read it. */
function mine(size: RoadSize, season: RoadSeason, at: number) {
	const f = roadFrame(size, season, at);
	return {
		hills: f.ridges.map((r) => [r.d, r.fill]),
		ridden: f.ridden,
		dots: f.dots,
		flag: [f.flag.x, f.flag.y - f.flag.lift, f.flag.scale, -f.flag.x, -f.flag.y],
		beads: f.beads.map((b) => [b.x, b.y, one(b.r), one(b.ring)]),
		stops: f.stops.map((s) => [
			s.index,
			one(s.x),
			one(s.y),
			s.size,
			s.scale,
			s.left,
			s.here,
			s.opacity
		]),
		end: f.end && [one(f.end.x), one(f.end.y)],
		rider: [one(f.rider.x), f.rider.y, one(f.rider.turn)],
		far: [one(f.far.x), one(f.far.y)]
	};
}

/** Long paths as a fingerprint, numbers to four decimals. */
function pack(frame: Record<string, unknown>) {
	return {
		hills: `${(frame.hills as unknown[]).length} ${short(JSON.stringify(frame.hills))}`,
		ridden: short(frame.ridden as string),
		dots: short(frame.dots as string),
		...Object.fromEntries(
			['flag', 'beads', 'stops', 'end', 'rider', 'far'].map((key) => [
				key,
				JSON.parse(
					JSON.stringify(frame[key], (_, v) => (typeof v === 'number' ? round(v) : v))
				)
			])
		)
	};
}

describe('road geometry', () => {
	it('replays all golden frames from the prototype', () => {
		let differences = 0;
		for (const testCase of golden) {
			const { w, h, card, head, wide } = testCase.box;
			const size = measureRoad(w, h, card, head, wide);
			for (const frame of testCase.frames) {
				const { at, ...rest } = frame;
				// The golden file stores already-packed frames; pack our own and compare.
				const have = pack(mine(size, testCase.season, at));
				for (const key of Object.keys(rest) as Array<string>) {
					const restVal = (rest as Record<string, unknown>)[key];
					const haveVal = (have as Record<string, unknown>)[key];
					if (JSON.stringify(restVal) !== JSON.stringify(haveVal)) {
						differences++;
						console.error(
							`${testCase.state} ${w}x${h} at ${at} ${key}:\n  want ${JSON.stringify(restVal).slice(0, 200)}\n  have ${JSON.stringify(haveVal).slice(0, 200)}`
						);
					}
				}
			}
		}
		expect(differences).toBe(0);
	});

	it('handles edge cases without NaN', () => {
		const size = measureRoad(390, 780, 200, 80, false);
		// Not started: no ridden road
		const notStarted: RoadSeason = { minutes: [100, 200], current: null, now: 1, started: false };
		const frame1 = roadFrame(size, notStarted, 1);
		expect(frame1.ridden).toBe('');
		expect(frame1.dots).toBeTruthy();

		// Finished: bike at the flag
		const finished: RoadSeason = { minutes: [100, 200], current: null, now: 3, started: true };
		const frame2 = roadFrame(size, finished, 3);
		expect(frame2.end).not.toBeNull();

		// One week
		const oneWeek: RoadSeason = { minutes: [100], current: 0, now: 1, started: true };
		const frame3 = roadFrame(size, oneWeek, 1);
		expect(frame3.stops.length).toBeGreaterThan(0);

		// Weeks of 0 minutes
		const zeroWeeks: RoadSeason = { minutes: [0, 0, 0], current: 1, now: 2, started: true };
		const frame4 = roadFrame(size, zeroWeeks, 2);
		expect(JSON.stringify(frame4)).not.toContain('NaN');

		// 60 weeks
		const manyWeeks: RoadSeason = {
			minutes: Array(60).fill(300),
			current: 30,
			now: 31,
			started: true
		};
		const frame5 = roadFrame(size, manyWeeks, 31);
		expect(JSON.stringify(frame5)).not.toContain('NaN');
		expect(frame5.stops.length + frame5.beads.length).toBeGreaterThan(0);
	});

	it('keeps a positive step when a tall card leaves no room on a short screen', () => {
		// 360x640 with a tall Today card: the floor sits just under the heading.
		const size = measureRoad(360, 390, 237, 78, false);
		expect(size.rise).toBeGreaterThan(0);
		expect(size.step).toBeGreaterThan(0);
		const season: RoadSeason = { minutes: [100, 200, 300], current: 1, now: 2, started: true };
		const frame = roadFrame(size, season, 2);
		expect(JSON.stringify(frame)).not.toContain('NaN');
		expect(frame.stops.length).toBeGreaterThan(0);
	});
});
