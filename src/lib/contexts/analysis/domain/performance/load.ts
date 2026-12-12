import type { LoadStrategy, SportDescriptor } from '$lib/shared-kernel/sports';
import type { Observation, Performance, PerformanceInput } from '../model';

export type LoadAdapter = (input: PerformanceInput) => number | null;
type Load = Pick<Performance, 'tss' | 'loadMethod' | 'loadReason'>;

function normalizedPower(samples: readonly Observation[]) {
	let sum = 0,
		fourth = 0,
		count = 0,
		span = 0;
	for (let i = 0; i < samples.length; i++) {
		const { at, power } = samples[i];
		if (power === null || (i && at - samples[i - 1].at !== 1000)) {
			span = 0;
			sum = 0;
		}
		if (power === null) continue;
		sum += power;
		if (++span > 30) sum -= Number(samples[i - 30].power);
		if (span >= 30) {
			fourth += (sum / 30) ** 4;
			count++;
		}
	}
	return count && count >= (samples.length - 29) * 0.8 ? (fourth / count) ** 0.25 : null;
}

// Minetti et al. (2002), doi:10.1152/japplphysiol.01177.2001: running cost relative to level.
function adjustedSpeed({ speedMps, grade: g }: Observation) {
	if (speedMps === null || g === null || Math.abs(g) > 0.45) return null;
	const cost = 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6;
	return (speedMps * cost) / 3.6;
}

function stress(
	samples: readonly Observation[],
	read: (sample: Observation) => number | null,
	threshold: number
) {
	let count = 0,
		squared = 0;
	for (const sample of samples) {
		const value = read(sample);
		if (value === null) continue;
		squared += (value / threshold) ** 2;
		count++;
	}
	return count && count >= samples.length * 0.8 ? squared / 36 : null;
}

const adapters: Partial<Record<LoadStrategy, LoadAdapter>> = {
	powerTSS: ({ samples, thresholds }) => {
		const np = normalizedPower(samples);
		return np === null || !thresholds.ftp
			? null
			: (samples.length / 36) * (np / thresholds.ftp) ** 2;
	},
	rTSS: ({ samples, thresholds }) =>
		thresholds.paceSeconds ? stress(samples, adjustedSpeed, 1000 / thresholds.paceSeconds) : null,
	hrTSS: ({ samples, thresholds }) =>
		thresholds.hr ? stress(samples, (s) => s.hr, thresholds.hr) : null
};
const order: readonly LoadStrategy[] = ['powerTSS', 'rTSS', 'hrTSS'];

export function load(sport: SportDescriptor, input: PerformanceInput): Load {
	const chain = order.includes(sport.load) ? order.slice(order.indexOf(sport.load)) : [sport.load];
	for (const method of chain) {
		if (method === 'rTSS' && sport.unit !== 'pace') continue;
		if (method === 'hrTSS' && !sport.outdoorSensors.includes('hr')) continue;
		const tss = adapters[method]?.(input);
		if (tss != null) return { tss, loadMethod: method };
	}
	return {
		tss: null,
		loadMethod: 'none',
		loadReason: 'No eligible load method with sufficient measurements and threshold.'
	};
}
