// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads TCX, an older file from Garmin with GPS, heart rate and power.
 */

import { DOMParser, onErrorStopParsing, type Element } from '@xmldom/xmldom';
import type { SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { FORMAT_LIMITS } from './limits';
import { xmlChildren, xmlNumber, xmlText, xmlTime } from './xml';
import type { RouteDraft, RoutePoint } from './gpx';

/**
 * The number in an element or in one of its parts. Undefined when the element is not there, null
 * when it holds no usable number, so the two are never confused.
 */
function measured(element: Element | undefined, child?: string): number | null | undefined {
	if (!element) return undefined;
	const value = child ? xmlText(element, child) : (element.textContent?.trim() ?? null);
	const parsed = xmlNumber(value);
	return parsed !== null && parsed >= 0 ? parsed : null;
}

/** A reading that is wrapped in its own element, such as the heart rate. */
function sensor(point: Element, container: string, value: string): number | null | undefined {
	return measured(xmlChildren(point, container)[0], value);
}

/** The watts of a point, from the extra fields a power meter adds. */
function power(point: Element): number | null | undefined {
	for (const extension of xmlChildren(point, 'Extensions')) {
		for (const tpx of xmlChildren(extension, 'TPX')) {
			const watts = measured(xmlChildren(tpx, 'Watts')[0] ?? xmlChildren(tpx, 'PowerInWatts')[0]);
			if (watts !== undefined) return watts;
		}
	}
	return undefined;
}

/** The sport the file names, or null when the app does not know it. */
function activitySport(activity: Element): SportId | null {
	const sport = activity.getAttribute('Sport')?.toLowerCase();
	if (sport && /^(biking|cycling|bike|ride)$/.test(sport)) return 'ride';
	if (sport && /^(running|run)$/.test(sport)) return 'run';
	return null;
}

/**
 * Decode one TCX activity into timestamped GPS segments. XML namespaces are ignored by
 * local name; missing position fixes split paths, and no coordinates or measurements
 * are fabricated.
 */
export function parseTcx(xml: string): Result<RouteDraft> {
	if (
		xml.length > FORMAT_LIMITS.inputBytes ||
		new TextEncoder().encode(xml).length > FORMAT_LIMITS.inputBytes ||
		/<!DOCTYPE|<!ENTITY/i.test(xml)
	)
		return err('TCX exceeds 256 MiB or contains unsupported XML declarations.');
	const source = xml.replace(/^\uFEFF/, '').replace(/^[ \t\r\n]+(?=<\?xml\b)/, '');
	try {
		const document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(
			source,
			'application/xml'
		);
		const root = document.documentElement;
		if (!root || root.localName !== 'TrainingCenterDatabase') return err('Invalid TCX document.');
		const containers = xmlChildren(root, 'Activities');
		if (containers.length !== 1) return err('TCX must contain exactly one activities section.');
		const activities = xmlChildren(containers[0], 'Activity');
		if (activities.length !== 1) return err('TCX must contain exactly one activity.');
		const activity = activities[0];
		const tracks = xmlChildren(activity, 'Lap').flatMap((lap) => xmlChildren(lap, 'Track'));
		if (!tracks.length) return err('TCX has no track.');

		const segments: RoutePoint[][] = [];
		let pointCount = 0;
		for (const track of tracks) {
			let segment: RoutePoint[] = [];
			for (const point of xmlChildren(track, 'Trackpoint')) {
				if (++pointCount > FORMAT_LIMITS.points)
					return err('TCX needs at most 5000000 track points.');
				const positions = xmlChildren(point, 'Position');
				if (!positions.length) {
					if (segment.length) segments.push(segment);
					segment = [];
					continue;
				}
				if (positions.length !== 1) return err('TCX has an invalid position.');
				const position = positions[0];
				const lat = xmlNumber(xmlText(position, 'LatitudeDegrees'));
				const lng = xmlNumber(xmlText(position, 'LongitudeDegrees'));
				const altitudeElements = xmlChildren(point, 'AltitudeMeters');
				const alt = altitudeElements.length ? xmlNumber(altitudeElements[0].textContent) : null;
				const at = xmlTime(xmlText(point, 'Time'));
				if (
					lat === null ||
					lng === null ||
					Math.abs(lat) > 90 ||
					Math.abs(lng) > 180 ||
					altitudeElements.length > 1 ||
					(altitudeElements.length > 0 && alt === null) ||
					at === null
				)
					return err('TCX contains an invalid coordinate, altitude or timestamp.');
				const hr = sensor(point, 'HeartRateBpm', 'Value');
				const cadence = measured(xmlChildren(point, 'Cadence')[0]);
				const watts = power(point);
				if (hr === null || cadence === null || watts === null)
					return err('TCX contains an invalid sensor measurement.');
				segment.push({
					lat,
					lng,
					alt,
					time: at,
					...(hr === undefined ? {} : { hr }),
					...(cadence === undefined ? {} : { cadence }),
					...(watts === undefined ? {} : { power: watts })
				});
			}
			if (segment.length) segments.push(segment);
		}
		if (!segments.length) return err('TCX has no GPS track points.');
		return ok({
			name: xmlText(activity, 'Name'),
			sport: activitySport(activity),
			segments
		});
	} catch (error) {
		return err(`Invalid TCX: ${error instanceof Error ? error.message : String(error)}`);
	}
}
