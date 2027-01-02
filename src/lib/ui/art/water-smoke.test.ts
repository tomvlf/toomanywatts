// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Effort } from '$lib/shared-kernel/effort';
import { ATHLETE } from './athlete.js';
import { TIME } from './time.js';
import { WATER } from './water.js';
import { WATERLIB } from './water-library.js';
import { WATERTIME } from './water-time.js';

const efforts: readonly Effort[] = ['easy', 'medium', 'hard', 'all-out'];

describe('water drawings execute with app-shaped inputs', () => {
	it('draws every swim day and state on Home', () => {
		for (const kind of ['swim', 'swimmedium', 'swimhard'] as const)
			for (const state of [{}, { done: true }, { held: true }]) {
				const picture = WATER.picture(
					{ kind, steps: [[5, 0.8]], written: true, who: 'man', water: 0.6, ...state },
					{ w: 390, h: 844, wide: false, card: 500, words: 120, sign: true, balloon: 0 }
				);
				expect(picture.land).toContain('<');
				expect(picture.rider).toContain('<');
				expect(picture.front).toContain('<');
			}
	});

	it('draws every Library effort, rider, handle and overlay', () => {
		const land = {
			w: 390,
			h: 700,
			y: (x: number) => 420 - x * 0.35,
			foot: 540,
			floor: '#08303f',
			s: 1
		};
		for (const effort of efforts) {
			expect(WATERLIB.scene('swim', effort, land)).toContain('<');
			expect(WATERLIB.rider('swim', effort, 'woman')).toContain('<');
			expect(WATERLIB.stand('swim', effort, land, 180).move).toContain('translate');
			expect(WATERLIB.over('swim', effort, land)).toContain('<');
			expect(WATERLIB.FLOOR.swim[effort]).toMatch(/^#/);
		}
	});

	it('draws the Athlete room of every sport around the labels that are there', () => {
		const place = { wide: false, high: 420, z: 420 / 440, cx: 195, y: (v: number) => 270 + v };
		for (const sport of ['ride', 'run', 'swim', 'row'] as const)
			for (const wide of [false, true]) {
				const w = wide ? 1000 : 390;
				const { back, front, you } = ATHLETE.room({
					w,
					h: 700,
					place: { ...place, wide, cx: w / 2 },
					sport,
					who: 'woman',
					kg: null,
					full: 0.5,
					labels: { main: { x: 20, y: 400, w: 120, h: 60 } }
				});
				expect(back + front).not.toMatch(/undefined|NaN/);
				// One dotted line for the one label.
				expect(front.match(/stroke-dasharray/g)).toHaveLength(1);
				expect(you.every(Number.isFinite)).toBe(true);
			}
	});

	it('draws every Time machine view and thumbnail', () => {
		const road = Array.from({ length: 12 }, (_, i) => ({
			x: 80 + i * 15,
			y: 100 + i * 35,
			w: 8 + i
		}));
		const rows = Array.from({ length: 6 }, (_, i) => ({
			y: 150 + i * 65,
			left: 150,
			right: 280,
			then: 100
		}));
		expect(WATERTIME.numbers('swim', { w: 390, h: 650, road, rows, run: true })).toContain('<');
		const now = [
			[30, 200],
			[360, 420]
		] as const;
		const then = [
			[30, 240],
			[360, 460]
		] as const;
		expect(
			WATERTIME.power('swim', {
				w: 390,
				h: 650,
				now,
				then,
				foot: 570,
				words: [{ x: 0, y: 0, w: 390, h: 100 }],
				run: true
			})
		).toContain('<');
		const lane = road.map(({ x, y, w }) => ({ x, y, w }));
		expect(
			WATERTIME.place('open3', {
				w: 390,
				h: 650,
				top: 100,
				u: 1,
				road: lane,
				mount: null
			})
		).toContain('<');
		expect(WATERTIME.thumb('open3', 60, 44)).toContain('<');
		expect(
			TIME.bottles({
				w: 390,
				h: 650,
				pair: [
					{ x: 60, y: 300, k: 0.8, level: 100 },
					{ x: 240, y: 260, k: 0.9, level: 80 }
				],
				run: false,
				behind: WATERTIME.land.swim
			})
		).toContain('<');
	});
});
