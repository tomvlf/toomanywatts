// SPDX-License-Identifier: Apache-2.0
import { normalizedPower } from '$lib/shared-kernel/load-math';
import type { Observation } from '../model';
import type { PowerBand, PowerBands } from '../activity-detail';
import { POWER_LIMITS, powerLevel } from '../zones';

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

/** The athlete's power levels under the names an activity uses. */
export const SEVEN_ZONES: readonly Omit<PowerBand, 'minutes'>[] = (
	[
		['z1', 'Active recovery'],
		['z2', 'Endurance'],
		['z3', 'Tempo'],
		['z4', 'Threshold'],
		['z5', 'VO2max'],
		['z6', 'Anaerobic capacity'],
		['z7', 'Neuromuscular']
	] as const
).map(([id, name], i) => ({
	id,
	zone: `Z${i + 1}`,
	name,
	fromPercent: POWER_LIMITS[i - 1] ?? null,
	toPercent: POWER_LIMITS[i] ?? null
}));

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
		if (valid && sample.power !== null) zoneSeconds[powerLevel(sample.power, ftp) - 1]++;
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
