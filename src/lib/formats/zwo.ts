// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads simple Zwift workout files (.zwo) into steps of a duration and a power.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/** One steady step. */
interface ZwoBlock {
	/** How long it lasts. */
	seconds: number;
	/** The power as a share of FTP: 0.9 is 90%. */
	fraction: number;
}

/**
 * Decode one constant effort in file units. The prefix selects the work or recovery
 * half of a repeat; both halves must meet the same rules as standalone efforts.
 */
function block(element: Element, prefix = ''): ZwoBlock | undefined {
	const duration = element.getAttribute(`${prefix}Duration`) ?? '';
	const power = element.getAttribute(`${prefix}Power`) ?? '';
	if (!/^\d+$/.test(duration) || !/^(?:\d+\.?\d*|\.\d+)$/.test(power)) return;
	const seconds = Number(duration);
	const fraction = Number(power);
	if (
		Number.isSafeInteger(seconds) &&
		seconds > 0 &&
		Number.isFinite(fraction * 100) &&
		fraction > 0
	)
		return { seconds, fraction };
}

/** Only cycling blocks expressible as a duration and a constant fraction of FTP. */
export function parseZwo(xml: string): Result<{ name: string; blocks: ZwoBlock[] }> {
	if (xml.length > 262144 || /<!DOCTYPE/i.test(xml)) return err('Unsupported ZWO document.');
	if (typeof DOMParser === 'undefined') return err('XML parsing is unavailable.');
	const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
	if (root.tagName !== 'workout_file' || root.querySelector('parsererror'))
		return err('Invalid ZWO document.');
	// Require explicit document-level cycling intent; a Power attribute alone is not enough.
	const sport = root.querySelectorAll('sportType');
	if (
		sport.length !== 1 ||
		sport[0].parentElement !== root ||
		sport[0].textContent.trim().toLowerCase() !== 'bike'
	)
		return err('ZWO import supports cycling only.');
	const name = root.querySelector(':scope > name')?.textContent.trim();
	const workouts = root.querySelectorAll(':scope > workout');
	if (!name || workouts.length !== 1 || !workouts[0].childElementCount)
		return err('ZWO requires a name and workout steps.');
	const blocks: ZwoBlock[] = [];
	for (const step of workouts[0].children) {
		if (step.childElementCount || step.hasAttribute('pace')) return err('Unsupported ZWO step.');
		if (step.tagName === 'SteadyState') {
			const steady = block(step);
			if (!steady || blocks.length >= 1000) return err('Invalid ZWO steady step.');
			blocks.push(steady);
		} else if (step.tagName === 'IntervalsT') {
			// Enforce the limit on expanded steps before allocating repeated on/off pairs.
			const repeats = Number(step.getAttribute('Repeat'));
			const on = block(step, 'On');
			const off = block(step, 'Off');
			if (
				!on ||
				!off ||
				!Number.isInteger(repeats) ||
				repeats < 1 ||
				blocks.length + 2 * repeats > 1000
			)
				return err('Invalid ZWO intervals.');
			for (let i = 0; i < repeats; i++) blocks.push(on, off);
		} else return err(`Unsupported ZWO step: ${step.tagName}.`);
	}
	return ok({ name, blocks });
}
