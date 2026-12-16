// SPDX-License-Identifier: Apache-2.0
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

/*
 * Simulated trainer, built from docs/clean-room/trainer-control.md sections 4 and 6.
 * Power comes from the ERG target or from the rider script; speed comes from a steady-state
 * road model; cadence and heart rate follow the owner's fixed rule. Nothing is measured, so
 * the whole session is marked simulated by the caller that chose this gateway.
 */

/** Scripted rider output at a moment of the ride; null fields mean "not measured". */
export type RideScript = (elapsedMs: number) => {
	power: number | null;
	cadence: number | null;
	hr: number | null;
};
/** Running output at elapsed session time: km/h, steps/min and bpm, never cycling power. */
export type RunScript = (elapsedMs: number) => {
	speed: number | null;
	cadence: number | null;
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
		from?: number;
		to?: number;
		minutes?: number;
		cadence?: number;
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

/** Road model parameters (spec 4.3). Mass is rider plus bike and has no default. */
export type RoadModel = Readonly<{
	/** Rider plus bike in kg; required, never assumed. */
	massKg: number;
	/** Gravity in m/s². */
	g: number;
	/** Air density in kg/m³. */
	rho: number;
	/** Drag area c_d · A in m². */
	cdA: number;
	/** Rolling resistance coefficient. */
	crr: number;
	/** Constant wheel-bearing force in N. */
	bearing0: number;
	/** Speed-proportional wheel-bearing force in N·s/m. */
	bearing1: number;
	/** Drivetrain efficiency between pedals and wheel. */
	efficiency: number;
}>;

/** Defaults from spec 4.3 (Dahmen et al., restating Martin et al. 1998). */
export const ROAD_DEFAULTS: Omit<RoadModel, 'massKg'> = Object.freeze({
	g: 9.81,
	rho: 1.2,
	cdA: 0.28,
	crr: 0.004,
	bearing0: 0.091,
	bearing1: 0.0087,
	efficiency: 0.975
});

/** Road inputs: the rider mass may be missing, every other parameter has a default. */
export type RoadInput = Partial<Omit<RoadModel, 'massKg'>> & { massKg?: number | null };

/**
 * The slope along the road for a grade in percent. The owner set grade as rise over run
 * (spec 6.4), and the gravity term needs height gained per metre travelled (spec 4.2).
 */
const slopeAlongRoad = (gradePercent: number) => {
	const riseOverRun = gradePercent / 100;
	return riseOverRun / Math.sqrt(1 + riseOverRun * riseOverRun);
};

/** Coefficients of f(v) = a·v³ + b·v² + c·v, the steady-state wheel power in W (spec 4.4). */
function coefficients(model: RoadModel, gradePercent: number) {
	const weight = model.massKg * model.g;
	return {
		a: 0.5 * model.rho * model.cdA,
		b: model.bearing1,
		c: model.bearing0 + model.crr * weight + weight * slopeAlongRoad(gradePercent)
	};
}

/** Check the rider mass and parameters, then merge them over the defaults. */
function roadModel(input: RoadInput): Result<RoadModel> {
	const { massKg, ...rest } = input;
	if (massKg === undefined || massKg === null)
		return err('Rider and bike weight are needed to simulate speed.');
	const model = { ...ROAD_DEFAULTS, ...rest, massKg };
	if (!Number.isFinite(massKg) || massKg <= 0)
		return err('Rider and bike weight must be positive.');
	const nonNegative = [model.g, model.rho, model.cdA, model.crr, model.bearing0, model.bearing1];
	if (!nonNegative.every((value) => Number.isFinite(value) && value >= 0))
		return err('The road model parameters must be zero or more.');
	if (!(model.efficiency > 0 && model.efficiency <= 1))
		return err('Drivetrain efficiency must be above 0 and at most 1.');
	return ok(model);
}

/**
 * Power in W that the road takes at a steady speed in m/s, measured at the wheel, before
 * drivetrain losses (spec 4.2 with dv/dt = 0). Divide by the efficiency for pedal power.
 */
export function resistivePower(
	speedMs: number,
	gradePercent: number,
	input: RoadInput
): Result<number> {
	const model = roadModel(input);
	if (!model.ok) return model;
	const { a, b, c } = coefficients(model.value, gradePercent);
	const v = speedMs;
	return ok(a * v * v * v + b * v * v + c * v);
}

const START_HIGH = 20;
const MAX_SPEED = 200;
const TOLERANCE = 0.001;
const MAX_STEPS = 64;

/**
 * Steady-state road speed in km/h for a pedal power in W and a grade in percent (rise over
 * run), solved by bisection as spec 4.4 describes. Negative power counts as 0 W. A missing
 * rider mass, bad input or a speed above 200 m/s is an error, never a guessed speed.
 */
export function speedFromPower(watts: number, grade = 0, rider: RoadInput = {}): Result<number> {
	if (!Number.isFinite(watts) || !Number.isFinite(grade))
		return err('Power and grade must be numbers.');
	const model = roadModel(rider);
	if (!model.ok) return model;
	const { a, b, c } = coefficients(model.value, grade);
	// The bisection bounds rely on drag and bearing terms that grow with speed.
	if (!(a > 0 && b > 0)) return err('The road model needs positive drag and bearing terms.');
	const goal = model.value.efficiency * Math.max(0, watts);
	const f = (v: number) => ((a * v + b) * v + c) * v;
	// With c below zero (a descent) f dips below zero first; start at its minimum.
	const low0 = c < 0 ? (-2 * b + Math.sqrt(4 * b * b - 12 * a * c)) / (6 * a) : 0;
	if (goal === 0 && c >= 0) return ok(0);
	let high = START_HIGH;
	while (f(high) < goal) {
		if (high >= MAX_SPEED) return err('The road model found no speed below 200 m/s.');
		high = Math.min(MAX_SPEED, high * 2);
	}
	let low = Math.min(low0, high);
	for (let step = 0; step < MAX_STEPS && high - low >= TOLERANCE; step++) {
		const middle = (low + high) / 2;
		if (f(middle) < goal) low = middle;
		else high = middle;
	}
	return ok(((low + high) / 2) * 3.6);
}

export const simulatedTrainer: DeviceInfo = {
	id: 'simulator',
	name: 'Simulated trainer',
	kind: 'trainer',
	protocols: ['simulator']
};

/** Cycling default when no script is given: 100 to 200 W over ten minutes. */
const defaultRide: RideScript = ramp();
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
	clock: DeviceClock;
	sport?: SportId;
	registry?: SportRegistry;
	script?: RideScript | RunScript;
	intervalMs?: number;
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
	readonly target: ControlTarget | null;
	readonly connected: boolean;
} {
	const descriptor = getSport(sport, registry);
	const running = descriptor.ok && descriptor.value.unit === 'pace';
	// The simulated machine can do every control; the sport narrows it.
	const features = capabilities(
		{ erg: true, resistance: true, slope: true, speed: true, incline: true },
		{ power: true, cadence: true, hr: true, speed: running || massKg !== null }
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

	function schedule() {
		cancelTimer = clock.after(intervalMs, () => {
			if (!connected) return;
			const at = clock.now();
			const elapsed = at - (startedAt ?? at);
			const sample = running ? runSample(at, elapsed) : rideSample(at, elapsed);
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
		onSample(listener) {
			sampleListeners.add(listener);
			return () => sampleListeners.delete(listener);
		},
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
		drop(reason = 'Simulated link lost.') {
			if (!connected) return;
			halt();
			for (const listener of [...dropListeners]) listener(reason);
		},
		failConnects(count, reason) {
			failures = Math.max(0, Math.floor(count));
			failureReason = reason ?? null;
		},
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
