// SPDX-License-Identifier: Apache-2.0
import { normalizedPower } from '$lib/shared-kernel/load-math';
import type { Observation } from '../model';
import type { PowerBand, PowerBands } from '../activity-detail';

/**
 * What the sensors measured over the whole activity, computed from the samples when the page
 * opens, so it needs no stored field and no re-analysis. Every value is null when its sensor
 * recorded nothing; nothing is filled in.
 */
export type MeasuredSummary = Readonly<{
	avgPower: number | null;
	maxPower: number | null;
	/** Normalized power (30 s rolling, fourth-power mean); null below its coverage rule. */
	normalizedPower: number | null;
	/** NP / FTP, with the FTP the analysis used. */
	intensity: number | null;
	/** NP / average power. */
	variability: number | null;
	/** Sum of one-second power readings, kJ. */
	workKj: number | null;
	avgHr: number | null;
	maxHr: number | null;
	avgCadence: number | null;
	/** km/h */
	maxSpeed: number | null;
	/** Seven Coggan zones of the same FTP; null without power or FTP. */
	zones: PowerBands | null;
}>;

/** Coggan's classic levels, percent of FTP; the upper bound belongs to the zone. */
export const SEVEN_ZONES: readonly Omit<PowerBand, 'minutes'>[] = [
	{ id: 'z1', zone: 'Z1', name: 'Active recovery', fromPercent: null, toPercent: 55 },
	{ id: 'z2', zone: 'Z2', name: 'Endurance', fromPercent: 55, toPercent: 75 },
	{ id: 'z3', zone: 'Z3', name: 'Tempo', fromPercent: 75, toPercent: 90 },
	{ id: 'z4', zone: 'Z4', name: 'Threshold', fromPercent: 90, toPercent: 105 },
	{ id: 'z5', zone: 'Z5', name: 'VO2max', fromPercent: 105, toPercent: 120 },
	{ id: 'z6', zone: 'Z6', name: 'Anaerobic capacity', fromPercent: 120, toPercent: 150 },
	{ id: 'z7', zone: 'Z7', name: 'Neuromuscular', fromPercent: 150, toPercent: null }
];

type Tally = { sum: number; count: number; max: number };
const tally = (): Tally => ({ sum: 0, count: 0, max: -Infinity });
function add(t: Tally, value: number | null) {
	if (value === null || !Number.isFinite(value)) return;
	t.sum += value;
	t.count++;
	if (value > t.max) t.max = value;
}
const mean = (t: Tally) => (t.count ? t.sum / t.count : null);
const max = (t: Tally) => (t.count ? t.max : null);

/**
 * Summarize one activity. Seconds count once each, as the stored zone minutes do: a reading
 * less than a second after the one before is skipped.
 */
export function measuredSummary(
	samples: readonly Observation[],
	ftp: number | null
): MeasuredSummary {
	const power = tally();
	const hr = tally();
	const cadence = tally();
	const speed = tally();
	const zoneSeconds = SEVEN_ZONES.map(() => 0);
	const valid = ftp !== null && ftp > 0;
	let lastAt = -Infinity;
	for (const sample of samples) {
		if (sample.at - lastAt < 1000) continue;
		lastAt = sample.at;
		add(power, sample.power);
		add(hr, sample.hr);
		add(cadence, sample.cadence);
		add(speed, sample.speedMps === null ? null : sample.speedMps * 3.6);
		if (valid && sample.power !== null) {
			const percent = (sample.power * 100) / ftp;
			const zone = SEVEN_ZONES.findIndex((z) => z.toPercent === null || percent <= z.toPercent);
			zoneSeconds[zone]++;
		}
	}
	const avgPower = mean(power);
	const np = normalizedPower(samples.map(({ at, power }) => ({ at, value: power })));
	return {
		avgPower,
		maxPower: max(power),
		normalizedPower: np,
		intensity: np !== null && valid ? np / ftp : null,
		variability: np !== null && avgPower ? np / avgPower : null,
		workKj: power.count ? power.sum / 1000 : null,
		avgHr: mean(hr),
		maxHr: max(hr),
		avgCadence: mean(cadence),
		maxSpeed: max(speed),
		zones:
			valid && power.count
				? {
						totalMinutes: power.count / 60,
						bands: SEVEN_ZONES.map((zone, i) => ({ ...zone, minutes: zoneSeconds[i] / 60 }))
					}
				: null
	};
}
