// SPDX-License-Identifier: Apache-2.0
/**
 * @file Small rules of the ride screen: how time is written, what the plus and minus buttons do, and how
 * energy and distance add up.
 */

import type { IndoorControl } from '$lib/shared-kernel/sports';

/** Elapsed ride time as m:ss below an hour and h:mm:ss after; never negative or fractional. */
export function elapsed(seconds: number): string {
	const total = Math.max(0, Math.floor(seconds));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Each trainer control as the cockpit names it, with its unit. */
export const CONTROL_LABELS: Record<IndoorControl, string> = {
	erg: 'ERG (W)',
	resistance: 'Resistance (%)',
	slope: 'Slope (%)',
	speed: 'Speed (km/h)',
	incline: 'Incline (%)'
};

/**
 * One tap of the cockpit's minus/plus buttons. Steps are the smallest change a rider
 * usually wants mid-interval; floors only stop impossible negative targets. Device limits
 * are left to the trainer, which reports a rejected command instead of a silent clamp.
 */
const steps: Record<IndoorControl, { step: number; min?: number; max?: number }> = {
	erg: { step: 5, min: 0 },
	resistance: { step: 5, min: 0, max: 100 },
	slope: { step: 0.5 },
	speed: { step: 0.5, min: 0 },
	incline: { step: 0.5 }
};

/** One step up (+1) or down (-1) on a target. */
export type StepDirection = 1 | -1;

/** The next target after one step, or null when there is no target to step from. */
export function stepTarget(
	control: IndoorControl,
	target: number | null,
	direction: StepDirection
): number | null {
	if (target === null || !Number.isFinite(target)) return null;
	const { step, min = -Infinity, max = Infinity } = steps[control];
	// Round to the step's precision so repeated half steps never drift to 2.4999999.
	const next = Math.round((target + direction * step) * 10) / 10;
	return Math.min(max, Math.max(min, next));
}

/**
 * Map a key press to a target step. Plain -, + and = only: arrows and space keep their
 * scrolling and activation meaning, and typing in a field or holding a modifier never steps.
 */
export function stepKey(event: KeyEvent): StepDirection | null {
	if (!plainKey(event)) return null;
	if (event.key === '-') return -1;
	if (event.key === '+' || event.key === '=') return 1;
	return null;
}

/**
 * Map a key press to a gear shift during a shifting ride (decision D11): ArrowUp shifts to a
 * harder gear, ArrowDown to an easier one. Fields and modifiers keep their own meaning, and
 * − and + stay on course difficulty.
 */
export function shiftKey(event: KeyEvent): StepDirection | null {
	if (!plainKey(event)) return null;
	if (event.key === 'ArrowUp') return 1;
	if (event.key === 'ArrowDown') return -1;
	return null;
}

/** The part of a key press this file reads. */
type KeyEvent = {
	/** The name of the key. */
	key: string;
	/** Whether Alt is held. */
	altKey: boolean;
	/** Whether Ctrl is held. */
	ctrlKey: boolean;
	/** Whether the Command or Windows key is held. */
	metaKey: boolean;
	/** What had the focus. */
	target: unknown;
};

/** A key press with no modifier, outside any text field or select. */
function plainKey(event: KeyEvent): boolean {
	if (event.altKey || event.ctrlKey || event.metaKey) return false;
	/** The kind of element, such as INPUT. */
	const tag = (event.target as { tagName?: unknown } | null)?.tagName;
	return !(typeof tag === 'string' && /^(INPUT|SELECT|TEXTAREA)$/.test(tag));
}

/** Ride totals the cockpit adds up from live readings; null until a reading was measured. */
export type RideTotals = Readonly<{
	/** Seconds ridden. */
	seconds: number;
	/** Energy in joules. */
	energyJ: number | null;
	/** Distance in metres. */
	distanceM: number | null;
}>;
/** Ride totals before the first reading: no time yet, energy and distance unknown (`--`). */
export const NO_TOTALS: RideTotals = { seconds: 0, energyJ: null, distanceM: null };
/** A longer jump (a stalled tab, a resumed timer) adds nothing rather than a guessed stretch. */
const MAX_STEP_SECONDS = 5;

/**
 * Add one live reading: energy from measured power and distance from measured speed only,
 * over the ride seconds since the last reading. Paused time, missing readings and jumps add
 * nothing, so energy without a power meter stays `--`, never an estimate.
 */
export function accumulate(
	totals: RideTotals,
	reading: Readonly<{
		/** Seconds ridden when this was read. */
		seconds: number;
		/** Whether the ride is paused. */
		paused: boolean;
		/** Watts. */
		power?: number | null;
		/** Metres per second. */
		speedMps?: number | null;
	}>
): RideTotals {
	const step = reading.seconds - totals.seconds;
	const next = { ...totals, seconds: Math.max(totals.seconds, reading.seconds) };
	if (reading.paused || step <= 0 || step > MAX_STEP_SECONDS) return next;
	const power = reading.power;
	const speed = reading.speedMps;
	if (power != null && Number.isFinite(power) && power >= 0)
		next.energyJ = (totals.energyJ ?? 0) + power * step;
	if (speed != null && Number.isFinite(speed) && speed >= 0)
		next.distanceM = (totals.distanceM ?? 0) + speed * step;
	return next;
}

/**
 * Coggan power zone floors in % of FTP (Z2 to Z7), the same table Analysis uses for the
 * athlete's zones. Pace work uses the running floors of the workout profile.
 */
const RIDE_FLOORS = [55, 76, 91, 106, 121, 151] as const;
/** The same floors for running, in % of threshold speed. */
const RUN_FLOORS = [78, 88, 95, 101, 107, 116] as const;

/** Zone 1-7 of an intensity in % of threshold; null when the intensity is unknown. */
export function zoneOfPercent(
	percent: number | null,
	unit: 'watts' | 'pace' = 'watts'
): number | null {
	if (percent == null || !Number.isFinite(percent) || percent < 0) return null;
	const floors = unit === 'watts' ? RIDE_FLOORS : RUN_FLOORS;
	const above = floors.filter((floor) => percent >= floor).length;
	return Math.min(above + 1, unit === 'watts' ? 7 : 6);
}
