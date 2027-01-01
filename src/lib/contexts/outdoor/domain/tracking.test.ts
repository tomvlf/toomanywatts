// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { type GeoFix } from './ports';
import { fakeLocationGateway } from './memory';
import { tracker } from './tracking';
import { rollup } from './services/rollup';

const fix = (second: number, speedMps: number | null = 0.5): GeoFix => ({
	at: second * 1000,
	speedMps,
	lat: 0,
	lng: second / 10000,
	accuracy: 2,
	elevation: 5
});

it('pauses only after five sustained seconds below the descriptor threshold across batches', () => {
	const fixes = Array.from({ length: 6 }, (_, i) => fix(i));
	const ride = tracker();
	expect(ride({ sport: 'ride', fixes: fixes.slice(0, 5) })).toMatchObject({
		value: fixes.slice(0, 5).map(() => ({ paused: false }))
	});
	expect(ride({ sport: 'ride', fixes: [fix(5), fix(6, 1)] })).toMatchObject({
		value: [{ paused: true }, { paused: false }]
	});
	const run = tracker()({ sport: 'run', fixes });
	expect(run.ok && run.value.every((p) => !p.paused)).toBe(true);
});

it('does not bridge a GPS gap or invent grade, and rejects invalid input', () => {
	const record = tracker();
	expect(
		record({
			sport: 'run',
			fixes: [fix(0, null), fix(1, null), { ...fix(40, null), elevation: null }]
		})
	).toMatchObject({
		value: [{ speedMps: null }, { grade: 0 }, { grade: null, paused: false, speedMps: null }]
	});
	expect(record({ sport: 'run', fixes: [fix(39)] }).ok).toBe(false);
	expect(record({ sport: 'missing', fixes: [] }).ok).toBe(false);
});

it.each([1, 3.1, 5, 10, 30])('measures the same way with a fix every %s seconds', (every) => {
	const fixes = Array.from({ length: Math.floor(600 / every) + 1 }, (_, i) => fix(i * every, 7));
	// 7 m/s for 10 minutes along the equator.
	const track = tracker()({
		sport: 'ride',
		fixes: fixes.map((f, i) => ({ ...f, lng: (i * every * 7) / 111_195 }))
	});
	if (!track.ok) throw Error(track.error);
	const seconds = (fixes.length - 1) * every;
	expect(track.value.filter((point) => point.split)).toHaveLength(1);
	expect(rollup(track.value).distance / (seconds * 7)).toBeCloseTo(1, 2);
	expect(rollup(track.value).movingTime).toBeCloseTo(seconds * 1000, 0);
});

it('starts a new line after a pause, however short', () => {
	const record = tracker();
	record({ sport: 'ride', fixes: [fix(0), fix(1)] });
	expect(record({ sport: 'ride', fixes: [fix(6)], restart: true })).toMatchObject({
		value: [{ split: true }]
	});
});

it('maintains a moving grade baseline across long steady tracks', () => {
	const batch = tracker()({ sport: 'run', fixes: Array.from({ length: 80 }, (_, i) => fix(i)) });
	expect(batch.ok && batch.value.slice(1).every((p) => p.grade === 0)).toBe(true);
});

// Scenarios ported from YusufEminoglu/trackclean_sdk (MIT): a kinematic gate on implied
// speed drops displaced spikes; a persistent displacement is a teleport that re-anchors
// the track instead of bridging the jump with fake distance.
it('drops a displaced spike and keeps the surrounding track connected', () => {
	const line = Array.from({ length: 6 }, (_, i) => fix(i, 1.2));
	const spiked = tracker()({
		sport: 'run',
		fixes: line.map((f, i) => (i === 3 ? { ...f, lat: 0.006 } : f))
	});
	expect(spiked.ok && spiked.value.length).toBe(5);
	// The neighbours still connect through the pre-spike position: no detour distance.
	expect(spiked.ok && rollup(spiked.value).distance).toBeGreaterThan(0);
	expect(spiked.ok && rollup(spiked.value).distance).toBeLessThan(700);
});

it('treats a permanent displacement as a teleport re-acquisition, not a bridge', () => {
	const before = Array.from({ length: 3 }, (_, i) => fix(i, 1.2));
	const jump = { ...fix(3, null), lat: 0.05 };
	const after = Array.from({ length: 4 }, (_, i) => ({
		...fix(4 + i, null),
		lat: 0.05 + (4 + i - 4) / 10000
	}));
	const teleported = tracker()({ sport: 'run', fixes: [...before, jump, ...after] });
	expect(teleported.ok).toBe(true);
	if (!teleported.ok) return;
	// fix(3) is dropped as the first violation; the displaced fixes re-anchor the track.
	expect(teleported.value.map((p) => Number(p.lat.toFixed(6)))).toEqual([
		0, 0, 0, 0.05, 0.0501, 0.0502, 0.0503
	]);
	// The 5.5 km jump is marked as a segment split, so per-segment rollups never bridge it.
	expect(teleported.value[3].split).toBe(true);
	expect(rollup(teleported.value.slice(0, 3)).distance).toBeLessThan(100);
	expect(rollup(teleported.value.slice(3)).distance).toBeLessThan(100);
	expect(teleported.value[3].grade).toBeNull();
});

it('stops delivering location samples on cleanup', () => {
	const gateway = fakeLocationGateway();
	const received: unknown[] = [];
	expect(gateway.start((sample) => received.push(sample))).toMatchObject({ ok: true });
	gateway.send({ ok: true, value: fix(0) });
	gateway.stop();
	gateway.send({ ok: true, value: fix(1) });
	expect(received).toEqual([ok(fix(0))]);
});
