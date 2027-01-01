// SPDX-License-Identifier: Apache-2.0
/**
 * @file A pretend smart trainer. It makes up believable readings, so the app can be tried and tested
 * without a real trainer. Its readings are always marked as simulated.
 */

import { ok, err, type ID, type Result } from '$lib/shared-kernel/types';
import {
	defaultSport,
	getSport,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import {
	capabilities,
	capabilitiesFor,
	controlTarget,
	sensorSample,
	type ControlMode,
	type ControlTarget,
	type DeviceCapabilities,
	type DeviceInfo,
	type SensorSample
} from './model';
import type { DeviceClock, DeviceGateway } from './ports';
import { speedFromPower } from '$lib/shared-kernel/road-model';
import { rowingSpeed } from '$lib/shared-kernel/rowing';

// The road model moved to the shared kernel so riding can use the same physics (decision D10).
export {
	ROAD_DEFAULTS,
	resistivePower,
	speedFromPower,
	type RoadInput,
	type RoadModel
} from '$lib/shared-kernel/road-model';

/*
 * Simulated trainer, built from docs/clean-room/trainer-control.md sections 4 and 6.
 * Power comes from the ERG target or from the rider script; speed comes from a steady-state
 * road model; cadence and heart rate follow the owner's fixed rule. Nothing is measured, so
 * the whole session is marked simulated by the caller that chose this gateway.
 */

/** Scripted rider output at a moment of the ride; null fields mean "not measured". */
export type RideScript = (elapsedMs: number) => {
	/** Watts. */
	power: number | null;
	/** Turns of the pedals per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
};
/** Running output at elapsed session time: km/h, steps/min and bpm, never cycling power. */
export type RunScript = (elapsedMs: number) => {
	/** Kilometres per hour. */
	speed: number | null;
	/** Steps per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
};

/** Owner rule (spec 6.6): a simulated rider pedals at 90 rpm whenever the power is above zero. */
export const simulatedCadence = (watts: number) => (watts > 0 ? 90 : 0);
/** Owner rule (spec 6.6): 60 bpm plus 0.4 bpm per watt, never above 190 bpm. */
export const simulatedHeartRate = (watts: number) =>
	Math.round(Math.min(190, 60 + 0.4 * Math.max(0, watts)));

/** A cycling script for a positive duration that holds the final watts and bpm after the ramp. */
export const ramp = (
	options: {
		/** Watts at the start. */
		from?: number;
		/** Watts at the end. */
		to?: number;
		/** How long it takes to get from one to the other. */
		minutes?: number;
		/** Turns of the pedals per minute. */
		cadence?: number;
		/** Heartbeats per minute at the start and at the end; null for no heart rate. */
		hr?: readonly [number, number] | null;
	} = {}
): RideScript => {
	const { from = 100, to = 200, minutes = 10, cadence = 90, hr } = options;
	const duration = minutes * 60_000;
	return (elapsedMs) => {
		// A zero, negative or invalid duration means the ramp is already over.
		const share =
			Number.isFinite(duration) && duration > 0
				? Math.min(1, Math.max(0, elapsedMs / duration))
				: 1;
		const power = Math.round(from + (to - from) * share);
		return {
			power,
			cadence: power > 0 ? cadence : 0,
			// null means the rider wears no heart-rate strap; a pair is a start and end bpm.
			hr:
				hr === null
					? null
					: hr
						? Math.round(hr[0] + (hr[1] - hr[0]) * share)
						: simulatedHeartRate(power)
		};
	};
};

/**
 * The built-in simulated trainer, so a ride can be tried without hardware. It is never
 * reconnected automatically like a saved device.
 */
export const simulatedTrainer: DeviceInfo = {
	id: 'simulator',
	name: 'Simulated trainer',
	kind: 'trainer',
	protocols: ['simulator']
};

/** Cycling default when no script is given: 100 to 200 W over ten minutes. */
const defaultRide: RideScript = ramp();
/** A machine that only reports: the rower's own watts, and the speed they give on a rowing machine. */
const steadyRow: RideScript = (elapsedMs) => {
	const { power } = ramp({ from: 120, to: 180 })(elapsedMs);
	return { power, cadence: 24, hr: simulatedHeartRate(power ?? 0) };
};
/** Running default: a steady 12 km/h at 170 steps/min and 110 bpm. */
const steadyRun: RunScript = () => ({ speed: 12, cadence: 170, hr: 110 });

/**
 * Owner rule (spec 6.8): a resistance level from 0 to 100 % scales the rider's power by
 * 0.6 + 0.008 × level, so 50 % leaves it unchanged, 0 % gives 60 % and 100 % gives 140 %.
 */
export const resistedPower = (riderWatts: number, level: number) =>
	Math.round(riderWatts * (0.6 + 0.008 * level));

/**
 * A clock-driven trainer for tests and hardware-free rides. It accepts ERG, resistance, slope,
 * belt speed and incline commands (the newest cycling command wins) and emits one sample per interval
 * while connected. Cycling speed needs the rider and bike mass; without it speed is null.
 */
export function SimulatedTrainerGateway({
	clock,
	sport = defaultSport,
	registry,
	script,
	intervalMs = 1000,
	device = simulatedTrainer,
	massKg = null
}: {
	/** The time, and a way to send the next reading. */
	clock: DeviceClock;
	/** A bike, a treadmill or a rowing machine. */
	sport?: SportId;
	/** The known sports. */
	registry?: SportRegistry;
	/** What the pretend rider does; a calm ride or run when left out. */
	script?: RideScript | RunScript;
	/** Milliseconds between two readings. */
	intervalMs?: number;
	/** The name and ID it shows. */
	device?: DeviceInfo;
	/** Rider plus bike in kg for the speed model; null leaves cycling speed unmeasured. */
	massKg?: number | null;
}): DeviceGateway & {
	/** Trigger the same unsolicited loss callback that real transports deliver. */
	drop(reason?: string): void;
	/** Configure transient connection errors for deterministic retry tests. */
	failConnects(count: number, reason?: string): void;
	/** Set a persistent command error or clear it with null. */
	reject(reason: string | null): void;
	/** What it was last asked to do; null when nothing. */
	readonly target: ControlTarget | null;
	/** Whether it is connected. */
	readonly connected: boolean;
} {
	const descriptor = getSport(sport, registry);
	const running = descriptor.ok && descriptor.value.unit === 'pace';
	const rowing = descriptor.ok && descriptor.value.id === 'row';
	// The simulated machine can do every control; the sport narrows it.
	const features = capabilities(
		{ erg: true, resistance: true, slope: true, speed: true, incline: true },
		{ power: true, cadence: true, hr: true, speed: running || rowing || massKg !== null }
	);
	const sampleListeners = new Set<(sample: SensorSample) => void>();
	const dropListeners = new Set<(reason: string) => void>();
	let connected = false;
	let startedAt: number | null = null;
	let cancelTimer: (() => void) | null = null;
	let target: ControlTarget | null = null;
	let beltSpeed: number | null = null;
	let failures = 0;
	let failureReason: string | null = null;
	let rejection: string | null = null;

	/** The power the trainer imposes under ERG or resistance, or null when the rider sets it. */
	function trainerPower(riderWatts: number | null): number | null {
		// ERG sets the power as an immediate step (spec 6.6).
		if (target?.mode === 'erg') return target.value;
		if (target?.mode === 'resistance')
			return riderWatts === null ? null : resistedPower(riderWatts, target.value);
		return null;
	}

	/** Build one cycling sample from the script, the newest cycling command and the grade. */
	function rideSample(at: number, elapsed: number): SensorSample {
		const rider = ((script as RideScript | undefined) ?? defaultRide)(elapsed);
		const riderWatts = rider.power ?? null;
		const imposed = trainerPower(riderWatts);
		const power = imposed ?? riderWatts;
		const grade = target?.mode === 'slope' ? target.value : 0;
		const speed =
			power === null || massKg === null ? null : speedFromPower(power, grade, { massKg });
		return sensorSample(at, {
			power,
			// When the trainer sets the power the rider follows it: the owner rule uses the new
			// power, but a reading the script leaves unmeasured stays null.
			cadence:
				imposed === null || rider.cadence === null ? rider.cadence : simulatedCadence(imposed),
			hr: imposed === null || rider.hr === null ? rider.hr : simulatedHeartRate(imposed),
			speed: speed?.ok ? speed.value : null
		});
	}

	/** Build one running sample; a belt target replaces only a speed the script measures. */
	function runSample(at: number, elapsed: number): SensorSample {
		const runner = ((script as RunScript | undefined) ?? steadyRun)(elapsed);
		const speed =
			runner.speed === null || runner.speed === undefined ? null : (beltSpeed ?? runner.speed);
		return sensorSample(at, { speed, cadence: runner.cadence, hr: runner.hr, power: null });
	}

	/** Build one rowing sample: nobody sets a rowing machine's power but the rower. */
	function rowSample(at: number, elapsed: number): SensorSample {
		const rower = ((script as RideScript | undefined) ?? steadyRow)(elapsed);
		const metres = rower.power === null ? null : rowingSpeed(rower.power);
		return sensorSample(at, { ...rower, speed: metres === null ? null : metres * 3.6 });
	}

	/** Plans the next made-up measurement. */
	function schedule() {
		cancelTimer = clock.after(intervalMs, () => {
			if (!connected) return;
			const at = clock.now();
			const elapsed = at - (startedAt ?? at);
			const sample = (running ? runSample : rowing ? rowSample : rideSample)(at, elapsed);
			for (const listener of [...sampleListeners]) listener(sample);
			schedule();
		});
	}

	/** Stop streaming and forget commands: a real trainer loses its targets with the link. */
	function halt() {
		connected = false;
		cancelTimer?.();
		cancelTimer = null;
		target = null;
		beltSpeed = null;
	}

	/** What the simulated trainer can do in this sport. */
	const sportCapabilities = (): DeviceCapabilities =>
		descriptor.ok ? capabilitiesFor(features, sport, registry) : capabilities({}, {});

	/** Check link, support and value before a command changes the simulated machine. */
	async function command(mode: ControlMode, value: number): Promise<Result<void>> {
		if (!connected) return err('Simulated trainer is not connected.');
		if (!sportCapabilities()[mode])
			return err(`Simulated trainer does not offer ${mode} control for this sport.`);
		if (rejection !== null) return err(rejection);
		const checked = controlTarget(mode, value);
		if (!checked.ok) return checked;
		target = checked.value;
		if (mode === 'speed') beltSpeed = checked.value.value;
		return ok(undefined);
	}

	return {
		protocol: 'simulator',
		/** Offer the one simulated device; no browser prompt is involved. */
		async *scan() {
			yield device;
		},
		/** Connect to the simulated device, honouring any configured transient failures. */
		async connect(deviceId: ID) {
			if (deviceId !== device.id) return err(`No simulated device with ID ${deviceId}.`);
			if (!descriptor.ok) return err(descriptor.error);
			if (failures > 0) {
				failures--;
				return err(failureReason ?? 'Simulated trainer did not respond.');
			}
			if (!connected) {
				connected = true;
				startedAt ??= clock.now();
				schedule();
			}
			return ok({ device, protocol: 'simulator' as const, capabilities: sportCapabilities() });
		},
		/** Close on request; the session clock restarts with the next connection. */
		async disconnect() {
			halt();
			startedAt = null;
		},
		/** Calls the listener for each new measurement. */
		onSample(listener) {
			sampleListeners.add(listener);
			return () => sampleListeners.delete(listener);
		},
		/** Calls the listener when the connection is lost. */
		onDisconnect(listener) {
			dropListeners.add(listener);
			return () => dropListeners.delete(listener);
		},
		setErgTarget: (watts) => command('erg', watts),
		setResistance: (level) => command('resistance', level),
		setSlope: (grade) => command('slope', grade),
		setSpeedTarget: (kmh) => command('speed', kmh),
		setIncline: (percent) => command('incline', percent),
		capabilitiesFor: (other) => capabilitiesFor(features, other, registry),
		getCapabilities: sportCapabilities,
		/** Pretends that the connection is lost. */
		drop(reason = 'Simulated link lost.') {
			if (!connected) return;
			halt();
			for (const listener of [...dropListeners]) listener(reason);
		},
		/** Makes the next attempts to connect fail, for tests. */
		failConnects(count, reason) {
			failures = Math.max(0, Math.floor(count));
			failureReason = reason ?? null;
		},
		/** Makes the trainer refuse commands, for tests; null accepts them again. */
		reject(reason) {
			rejection = reason;
		},
		get target() {
			return target;
		},
		get connected() {
			return connected;
		}
	};
}
