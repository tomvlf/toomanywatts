// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a Zwift workout file (.zwo) into the app's own form of a workout.
 */

import { DOMParser, onErrorStopParsing } from '@xmldom/xmldom';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { SwfIntensity, SwfItem, SwfWorkout } from './swf';
import { parseSwf, SWF_VERSION } from './swf';

/** Minimal DOM surface shared by browser DOMParser documents and @xmldom/xmldom. */
export interface XmlElement {
	/** The name of the element. */
	readonly tagName: string;
	/** Everything inside it. */
	readonly childNodes: ArrayLike<{ nodeType: number }>;
	/** All text inside it. */
	readonly textContent: string | null;
	/** The value of an attribute, or null when it has none of that name. */
	getAttribute(name: string): string | null;
}
/** Parse XML text into a root element, or null when the document is not well-formed. */
export type XmlParse = (xml: string) => XmlElement | null;

/** A Zwift workout converted to SWF, with the tags it carried. */
export type ZwoConversion = Readonly<{ workout: SwfWorkout; tags: readonly string[] }>;

/** No workout file larger than this many bytes (4 MiB) is read. */
const MAX_BYTES = 4_194_304;

/** Parse identically in the browser and the Node build script; malformed XML throws. */
const xmlParse: XmlParse = (xml) =>
	(new DOMParser({ onError: onErrorStopParsing }).parseFromString(xml, 'application/xml')
		.documentElement as unknown as XmlElement | null) ?? null;

/** The child elements, without the text between them. */
const elements = (node: XmlElement): XmlElement[] =>
	Array.from(node.childNodes).filter((child) => child.nodeType === 1) as unknown as XmlElement[];

/** Parse a strictly positive decimal attribute; anything else is absent, never zero. */
function positive(element: XmlElement, name: string): number | null {
	const raw = element.getAttribute(name)?.trim() ?? '';
	if (!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)) return null;
	const value = Number(raw);
	return Number.isFinite(value) && value > 0 ? value : null;
}

/** A share of FTP (0.9) as the target "90% of FTP". */
const percent = (fraction: number) => ({
	percent: Number((fraction * 100).toPrecision(12)),
	of: 'ftp' as const
});
/** A length in seconds. */
const duration = (seconds: number) => ({
	type: 'constant' as const,
	quantity: 'duration' as const,
	value: seconds
});
/** A steady power, given as a share of FTP. */
const power = (fraction: number): SwfIntensity => ({
	type: 'constant',
	quantity: 'power',
	value: percent(fraction)
});

/** Preserve an explicit ZWO Cadence/CadenceResting value; 0 and absent mean null. */
function cadence(element: XmlElement, resting = false): number | undefined {
	const raw = element.getAttribute(resting ? 'CadenceResting' : 'Cadence')?.trim() ?? '';
	if (!/^\d+$/.test(raw)) return undefined;
	const value = Number(raw);
	return Number.isSafeInteger(value) && value > 0 && value <= 255 ? value : undefined;
}

/** Attach optional cadence metadata to a flat step without changing its target. */
function withCadence<T extends SwfItem>(item: T, value: number | undefined): T {
	return value && item.type === 'step' ? ({ ...item, cadence: value } as T) : item;
}

/** Convert one ZWO block to SWF content, or an error message naming the block. */
function convert(element: XmlElement): SwfItem | string {
	const tag = element.tagName;
	// Zwift writes pace="0" on bike blocks; any other value selects a run pace zone.
	const pace = element.getAttribute('pace');
	if (pace !== null && pace.trim() !== '0') return `Unsupported ZWO run pace on ${tag}.`;
	if (elements(element).some((child) => child.tagName !== 'textevent'))
		return `Unsupported nested content in ZWO ${tag}.`;
	const seconds = positive(element, 'Duration');
	switch (tag) {
		case 'Warmup':
		case 'Cooldown':
		case 'Ramp': {
			const low = positive(element, 'PowerLow');
			const high = positive(element, 'PowerHigh');
			if (seconds === null || low === null || high === null) return `Invalid ZWO ${tag}.`;
			// Zwift's PowerLow is the starting target and PowerHigh the end, also for cooldowns.
			return withCadence(
				{
					type: 'step',
					volume: duration(seconds),
					intensity: { type: 'ramp', quantity: 'power', start: percent(low), end: percent(high) }
				},
				cadence(element)
			);
		}
		case 'SteadyState': {
			const target = positive(element, 'Power');
			const low = positive(element, 'PowerLow');
			const high = positive(element, 'PowerHigh');
			if (seconds === null) return 'Invalid ZWO SteadyState duration.';
			if (target !== null)
				return withCadence(
					{ type: 'step', volume: duration(seconds), intensity: power(target) },
					cadence(element)
				);
			if (low !== null && high !== null && low <= high)
				return withCadence(
					{
						type: 'step',
						volume: duration(seconds),
						intensity: { type: 'range', quantity: 'power', min: percent(low), max: percent(high) }
					},
					cadence(element)
				);
			return 'Invalid ZWO SteadyState power.';
		}
		case 'IntervalsT': {
			const repeat = Number(element.getAttribute('Repeat'));
			const on = positive(element, 'OnDuration');
			const off = positive(element, 'OffDuration');
			const onPower = positive(element, 'OnPower');
			const offPower = positive(element, 'OffPower');
			if (!Number.isInteger(repeat) || repeat < 1 || repeat > 100)
				return 'Invalid ZWO IntervalsT repeat.';
			if (on === null || off === null || onPower === null || offPower === null)
				return 'Invalid ZWO IntervalsT durations or power.';
			return {
				type: 'repeat',
				count: repeat,
				content: [
					withCadence(
						{ type: 'step', volume: duration(on), intensity: power(onPower) },
						cadence(element)
					),
					withCadence(
						{ type: 'step', effort: 'rest', volume: duration(off), intensity: power(offPower) },
						cadence(element, true)
					)
				]
			};
		}
		case 'FreeRide': {
			if (seconds === null) return 'Invalid ZWO FreeRide duration.';
			// Free ride has no target: keep the time, leave intensity unknown.
			return { type: 'step', volume: duration(seconds), note: 'Free ride: no target.' };
		}
		case 'MaxEffort': {
			if (seconds === null) return 'Invalid ZWO MaxEffort duration.';
			return {
				type: 'step',
				volume: duration(seconds),
				intensity: { type: 'constant', quantity: 'rpe_cr10', value: 10 },
				note: 'Maximal effort.'
			};
		}
		default:
			return `Unsupported ZWO step: ${tag}.`;
	}
}

/**
 * Convert a Zwift .zwo cycling workout into the internal SWF document. Leading Warmup
 * blocks become the warmup section and trailing Cooldown blocks the cooldown section.
 * Never throws; malformed, non-cycling or unsupported files return err.
 */
export function zwoToSwf(xml: string, parse: XmlParse = xmlParse): Result<ZwoConversion> {
	if (xml.length > MAX_BYTES || /<!DOCTYPE|<!ENTITY/i.test(xml))
		return err('Unsupported ZWO document.');
	let root: XmlElement | null;
	try {
		root = parse(xml);
	} catch {
		root = null;
	}
	if (!root || root.tagName !== 'workout_file') return err('Invalid ZWO document.');
	const children = elements(root);
	/** The part with this name, only when there is exactly one. */
	const single = (name: string) => {
		const found = children.filter((child) => child.tagName === name);
		return found.length === 1 ? found[0] : null;
	};
	// Require explicit document-level cycling intent; a Power attribute alone is not enough.
	if (single('sportType')?.textContent?.trim().toLowerCase() !== 'bike')
		return err('ZWO import supports cycling only.');
	const title = single('name')?.textContent?.trim();
	const body = single('workout');
	if (!title || !body || !elements(body).length)
		return err('ZWO requires a name and workout steps.');
	const description = single('description')?.textContent?.trim() || undefined;
	const tags = (single('tags') ? elements(single('tags')!) : [])
		.map((tag) => tag.getAttribute('name')?.trim() ?? '')
		.filter(Boolean);

	const blocks = elements(body);
	const items: SwfItem[] = [];
	for (const block of blocks) {
		const item = convert(block);
		if (typeof item === 'string') return err(item);
		items.push(item);
	}
	let first = 0;
	while (first < blocks.length - 1 && blocks[first].tagName === 'Warmup') first++;
	let last = blocks.length;
	while (last > first + 1 && blocks[last - 1].tagName === 'Cooldown') last--;
	/** A section of the workout; left out when it is empty. */
	const section = (phase: 'warmup' | 'main' | 'cooldown', content: SwfItem[]): SwfItem[] =>
		content.length ? [{ type: 'section', phase, content }] : [];
	const workout: SwfWorkout = {
		version: SWF_VERSION,
		title,
		...(description && { description }),
		sport: 'cycling',
		content: [
			...section('warmup', items.slice(0, first)),
			...section('main', items.slice(first, last)),
			...section('cooldown', items.slice(last))
		]
	};
	const checked = parseSwf(workout);
	return checked.ok ? ok({ workout: checked.value, tags }) : checked;
}
