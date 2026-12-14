// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { estimateCriticalSpeed, estimateFromTest, type RunPaceCurve } from './pace-estimate';

const now = Date.UTC(2026, 11, 12, 12);
const day = 86_400_000;
/** Paces a runner with critical speed `cs` (m/s) and D′ `dPrime` (m) would hold. */
const modelPace = (seconds: number, cs: number, dPrime: number) =>
	(seconds * 1000) / (cs * seconds + dPrime);
const run = (id: string, daysAgo: number, curve: Record<number, number>): RunPaceCurve => ({
	recordingId: id,
	at: now - daysAgo * day,
	paceCurve: Object.entries(curve).map(([seconds, value]) => ({ seconds: Number(seconds), value }))
});

it('recovers critical speed from maximal 5-, 10- and 20-minute efforts in different runs', () => {
	const cs = 4; // 4:10 per km
	const runs = [
		run('intervals', 20, { 300: modelPace(300, cs, 200), 600: 280 }),
		run('tempo', 10, { 600: modelPace(600, cs, 200) }),
		run('race', 3, { 1200: modelPace(1200, cs, 200), 300: 260 })
	];
	const result = estimateCriticalSpeed(runs, now);
	expect(result).toMatchObject({
		ok: true,
		value: { source: 'critical-speed', paceSeconds: 250, dPrimeMetres: 200 }
	});
	if (!result.ok) return;
	expect(result.value.basis.map((item) => item.recordingId)).toEqual([
		'intervals',
		'tempo',
		'race'
	]);
	// It applies from the oldest run it rests on, at UTC midnight.
	expect(result.value.effectiveFrom).toBe(Math.floor((now - 20 * day) / day) * day);
});

it('rounds the pace up to the slower whole second', () => {
	const result = estimateCriticalSpeed(
		[run('a', 1, { 300: modelPace(300, 3.9, 150), 1200: modelPace(1200, 3.9, 150) })],
		now
	);
	// 1000 / 3.9 = 256.4 s/km, reported as 257.
	expect(result.ok && result.value.paceSeconds).toBe(257);
});

it('refuses easy-only history whose bests barely differ', () => {
	const easy = run('easy', 2, { 300: 330, 600: 332, 1200: 335 });
	expect(estimateCriticalSpeed([easy], now)).toMatchObject({
		ok: false,
		error: expect.stringContaining('too close together to show a hard effort')
	});
});

it('needs two durations within 90 days and a plausible fit', () => {
	expect(estimateCriticalSpeed([], now)).toMatchObject({
		ok: false,
		error: expect.stringContaining('found none')
	});
	expect(estimateCriticalSpeed([run('one', 2, { 600: 250 })], now)).toMatchObject({
		ok: false,
		error: expect.stringContaining('found 10 min')
	});
	const old = run('old', 91, { 300: modelPace(300, 4, 200), 1200: modelPace(1200, 4, 200) });
	expect(estimateCriticalSpeed([old], now).ok).toBe(false);
	// A GPS jump makes the short effort impossibly fast.
	const glitch = run('glitch', 1, { 300: 90, 1200: modelPace(1200, 4, 200) });
	expect(estimateCriticalSpeed([glitch], now)).toMatchObject({
		ok: false,
		error: expect.stringContaining('implausible')
	});
});

it('reads a chosen 30-minute test and rejects runs without 30 minutes of pace', () => {
	expect(estimateFromTest(run('test', 4, { 1800: 254.2, 600: 240 }))).toMatchObject({
		ok: true,
		value: {
			source: 'thirty-minute-test',
			paceSeconds: 255,
			dPrimeMetres: null,
			effectiveFrom: Math.floor((now - 4 * day) / day) * day
		}
	});
	expect(estimateFromTest(run('short', 1, { 1200: 250 }))).toMatchObject({ ok: false });
	expect(estimateFromTest(run('walk', 1, { 1800: 900 }))).toMatchObject({
		ok: false,
		error: expect.stringContaining('outside the plausible range')
	});
});
