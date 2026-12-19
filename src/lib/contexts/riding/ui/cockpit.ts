// SPDX-License-Identifier: Apache-2.0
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

/** The unit of each trainer control's target. */
export const CONTROL_UNITS: Record<IndoorControl, string> = {
	erg: 'W',
	resistance: '%',
	slope: '%',
	speed: 'km/h',
	incline: '%'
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

/** The step size shown next to the buttons, e.g. "5 W" or "0.5 %". */
export const stepSize = (control: IndoorControl) => steps[control].step;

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

type KeyEvent = {
	key: string;
	altKey: boolean;
	ctrlKey: boolean;
	metaKey: boolean;
	target: unknown;
};

/** A key press with no modifier, outside any text field or select. */
function plainKey(event: KeyEvent): boolean {
	if (event.altKey || event.ctrlKey || event.metaKey) return false;
	const tag = (event.target as { tagName?: unknown } | null)?.tagName;
	return !(typeof tag === 'string' && /^(INPUT|SELECT|TEXTAREA)$/.test(tag));
}

/** Ride totals the cockpit adds up from live readings; null until a reading was measured. */
export type RideTotals = Readonly<{
	seconds: number;
	energyJ: number | null;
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
		seconds: number;
		paused: boolean;
		power?: number | null;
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

/** Energy in kJ for the cockpit; `--` when nothing was measured. */
export const kilojoules = (joules: number | null) =>
	joules == null ? '--' : `${Math.round(joules / 1000)} kJ`;
/** Distance in km, two decimals under 10 km; `--` when not measured. */
export const kilometres = (metres: number | null) =>
	metres == null ? '--' : `${(metres / 1000).toFixed(metres < 10_000 ? 2 : 1)} km`;
/** Speed in km/h from m/s; `--` when not measured. */
export const speedLabel = (speedMps: number | null | undefined) =>
	speedMps == null ? '--' : `${(speedMps * 3.6).toFixed(1)} km/h`;

/**
 * How far the measurement is from the target, for the under/on/over gauge. `position` runs from
 * -1 (a full window under) to 1 (a full window over); within a third of the window counts as on.
 */
export type Gap = Readonly<{
	state: 'under' | 'on' | 'over';
	position: number;
	label: string;
}>;

function gapOf(delta: number, window: number, label: string): Gap {
	const position = Math.max(-1, Math.min(1, delta / window));
	const state = Math.abs(delta) <= window / 3 ? 'on' : delta < 0 ? 'under' : 'over';
	return { state, position, label };
}

/** Power against a watt target, on a ±30 W window. Null without both values. */
export function powerGap(power: number | null | undefined, target: number | null): Gap | null {
	if (power == null || target == null || !Number.isFinite(power) || !(target > 0)) return null;
	const delta = Math.round(power - target);
	return gapOf(delta, 30, `${delta > 0 ? '+' : ''}${delta} W`);
}

/** Running speed against a target pace (s/km), on a ±10% window. Null without both values. */
export function paceGap(
	speedMps: number | null | undefined,
	paceSeconds: number | null
): Gap | null {
	if (speedMps == null || paceSeconds == null || !(speedMps > 0) || !(paceSeconds > 0)) return null;
	const target = 1000 / paceSeconds;
	const percent = Math.round(((speedMps - target) / target) * 100);
	return gapOf(percent, 10, `${percent > 0 ? '+' : ''}${percent}%`);
}

/**
 * Coggan power zone floors in % of FTP (Z2 to Z7), the same table Analysis uses for the
 * athlete's zones. Pace work uses the running floors of the workout profile.
 */
const RIDE_FLOORS = [55, 76, 91, 106, 121, 151] as const;
const RUN_FLOORS = [78, 88, 95, 101, 107, 116] as const;
const ZONE_NAMES = [
	'Recovery',
	'Endurance',
	'Tempo',
	'Threshold',
	'VO2max',
	'Anaerobic',
	'Neuromuscular'
] as const;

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

/** Zone 1-7 of live power against FTP; null without power or FTP. */
export function powerZone(power: number | null | undefined, ftp: number | null): number | null {
	if (power == null || ftp == null || !(ftp > 0)) return null;
	return zoneOfPercent((power / ftp) * 100);
}

/** The top of the zone bar's last segment: Z7 has no ceiling, so the bar stops at 200% FTP. */
const BAR_CEILING = 200;

/**
 * Where live power sits on the cockpit's zone bar of seven equal segments, Z1 to Z7, from 0 to
 * 1: the zone picks the segment, the share of the zone's range the place within it. Null
 * without power or FTP, so the bar shows no marker rather than a guessed one.
 */
export function zoneBarPosition(
	power: number | null | undefined,
	ftp: number | null
): number | null {
	if (power == null || !Number.isFinite(power) || power < 0) return null;
	const zone = powerZone(power, ftp);
	if (zone == null) return null;
	const edges = [0, ...RIDE_FLOORS, BAR_CEILING];
	const percent = (power / ftp!) * 100;
	const floor = edges[zone - 1]!;
	const within = Math.min(1, (percent - floor) / (edges[zone]! - floor));
	return (zone - 1 + within) / 7;
}

/** "Z4 Threshold" for live power against FTP; null without power or FTP. */
export function powerZoneLabel(
	power: number | null | undefined,
	ftp: number | null
): string | null {
	if (power == null || ftp == null || !(ftp > 0)) return null;
	const zone = zoneOfPercent((power / ftp) * 100);
	return zone == null ? null : `Z${zone} ${ZONE_NAMES[zone - 1]}`;
}
