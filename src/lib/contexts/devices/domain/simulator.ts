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
	type ControlTarget,
	type DeviceInfo,
	type SensorSample
} from './model';
import type { DeviceClock, DeviceGateway } from './ports';

/** Scripted rider output at a moment of the ride; null fields mean "not measured". */
export type RideScript = (elapsedMs: number) => {
	power: number | null;
	cadence: number | null;
	hr: number | null;
};
export type RunScript = (elapsedMs: number) => {
	speed: number | null;
	cadence: number | null;
	hr: number | null;
};

const steadyRun: RunScript = (elapsed) => ({
	speed: 12,
	cadence: 170,
	hr: Math.round(110 + 40 * Math.min(1, elapsed / 600_000))
});

export const ramp =
	({
		from = 100,
		to = 300,
		minutes = 10,
		cadence = 90,
		hr = [110, 160] as const
	} = {}): RideScript =>
	(elapsed) => {
		const share = Math.min(1, Math.max(0, elapsed / (minutes * 60_000)));
		return {
			power: Math.round(from + (to - from) * share),
			cadence,
			hr: hr ? Math.round(hr[0] + (hr[1] - hr[0]) * share) : null
		};
	};

/** Steady-state road speed in km/h for an 80 kg rider, solved by bisection. */
export function speedFromPower(watts: number, grade = 0) {
	if (watts <= 0) return 0;
	const resist = (v: number) =>
		(0.004 * 80 * 9.81 + 80 * 9.81 * (grade / 100) + 0.5 * 1.225 * 0.32 * v * v) * v;
	let low = 0;
	let high = 30;
	for (let i = 0; i < 40; i++) {
		const mid = (low + high) / 2;
		if (resist(mid) < watts) low = mid;
		else high = mid;
	}
	return Math.round(low * 3.6 * 100) / 100;
}

export const simulatedTrainer: DeviceInfo = {
	id: 'simulator',
	name: 'Simulated trainer',
	kind: 'trainer',
	protocols: ['simulator']
};

/**
 * Hardware-free trainer modeled on qdomyos-zwift's fakebike: ERG holds the target,
 * resistance scales scripted power, slope adds climbing load. Deterministic, so it also
 * serves as the DeviceGateway fake for every context's tests.
 */
export function SimulatedTrainerGateway({
	clock,
	sport = defaultSport,
	registry,
	script,
	intervalMs = 1000,
	device = simulatedTrainer
}: {
	clock: DeviceClock;
	sport?: SportId;
	registry?: SportRegistry;
	script?: RideScript | RunScript;
	intervalMs?: number;
	device?: DeviceInfo;
}): DeviceGateway & {
	drop(reason?: string): void;
	failConnects(count: number, reason?: string): void;
	reject(reason: string | null): void;
	readonly target: ControlTarget | null;
	readonly connected: boolean;
} {
	const descriptor = getSport(sport, registry);
	const pace = descriptor.ok && descriptor.value.unit === 'pace';
	const output = script ?? (pace ? steadyRun : ramp());
	const supported = capabilities(
		{ erg: true, resistance: true, slope: true, speed: true, incline: true },
		{ power: true, cadence: true, speed: true, hr: true }
	);
	const forSport = (id: SportId) => capabilitiesFor(supported, id, registry);
	const active = forSport(sport);
	const samples = new Set<(sample: SensorSample) => void>();
	const drops = new Set<(reason: string) => void>();
	let started = 0;
	let stop: (() => void) | undefined;
	let target: ControlTarget | null = null;
	let speedTarget: number | null = null;
	let failures = 0;
	let failure = 'Simulated trainer is out of range.';
	let rejection: string | null = null;

	function sampleAt(now: number) {
		const base = output(now - started);
		if (pace) {
			const speed = 'speed' in base ? base.speed : null;
			return sensorSample(now, {
				speed: speed === null ? null : (speedTarget ?? speed),
				cadence: base.cadence,
				hr: base.hr
			});
		}
		let power = 'power' in base ? base.power : null;
		if (power !== null && target?.mode === 'erg') power = target.value;
		else if (power !== null && target?.mode === 'resistance') power *= 0.5 + target.value / 100;
		else if (power !== null && target?.mode === 'slope') power += 30 * target.value;
		power = power === null ? null : Math.max(0, Math.round(power));
		const grade = target?.mode === 'slope' ? target.value : 0;
		return sensorSample(now, {
			power,
			cadence: base.cadence,
			hr: base.hr,
			speed: power === null ? null : speedFromPower(power, grade)
		});
	}
	function tick() {
		const sample = sampleAt(clock.now());
		stop = clock.after(intervalMs, tick);
		for (const listener of samples) listener(sample);
	}
	function halt() {
		stop?.();
		stop = undefined;
		speedTarget = null;
		target = null;
	}
	async function control(mode: ControlTarget['mode'], value: number): Promise<Result<void>> {
		if (!stop) return err('Simulated trainer is not connected.');
		if (!active[mode]) return err(`This device does not support ${mode} control.`);
		if (rejection) return err(rejection);
		const checked = controlTarget(mode, value);
		if (!checked.ok) return checked;
		target = checked.value;
		if (mode === 'speed') speedTarget = target.value;
		return ok(undefined);
	}
	return {
		protocol: 'simulator',
		async *scan() {
			yield device;
		},
		async connect(deviceId: ID) {
			if (!descriptor.ok) return descriptor;
			if (deviceId !== device.id) return err(`Unknown simulated device ${deviceId}.`);
			if (failures > 0) {
				failures--;
				return err(failure);
			}
			halt();
			started = clock.now();
			stop = clock.after(intervalMs, tick);
			return ok({ device, protocol: 'simulator' as const, capabilities: this.getCapabilities() });
		},
		async disconnect() {
			halt();
		},
		onSample(listener) {
			samples.add(listener);
			return () => samples.delete(listener);
		},
		onDisconnect(listener) {
			drops.add(listener);
			return () => drops.delete(listener);
		},
		setErgTarget: (watts) => control('erg', watts),
		setResistance: (level) => control('resistance', level),
		setSlope: (grade) => control('slope', grade),
		setSpeedTarget: (kmh) => control('speed', kmh),
		setIncline: (percent) => control('incline', percent),
		capabilitiesFor: forSport,
		getCapabilities: () => active,
		drop(reason = 'Simulated link loss.') {
			halt();
			for (const listener of drops) listener(reason);
		},
		failConnects(count, reason = failure) {
			failures = count;
			failure = reason;
		},
		reject(reason) {
			rejection = reason;
		},
		get target() {
			return target;
		},
		get connected() {
			return stop !== undefined;
		}
	};
}
