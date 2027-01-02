// SPDX-License-Identifier: Apache-2.0
// Made-up workouts for the preview of the Library: a few shapes for every sport and effort, stretched
// to the time you choose. A step is [minutes, effort from 0 to 1.4, effort at its end].
import { clamp, dice, range } from './scenery.js';

/** From how long to how long you can choose, and the stones beside the road. */
export const TIMES = {
	ride: { from: 20, to: 180, stones: [60, 120, 180] },
	run: { from: 20, to: 120, stones: [30, 60, 90, 120] },
	swim: { from: 15, to: 75, stones: [30, 60] },
	row: { from: 20, to: 100, stones: [30, 60, 90] }
};
/** How a time is written: 45 min, 1 h, 1 h 15. */
export const written = (minutes) => {
	const [h, m] = [Math.floor(minutes / 60), minutes % 60];
	return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
};
/** Parts that come back: [minutes hard, minutes easy, effort hard, the kind of training]. */
const PARTS = {
	easy: [],
	medium: [
		[10, 3, 0.84, 'Tempo'],
		[1, 1, 0.9, 'Tempo'],
		[12, 4, 0.82, 'Tempo'],
		[20, 5, 0.8, 'Tempo']
	],
	hard: [
		[15, 5, 0.92, 'Sweet spot'],
		[8, 4, 1, 'Threshold'],
		[5, 3, 1.04, 'Threshold'],
		[20, 6, 0.91, 'Sweet spot']
	],
	allout: [
		[3, 3, 1.2, 'VO₂max'],
		[1, 1, 1.32, 'Anaerobic'],
		[0.5, 0.5, 1.36, 'Anaerobic'],
		[4, 3, 1.15, 'VO₂max']
	]
};
/** In the water you count metres: how far a minute of work is. */
const METRES = { swim: 50, row: 250 };
const named = (sport, count, minutes) => {
	const metres = METRES[sport];
	if (metres) {
		const far = Math.max(metres / 2, Math.round((minutes * metres) / (metres / 2)) * (metres / 2));
		return `${count} × ${far >= 1000 && far % 500 === 0 ? `${far / 1000} km` : `${far} m`}`;
	}
	return `${count} × ${minutes < 1 ? `${minutes * 60} s` : `${minutes} min`}`;
};
/** The workouts for a time and an effort, the best one first. */
export const workouts = (sport, effort, minutes) => {
	const warm = clamp(Math.round(minutes * 0.18), 4, 15);
	const made = (name, kind, steps) => {
		const load = steps.reduce((sum, [m, a, b = a]) => sum + (m * ((a + b) / 2) ** 2 * 100) / 60, 0);
		return { name, kind, steps, minutes, load: Math.round(load) };
	};
	if (effort === 'easy') {
		const mid = minutes - 2 * warm;
		const waves = Math.max(3, Math.round(mid / 9));
		return [
			made('Steady', 'Endurance', [
				[warm, 0.5, 0.68],
				[mid, 0.68],
				[warm, 0.66, 0.48]
			]),
			made('Rolling', 'Endurance', [
				[warm, 0.5, 0.64],
				...range(waves, (i) => [mid / waves, i % 2 ? 0.72 : 0.62]),
				[warm, 0.62, 0.48]
			]),
			made('Slow', 'Recovery', [[minutes, 0.5]]),
			made('Faster end', 'Endurance', [
				[warm, 0.5, 0.64],
				[mid, 0.64, 0.76],
				[warm, 0.62, 0.48]
			])
		];
	}
	return PARTS[effort].map(([on, off, high, kind]) => {
		const room = minutes - 2 * warm;
		const count = clamp(Math.round((room + off) / (on + off)), 1, effort === 'allout' ? 20 : 12);
		// What is left over makes the warm-up longer.
		const rest = Math.max(0, minutes - count * on - (count - 1) * off);
		const parts = range(count * 2 - 1, (i) => (i % 2 ? [off, 0.55] : [on, high]));
		return made(named(sport, count, on), kind, [
			[rest * 0.55, 0.5, 0.72],
			...parts,
			[rest * 0.45, 0.62, 0.46]
		]);
	});
};
/** How many workouts there are for each time, for the bars. */
export const counts = (sport, effort) => {
	const { from, to } = TIMES[sport];
	const roll = dice(effort.length * 7 + sport.length);
	const top = { easy: 0.14, medium: 0.34, hard: 0.3, allout: 0.22 }[effort];
	return range((to - from) / 5 + 1, (i) => {
		const u = (i * 5) / (to - from);
		const high = Math.exp(-(((u - top) / (u < top ? 0.16 : 0.3)) ** 2));
		return Math.round(clamp(high * (0.75 + roll() * 0.4) + roll() * 0.08, 0.04, 1) * 40);
	});
};
