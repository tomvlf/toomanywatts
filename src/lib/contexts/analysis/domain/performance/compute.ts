import { getSport } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Observation, Performance, PerformanceInput } from '../model';
import { load } from './load';

function windows(samples: readonly Observation[], values: (number | null)[], size: number) {
	const averages: number[] = [];
	let sum = 0,
		span = 0;
	for (let i = 0; i < values.length; i++) {
		const value = values[i];
		if (value === null || (i && samples[i].at - samples[i - 1].at !== 1000)) {
			span = 0;
			sum = 0;
		}
		if (value === null) continue;
		sum += value;
		if (++span > size) sum -= Number(values[i - size]);
		if (span >= size) averages.push(sum / size);
	}
	return averages;
}

function fastest(samples: readonly Observation[], metres: number) {
	let distance = 0,
		start = 0,
		best = Infinity;
	for (let i = 0; i < samples.length; i++) {
		const { speedMps, at } = samples[i];
		if (speedMps === null || (i && at - samples[i - 1].at !== 1000)) {
			start = i;
			distance = 0;
		}
		if (speedMps === null) {
			start++;
			continue;
		}
		distance += speedMps;
		while (distance >= metres) {
			best = Math.min(best, i - start + 1);
			distance -= Number(samples[start++].speedMps);
		}
	}
	return Number.isFinite(best) ? [{ metres, seconds: best }] : [];
}

function drift(samples: readonly Observation[], values: (number | null)[]) {
	const ratios: number[] = [];
	const half = Math.floor(samples.length / 2);
	if (!half) return null;
	for (const start of [0, samples.length - half]) {
		let total = 0,
			heart = 0;
		for (let i = start; i < start + half; i++) {
			const value = values[i],
				hr = samples[i].hr;
			if (value === null || !hr) return null;
			total += value;
			heart += hr;
		}
		ratios.push(total / heart);
	}
	return ratios[0] ? 100 * (1 - ratios[1] / ratios[0]) : null;
}

export function computePerformance(input: PerformanceInput): Result<Performance> {
	const found = getSport(input.sport, input.registry);
	if (!found.ok) return found;
	const sport = found.value;
	const { samples, thresholds } = input;
	if (Object.values(thresholds).some((v) => !Number.isFinite(v) || v <= 0))
		return err('Thresholds must be positive numbers.');
	if (
		samples.some(
			(s, i) =>
				!Number.isFinite(s.at) ||
				(i && s.at <= samples[i - 1].at) ||
				[s.power, s.speedMps, s.hr, s.cadence].some(
					(v) => v !== null && (!Number.isFinite(v) || v < 0)
				) ||
				(s.grade !== null && !Number.isFinite(s.grade))
		)
	)
		return err('Invalid sample or time order.');
	const has = (metric: (typeof sport.metrics)[number]) => sport.metrics.includes(metric);
	const performance: Performance = has('load')
		? load(sport, input)
		: { tss: null, loadMethod: 'none' };
	const pace = sport.unit === 'pace';
	const values = samples.map((s) => (pace ? s.speedMps : s.power));
	const curve = [1, 5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600].flatMap((seconds) => {
		if (seconds > samples.length) return [];
		const best = windows(samples, values, seconds).reduce((a, b) => Math.max(a, b), -Infinity);
		return best < 0 || (pace && !best) ? [] : [{ seconds, value: pace ? 1000 / best : best }];
	});
	if (has('powerCurve')) performance.powerCurve = curve;
	if (has('paceCurve')) performance.paceCurve = curve;
	if (has('bestEfforts')) {
		performance.bestEfforts = curve;
		if (sport.outdoorSensors.includes('gps'))
			performance.distanceEfforts = [100, 400, 1000, 5000, 10000].flatMap((m) =>
				fastest(samples, m)
			);
	}
	if (has('decoupling')) performance.decoupling = drift(samples, values);
	if (has('eddington')) {
		const minutes: number[] = [];
		for (let i = 0; i + 60 <= samples.length; i += 60) {
			const [avg] = windows(samples.slice(i, i + 60), values.slice(i, i + 60), 60);
			if (avg !== undefined) minutes.push(avg * (pace ? 3.6 : 1));
		}
		performance.eddington = minutes.length
			? minutes.sort((a, b) => b - a).filter((v, i) => v >= i + 1).length
			: null;
	}
	return ok(performance);
}
