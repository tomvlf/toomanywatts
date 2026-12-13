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

export type StepDirection = 1 | -1;

/** The next target after one step, or null when there is no target to step from. */
export function stepTarget(
	control: IndoorControl,
	target: number | undefined,
	direction: StepDirection
): number | null {
	if (target === undefined || !Number.isFinite(target)) return null;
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
export function stepKey(event: {
	key: string;
	altKey: boolean;
	ctrlKey: boolean;
	metaKey: boolean;
	target: unknown;
}): StepDirection | null {
	if (event.altKey || event.ctrlKey || event.metaKey) return null;
	const tag = (event.target as { tagName?: unknown } | null)?.tagName;
	if (typeof tag === 'string' && /^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return null;
	if (event.key === '-') return -1;
	if (event.key === '+' || event.key === '=') return 1;
	return null;
}
