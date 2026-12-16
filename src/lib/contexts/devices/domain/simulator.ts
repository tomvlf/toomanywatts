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
/** Running output at elapsed session time: km/h, steps/min and bpm, never cycling power. */
export type RunScript = (elapsedMs: number) => {
	speed: number | null;
	cadence: number | null;
	hr: number | null;
};

/*
 * CLEAN-ROOM STUB. The previous implementation was derived from GPL-3.0 code and has been
 * removed. Implement every export below from docs/clean-room/trainer-control.md (sections 4
 * and 6) and the ports in ./ports.ts and ./model.ts only. Exported names and signatures are
 * the contract other contexts rely on.
 */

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
	void options;
	throw new Error('clean-room stub: not implemented');
};

/** Steady-state road speed in km/h for a given power (W) and grade (fraction or percent: see spec). */
export function speedFromPower(watts: number, grade = 0): number {
	void watts;
	void grade;
	throw new Error('clean-room stub: not implemented');
}

export const simulatedTrainer: DeviceInfo = {
	id: 'simulator',
	name: 'Simulated trainer',
	kind: 'trainer',
	protocols: ['simulator']
};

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
	/** Trigger the same unsolicited loss callback that real transports deliver. */
	drop(reason?: string): void;
	/** Configure transient connection errors for deterministic retry tests. */
	failConnects(count: number, reason?: string): void;
	/** Set a persistent command error or clear it with null. */
	reject(reason: string | null): void;
	readonly target: ControlTarget | null;
	readonly connected: boolean;
} {
	throw new Error('clean-room stub: not implemented');
}
