// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	getSport,
	sportId,
	type IndoorControl,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import type { Observation } from '../../../analysis/application/dto';
import type { GeoFix, TrackPoint } from '../../../outdoor/application/dto';
import type { RideSession, Telemetry } from '../dto';

type Command = (mode: IndoorControl, value: number) => Promise<Result<void>>;
type Reading = { at: number; value: number };

/**
 * Create an isolated recorder for the cockpit. Device, GPS and timer callbacks arrive
 * independently; only a timer tick can append a second of data. The caller owns the
 * subscriptions and passes these buffers to the save flow after stopping them.
 */
export function StartSession(session: RideSession, clock: ClockPort, registry?: SportRegistry) {
	const resolved = getSport(sportId(session.sport), registry);
	if (!resolved.ok) return resolved;
	const sport = resolved.value;
	const outdoor = session.mode === 'outdoor';
	if (outdoor && !sport.outdoorSensors.includes('gps'))
		return err('GPS unavailable for this sport.');
	const started = clock.now();
	const samples: Observation[] = [];
	const points: TrackPoint[] = [];
	// A heart-rate notification must not erase cadence or refresh its timestamp.
	const latest = new Map<keyof Telemetry, Reading>();
	let last = started;
	/** Accept roughly one sensor period plus jitter, never a reading newer than the requested fix. */
	const read = (key: keyof Telemetry, at: number) => {
		const item = latest.get(key);
		return item && at >= item.at && at - item.at <= 1500 ? item.value : null;
	};
	/** Merge partial sensor packets by channel, rejecting stale and sport-incompatible values. */
	function receive(sample: Telemetry) {
		for (const key of ['power', 'speed', 'cadence', 'hr'] as const) {
			const value = sample[key];
			if (
				value !== null &&
				Number.isFinite(value) &&
				value >= 0 &&
				(key === 'speed' || sport.outdoorSensors.includes(key)) &&
				sample.at >= (latest.get(key)?.at ?? started)
			)
				latest.set(key, { at: sample.at, value });
		}
	}
	/** Prefer a fresh footpod or wheel speed for auto-pause, converting device km/h to GPS m/s. */
	function withSensorSpeed(fix: GeoFix): GeoFix {
		const speed = read('speed', fix.at);
		return speed === null ? fix : { ...fix, speedMps: speed / 3.6 };
	}
	/** Capture at most one observation. Pauses and delayed timers leave gaps for Analysis to see. */
	function tick() {
		const now = clock.now();
		// Quantize relative to start so timer jitter does not break consecutive 1 Hz windows.
		const at = started + Math.floor((now - started) / 1000) * 1000;
		if (at <= last) return;
		last = at;
		const point = points.at(-1);
		// Once GPS goes stale it can no longer supply grade, speed or a pause decision.
		const gps = point && now - point.at <= 2000 ? point : undefined;
		if (gps?.paused) return;
		const speed = read('speed', now);
		const sample: Observation = {
			at,
			power: read('power', now),
			cadence: read('cadence', now),
			hr: read('hr', now),
			speedMps: speed === null ? (gps?.speedMps ?? null) : speed / 3.6,
			grade: gps?.grade ?? null
		};
		samples.push(sample);
		return sample;
	}
	/** Gate commands here even when called outside the picker; the gateway checks device limits. */
	async function control(mode: IndoorControl, value: number, send: Command) {
		if (outdoor || !sport.indoorControl.includes(mode)) return err(`Unsupported control: ${mode}`);
		return send(mode, value);
	}
	return ok({
		session: { ...session, sport: sport.id },
		started,
		samples,
		points,
		receive,
		tick,
		withSensorSpeed,
		control
	});
}
