import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Fix, TrackPoint } from './model';

export type TrackRequest = { sport: SportId; registry?: SportRegistry; fixes: readonly Fix[] };

/** Reuse this accumulator across batches. Gaps break the grade baseline and stop timer. */
export function tracker() {
	let previous: Fix | undefined;
	let belowSince: number | undefined;
	let paused = false;
	const elevations: { height: number; distance: number }[] = [];
	let distance = 0;
	return ({ sport, registry, fixes }: TrackRequest): Result<TrackPoint[]> => {
		const found = getSport(sport, registry);
		if (!found.ok) return found;
		if (!found.value.outdoorSensors.includes('gps')) return err('This sport does not support GPS.');
		const points: TrackPoint[] = [];
		for (const fix of fixes) {
			if (
				![fix.at, fix.lat, fix.lng].every(Number.isFinite) ||
				Math.abs(fix.lat) > 90 ||
				Math.abs(fix.lng) > 180 ||
				(previous && fix.at <= previous.at)
			)
				return err('Invalid or out-of-order GPS fix.');
			if (previous && fix.at - previous.at > 3000) {
				previous = undefined;
				belowSince = undefined;
				elevations.length = 0;
			}
			const metres = previous ? separation(previous, fix) : null;
			const speed =
				fix.speedMps ??
				(previous && metres !== null ? (1000 * metres) / (fix.at - previous.at) : null);
			if (speed === null) belowSince = undefined;
			else if (speed < found.value.autoPauseSpeed) {
				belowSince ??= fix.at;
				paused = fix.at - belowSince >= 5000;
			} else {
				paused = false;
				belowSince = undefined;
			}
			let grade: number | null = null;
			if (paused || fix.elevation === null) elevations.length = 0;
			else {
				distance += metres ?? 0;
				elevations.push({ height: fix.elevation, distance });
				while (elevations.length > 60 || distance - elevations[0].distance > 30)
					elevations.shift();
				const span = distance - elevations[0].distance;
				if (span >= 10) grade = (fix.elevation - elevations[0].height) / span;
			}
			points.push({ ...fix, speedMps: speed, paused, grade });
			previous = fix;
		}
		return ok(points);
	};
}

function separation(a: Fix, b: Fix) {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
	return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
