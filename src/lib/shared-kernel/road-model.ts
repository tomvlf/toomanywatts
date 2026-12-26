// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from './types';

/*
 * Steady-state road physics from docs/clean-room/trainer-control.md sections 4.2 to 4.4.
 * Shared by the devices simulator (power to speed) and riding's virtual shifting (speed to
 * power), so both use one model. Pure, no I/O, no defaults for the mass.
 */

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

/** First guess for the highest possible speed, in m/s; doubled until it is high enough. */
const START_HIGH = 20;
/** No speed above this, in m/s, is believed. */
const MAX_SPEED = 200;
/** Stop searching when the answer is known to this many m/s. */
const TOLERANCE = 0.001;
/** Never search longer than this many steps. */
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
	/** The power needed at a speed `v`; the right speed is where it equals the goal. */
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

/**
 * Pedal power in W that holds a steady speed in km/h on a grade in percent: the wheel power
 * divided by the drivetrain efficiency, and never below 0 W (a descent that needs no
 * pedalling reads 0 W). Bad input or a missing mass is an error, never a guessed power.
 */
export function pedalPowerAt(
	speedKmh: number,
	gradePercent: number,
	input: RoadInput
): Result<number> {
	if (!Number.isFinite(speedKmh) || speedKmh < 0 || !Number.isFinite(gradePercent))
		return err('Speed and grade must be numbers, and speed zero or more.');
	const model = roadModel(input);
	if (!model.ok) return model;
	const wheel = resistivePower(speedKmh / 3.6, gradePercent, input);
	if (!wheel.ok) return wheel;
	return ok(Math.max(0, wheel.value / model.value.efficiency));
}
