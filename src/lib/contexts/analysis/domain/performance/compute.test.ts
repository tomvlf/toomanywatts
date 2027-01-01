// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Observation } from '../model';
import { bestMeanPower } from '$lib/shared-kernel/load-math';
import { computePerformance } from './compute';

const samples = Array.from({ length: 3600 }, (_, i): Observation => ({
	at: i * 1000,
	power: null,
	speedMps: 4,
	grade: 0,
	hr: 150,
	cadence: 165
}));
const run = { sport: 'run', samples, thresholds: { paceSeconds: 250, hr: 150 } };

it('counts only measured, non-overlapping seconds above 105% of entered cycling FTP', () => {
	const ride = {
		sport: 'ride',
		thresholds: { ftp: 200 },
		samples: [
			{ ...samples[0], power: 210 },
			{ ...samples[1], power: 211 },
			{ ...samples[2], at: 1500, power: 300 },
			samples[2],
			{ ...samples[40], power: 230 }
		]
	};
	expect(computePerformance(ride)).toMatchObject({
		ok: true,
		value: { measuredHighZone: { seconds: 2, firstAt: 1000, lastAt: 40_000 } }
	});
	expect(computePerformance({ ...ride, thresholds: {} })).not.toHaveProperty(
		'value.measuredHighZone'
	);
	expect(computePerformance({ ...ride, sport: 'run' })).not.toHaveProperty(
		'value.measuredHighZone'
	);
});

it('counts run seconds faster than 105% of hill-adjusted threshold speed, never unmeasured grade', () => {
	// Threshold 250 s/km is 4 m/s; 105% is 4.2 m/s.
	const runSamples: Observation[] = [
		{ ...samples[0], speedMps: 4.3 },
		{ ...samples[1], speedMps: 4.1 },
		// 4.0 m/s up a 5% grade is well above 4.2 m/s on the level.
		{ ...samples[2], speedMps: 4.0, grade: 0.05 },
		// Without grade the second is unmeasured, not assumed level.
		{ ...samples[3], speedMps: 5, grade: null },
		{ ...samples[4], speedMps: 4.5 }
	];
	expect(
		computePerformance({ sport: 'run', samples: runSamples, thresholds: { paceSeconds: 250 } })
	).toMatchObject({
		ok: true,
		value: { measuredHighZone: { seconds: 3, firstAt: 0, lastAt: 4000 } }
	});
	expect(
		computePerformance({ sport: 'run', samples: runSamples, thresholds: { hr: 170 } })
	).not.toHaveProperty('value.measuredHighZone');
});

it('buckets measured cycling power seconds by FTP band without counting gaps or duplicates', () => {
	const watts = [150, 140, 170, 181, 211, 300, null];
	const ride = {
		sport: 'ride',
		thresholds: { ftp: 200 },
		samples: watts.map((power, i) => ({ ...samples[i], power }))
	};
	ride.samples.splice(1, 0, { ...samples[0], at: 500, power: 400 });
	expect(computePerformance(ride)).toMatchObject({
		ok: true,
		value: { zoneMinutes: { total: 6 / 60, z1z2: 2 / 60, z4plus: 3 / 60, z5plus: 2 / 60 } }
	});
	expect(computePerformance({ ...ride, thresholds: {} })).not.toHaveProperty('value.zoneMinutes');
	expect(
		computePerformance({ ...ride, samples: ride.samples.map((s) => ({ ...s, power: null })) })
	).not.toHaveProperty('value.zoneMinutes');
});

it('scores an hour at threshold, chooses grade before HR and compares pace in the right direction', () => {
	const result = computePerformance(run);
	expect(result).toMatchObject({
		value: { tss: 100, loadMethod: 'rTSS', eddington: 14, decoupling: 0 }
	});
	if (!result.ok) throw Error(result.error);
	expect(result.value).not.toHaveProperty('powerCurve');
	expect(result.value.paceCurve?.at(-1)).toEqual({ seconds: 3600, value: 250 });
	expect(result.value.distanceEfforts).toContainEqual({ metres: 1000, seconds: 250 });
	const uphill = computePerformance({
		...run,
		samples: samples.map((s) => ({ ...s, grade: 0.05 }))
	});
	expect(uphill.ok && uphill.value.tss).toBeGreaterThan(100);
});

it('does not fabricate grade, HR or values across gaps', () => {
	const noGrade = samples.map((s) => ({ ...s, grade: null }));
	expect(computePerformance({ ...run, samples: noGrade })).toMatchObject({
		value: { loadMethod: 'hrTSS', tss: 100 }
	});
	const result = computePerformance({
		...run,
		samples: [samples[0], { ...samples[100], hr: null }]
	});
	expect(result).toMatchObject({ value: { distanceEfforts: [], decoupling: null } });
	expect(computePerformance({ ...run, thresholds: {} })).toMatchObject({
		value: { loadMethod: 'none', tss: null }
	});
	expect(computePerformance({ ...run, sport: 'unknown' }).ok).toBe(false);
	expect(computePerformance({ ...run, thresholds: { hr: 0 } }).ok).toBe(false);
});

it('uses measured power only and never uses bike speed for running load', () => {
	const ride = { ...run, sport: 'ride', thresholds: { ftp: 200, paceSeconds: 250 } };
	expect(computePerformance(ride)).toMatchObject({ value: { powerCurve: [], tss: null } });
	expect(
		computePerformance({ ...ride, samples: samples.map((s) => ({ ...s, power: 200 })) })
	).toMatchObject({ value: { tss: 100, loadMethod: 'powerTSS' } });
});

it('stores an eight-minute cycling effort only when all 480 seconds are continuous', () => {
	const measured = samples.slice(0, 480).map((sample, i) => ({
		...sample,
		power: i < 240 ? 180 : 260
	}));
	const ride = { sport: 'ride', thresholds: {}, samples: measured };
	const complete = computePerformance(ride);
	if (!complete.ok) throw Error(complete.error);
	expect(complete.value.powerCurve).toContainEqual({ seconds: 480, value: 220 });

	const gapped = computePerformance({
		...ride,
		samples: [...measured.filter((_, i) => i !== 200), { ...samples[480], power: 260 }]
	});
	if (!gapped.ok) throw Error(gapped.error);
	expect(gapped.value.powerCurve?.map(({ seconds }) => seconds)).not.toContain(480);
});

it('stores the same 20-minute best that an import computes with the shared helper', () => {
	// Two efforts split by a dropout and a pause, so only whole 1 Hz spans may count.
	const samples: Observation[] = [];
	let at = 0;
	const add = (seconds: number, power: (i: number) => number | null, step = 1000) => {
		for (let i = 0; i < seconds; i++) {
			samples.push({ at, power: power(i), speedMps: null, grade: null, hr: null, cadence: null });
			at += step;
		}
	};
	add(1300, (i) => 200 + (i % 17));
	add(1, () => null);
	add(1250, (i) => 230 + (i % 11));
	at += 4000;
	add(1210, () => 260);
	const result = computePerformance({ sport: 'ride', samples, thresholds: {} });
	if (!result.ok) throw new Error(result.error);
	const stored = result.value.powerCurve?.find(({ seconds }) => seconds === 1200)?.value;
	expect(stored).toBe(260);
	expect(
		bestMeanPower(
			samples.map(({ at, power }) => ({ at, value: power })),
			1200
		)
	).toBe(stored);
});

it('stores the best heart rate and steady power/heart rate stretches for threshold HR estimates', () => {
	const ride = {
		sport: 'ride',
		thresholds: {},
		samples: samples.slice(0, 1200).map((s) => ({ ...s, power: 200, hr: 150 }))
	};
	const result = computePerformance(ride);
	if (!result.ok) throw Error(result.error);
	expect(result.value.hrCurve).toEqual([
		{ seconds: 600, value: 150 },
		{ seconds: 1200, value: 150 }
	]);
	expect(result.value.hrPower).toHaveLength(4);
	// Runs keep the heart rate curve but have no power to pair it with.
	const runResult = computePerformance(run);
	expect(runResult.ok && runResult.value.hrCurve?.length).toBe(4);
	expect(runResult).not.toHaveProperty('value.hrPower');
	// Level running at 4 m/s, steady throughout: twelve 5-minute stretches.
	expect(runResult.ok && runResult.value.hrSpeed).toHaveLength(12);
	expect(runResult.ok && runResult.value.hrSpeed?.[0]).toEqual({ mps: 4, hr: 150 });
	expect(result.value).not.toHaveProperty('hrSpeed');
	// Implausible readings never make a curve.
	const broken = computePerformance({
		...ride,
		samples: ride.samples.map((s) => ({ ...s, hr: 250 }))
	});
	expect(broken).not.toHaveProperty('value.hrCurve');
});

it('scores an hour the same however often the file stored a reading', () => {
	const hour = (step: number, sample: Partial<Observation>): Observation[] =>
		Array.from({ length: 3600 / step + 1 }, (_, i) => ({
			at: i * step * 1000,
			power: null,
			speedMps: null,
			grade: null,
			hr: null,
			cadence: null,
			...sample
		}));
	for (const step of [1, 2, 4, 5]) {
		const hr = computePerformance({
			sport: 'ride',
			samples: hour(step, { hr: 150 }),
			thresholds: { hr: 165 }
		});
		if (!hr.ok) throw Error(hr.error);
		expect(hr.value.loadMethod).toBe('hrTSS');
		expect(hr.value.tss).toBeCloseTo(82.6, 0);
		const power = computePerformance({
			sport: 'ride',
			samples: hour(step, { power: 200, hr: 150 }),
			thresholds: { ftp: 250, hr: 165 }
		});
		if (!power.ok) throw Error(power.error);
		expect(power.value.loadMethod).toBe('powerTSS');
		expect(power.value.tss).toBeCloseTo(64, 0);
		expect(power.value.zoneMinutes?.total).toBeCloseTo(60, 1);
		expect(power.value.powerCurve?.at(-1)).toEqual({ seconds: 3600, value: 200 });
	}
});

it('keeps decoupling when a few heart rate seconds are missing, but not when many are', () => {
	const drifting = samples.map((s, i) => ({ ...s, power: 200, hr: i < 1800 ? 140 : 147 }));
	const decoupling = (missing: (i: number) => boolean) => {
		const result = computePerformance({
			sport: 'ride',
			samples: drifting.map((s, i) => (missing(i) ? { ...s, hr: null } : s)),
			thresholds: {}
		});
		if (!result.ok) throw Error(result.error);
		return result.value.decoupling;
	};
	expect(decoupling(() => false)).toBeCloseTo(100 * (1 - 140 / 147));
	expect(decoupling((i) => i % 50 === 0)).toBeCloseTo(100 * (1 - 140 / 147));
	expect(decoupling((i) => i > 1800 && i % 2 === 0)).toBeNull();
});

it('reads decoupling from normalized power, and from hill-adjusted speed for a run', () => {
	const decoupling = (sport: string, read: (i: number) => Partial<Observation>) => {
		const result = computePerformance({
			sport,
			samples: samples.map((s, i) => ({ ...s, hr: 140, ...read(i) })),
			thresholds: {}
		});
		if (!result.ok) throw Error(result.error);
		return result.value.decoupling;
	};
	// The same average power, but the second half in blocks of a minute: it costs more.
	const blocks = (i: number) => (i < 1800 ? 200 : Math.floor(i / 60) % 2 ? 300 : 100);
	expect(decoupling('ride', (i) => ({ power: blocks(i) }))).toBeLessThan(-10);
	// The same speed uphill is more work for the same heart rate.
	const hill = (i: number) => (i < 1800 ? 0 : 0.05);
	expect(decoupling('run', (i) => ({ grade: hill(i) }))).toBeLessThan(-20);
	// Without grade the plain speed is compared.
	expect(decoupling('run', () => ({ grade: null }))).toBeCloseTo(0);
});

it('scores pool lengths with cubic sTSS, leaves rest out and reads efforts from lengths', () => {
	const length = (metres: number, seconds: number, rest = false) => ({
		startedAt: null,
		endedAt: null,
		seconds,
		metres: rest ? 0 : metres,
		strokes: null,
		rest
	});
	const result = computePerformance({
		sport: 'swim',
		samples: [],
		thresholds: { paceSeconds: 1000 },
		swim: {
			poolLength: 100,
			lengths: [length(100, 50), length(100, 50), length(0, 30, true), length(100, 100)],
			distanceM: 300,
			durationSeconds: 230
		}
	});
	expect(result).toMatchObject({
		ok: true,
		value: {
			loadMethod: 'sTSS',
			distanceEfforts: [
				{ metres: 100, seconds: 50 },
				{ metres: 200, seconds: 100 }
			],
			// 300 m in the 200 seconds that were swum, without the rest.
			summary: { distanceM: 300, movingSeconds: 200, avgSpeedKmh: 5.4, elevationGainM: null }
		}
	});
	expect(result.ok && result.value.tss).toBeCloseTo(25);
	expect(result.ok && result.value.measuredHighZone).toBeUndefined();
});

it('scores a row by watts against its own FTP, with its own distances and no zones of a bike', () => {
	const rowed = Array.from({ length: 3600 }, (_, second) => ({
		at: second * 1000,
		power: 200,
		hr: 150,
		cadence: 24,
		speedMps: 4,
		grade: 0.02
	}));
	const result = computePerformance({ sport: 'row', samples: rowed, thresholds: { ftp: 200 } });
	if (!result.ok) throw new Error(result.error);
	expect(result.value.loadMethod).toBe('powerTSS');
	expect(result.value.tss).toBeCloseTo(100, 0);
	expect(result.value.summary).toMatchObject({ elevationGainM: null, avgPower: 200 });
	expect(result.value.zoneMinutes ?? null).toBeNull();
	expect(result.value.distanceEfforts?.map(({ metres }) => metres)).toEqual([
		500, 1000, 2000, 5000, 6000
	]);
	expect(result.value.distanceEfforts?.[2]?.seconds).toBeCloseTo(500, 0);
	const without = computePerformance({ sport: 'row', samples: rowed, thresholds: {} });
	expect(without).toMatchObject({ ok: true, value: { tss: null } });
});

it('falls back from missing CSS to heart rate and otherwise leaves swim load unknown', () => {
	const hr = computePerformance({
		sport: 'swim',
		samples: samples.map((sample) => ({ ...sample, speedMps: null, hr: 150 })),
		thresholds: { hr: 150 }
	});
	expect(hr).toMatchObject({ ok: true, value: { loadMethod: 'hrTSS', tss: 100 } });
	const unknown = computePerformance({ sport: 'swim', samples: [], thresholds: {} });
	expect(unknown).toMatchObject({ ok: true, value: { loadMethod: 'none', tss: null } });
});

it('counts a slow open-water swimmer as moving', () => {
	const slow = samples.map((sample) => ({ ...sample, speedMps: 0.4, hr: null, power: null }));
	const swum = computePerformance({ sport: 'swim', samples: slow, thresholds: {} });
	expect(swum).toMatchObject({
		ok: true,
		value: { summary: { movingSeconds: slow.length, avgSpeedKmh: 1.44 } }
	});
	const walked = computePerformance({ sport: 'run', samples: slow, thresholds: {} });
	expect(walked).toMatchObject({ ok: true, value: { summary: { movingSeconds: 0 } } });
});

it('gives no load to a swim of only rest or with an unmeasured length', () => {
	const length = { startedAt: null, endedAt: null, seconds: 30, metres: 0, strokes: null };
	for (const lengths of [[{ ...length, rest: true }], [{ ...length, metres: null, rest: false }]])
		expect(
			computePerformance({
				sport: 'swim',
				samples: [],
				thresholds: { paceSeconds: 1000 },
				swim: { poolLength: 25, lengths, distanceM: null, durationSeconds: 30 }
			})
		).toMatchObject({ ok: true, value: { tss: null, loadMethod: 'none' } });
});
