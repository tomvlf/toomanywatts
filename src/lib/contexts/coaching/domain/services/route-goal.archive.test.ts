// SPDX-License-Identifier: Apache-2.0
/**
 * Opt-in check of the estimated riding time on the athlete's own Strava bulk export. Skipped unless
 * TMW_STRAVA_ARCHIVE names the export ZIP and TMW_RIDER_KG the body weight; both stay outside the
 * repository. It prints totals only, no ride and no place.
 *
 *   TMW_STRAVA_ARCHIVE=<export.zip> TMW_RIDER_KG=<kg> npx vitest run --silent=false \
 *     src/lib/contexts/coaching/domain/services/route-goal.archive
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { openStravaZip } from '$lib/formats/strava';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { resampleProfile } from '$lib/shared-kernel/elevation-profile';
import { OWN_RIDES_LEAST, ownPace, routeMinutes } from './route-goal';

const archive = process.env.TMW_STRAVA_ARCHIVE;
const riderKg = Number(process.env.TMW_RIDER_KG);
const DAY = 86_400_000;
/** The best 20 minutes stay a fair guess of FTP for this long. */
const FTP_DAYS = 90;

/** The highest average power over 20 minutes, in watts; null without that much power. */
function best20(samples: readonly { at: number; power: number | null }[]): number | null {
	const watts: (number | null)[] = [];
	const start = samples[0]?.at ?? 0;
	for (const { at, power } of samples) watts[Math.round((at - start) / 1000)] = power;
	let [sum, known, best] = [0, 0, 0];
	for (let i = 0; i < watts.length; i++) {
		if (watts[i] != null) [sum, known] = [sum + watts[i]!, known + 1];
		const gone = watts[i - 1200];
		if (gone != null) [sum, known] = [sum - gone, known - 1];
		if (known >= 1140) best = Math.max(best, sum / known);
	}
	return best || null;
}
const middle = (values: readonly number[]) =>
	values.toSorted((a, b) => a - b)[(values.length - 1) >> 1]!;

it.skipIf(!archive || !riderKg)(
	'estimates rides of three hours and more, corrected with earlier ones, within 10%',
	{ timeout: 600_000 },
	() => {
		const opened = openStravaZip(new Uint8Array(readFileSync(archive!)));
		if (!opened.ok) throw new Error(opened.error);
		const efforts: { at: number; watts: number }[] = [];
		const long: {
			at: number;
			moving: number;
			share: number | null;
			road: ReturnType<typeof resampleProfile>;
		}[] = [];
		for (const entry of opened.value.entries()) {
			if (!entry.ok || entry.sport !== 'ride' || entry.file.kind !== 'fit') continue;
			const { samples } = entry.file.activity;
			const at = samples[0]?.at;
			if (at === undefined) continue;
			const watts = best20(samples);
			if (watts) efforts.push({ at, watts });
			if (/virtual|virtueel/i.test(entry.type ?? '') || entry.kind === 'indoor') continue;
			let [d, moving, power, powered] = [0, 0, 0, 0];
			const measured: { d: number; alt: number }[] = [];
			let last: { lat: number; lng: number; at: number } | null = null;
			for (const { lat, lng, alt, at: time, power: now } of samples) {
				if (lat === null || lng === null) continue;
				if (last) {
					const step = haversineMetres(last, { lat, lng });
					const seconds = (time - last.at) / 1000;
					// Standing still is not riding; a device that records every few seconds still is.
					if (seconds > 0 && seconds <= 30 && step / seconds > 0.8) {
						moving += seconds;
						d += step;
						if (now !== null) [power, powered] = [power + now * seconds, powered + seconds];
					}
				}
				last = { lat, lng, at: time };
				if (alt !== null) measured.push({ d, alt });
			}
			if (moving < 3 * 3600) continue;
			long.push({
				at,
				moving: moving / 60,
				share: powered > moving * 0.8 ? power / powered : null,
				road: resampleProfile(measured, d)
			});
		}
		const errors: number[] = [];
		/** What the app would say: corrected with the rides before it, newest first. */
		const corrected: number[] = [];
		const ratios: number[] = [];
		const shares: number[] = [];
		const speeds: number[] = [];
		for (const { at, moving, share, road } of long.toSorted((a, b) => a.at - b.at)) {
			const recent = efforts.filter((e) => e.at <= at + DAY && e.at > at - FTP_DAYS * DAY);
			if (!road.ok || !recent.length) continue;
			const ftpWatts = 0.95 * Math.max(...recent.map(({ watts }) => watts));
			const minutes = routeMinutes(road.value, { ftpWatts, riderKg, bikeKg: 9 });
			if (!minutes.ok) continue;
			errors.push(minutes.value / moving - 1);
			if (ratios.length >= OWN_RIDES_LEAST)
				corrected.push((minutes.value * ownPace(ratios)) / moving - 1);
			ratios.unshift(moving / minutes.value);
			if (share !== null) shares.push(share / ftpWatts);
			speeds.push(road.value.at(-1)!.d / 1000 / (moving / 60));
		}
		const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
		console.log(
			[
				`${long.length} rides of 3 hours or more, ${errors.length} with an FTP`,
				...(errors.length
					? [
							`middle error ${percent(middle(errors.map(Math.abs)))}`,
							`middle difference ${percent(middle(errors))} (minus is too fast)`,
							`range ${percent(Math.min(...errors))} to ${percent(Math.max(...errors))}`,
							`within 10%: ${errors.filter((e) => Math.abs(e) <= 0.1).length}`,
							`corrected with your own rides: middle error ${percent(middle(corrected.map(Math.abs)))}, within 10%: ${corrected.filter((e) => Math.abs(e) <= 0.1).length} of ${corrected.length}`,
							`middle speed ${middle(speeds).toFixed(1)} km/h`
						]
					: []),
				...(shares.length
					? [`middle effort ridden ${percent(middle(shares))} of FTP (${shares.length} rides)`]
					: [])
			].join('\n')
		);
		expect(errors.length).toBeGreaterThanOrEqual(5);
		expect(middle(corrected.map(Math.abs))).toBeLessThanOrEqual(0.1);
	}
);
