// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads and writes GPX, the common file for routes and GPS tracks.
 */

import { gpxGen } from '@tmcw/togeojson';
import { DOMParser, onErrorStopParsing, type Element } from '@xmldom/xmldom';
import type { SportId } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { FORMAT_LIMITS } from './limits';
import { xmlChildren, xmlNumber, xmlText, xmlTime } from './xml';

/** One GPS point: degrees, metres and Unix milliseconds; altitude and time null when absent. */
export interface RoutePoint {
	/** Latitude in degrees. */
	lat: number;
	/** Longitude in degrees. */
	lng: number;
	/** Height in metres. */
	alt: number | null;
	/** Unix milliseconds. */
	time: number | null;
	/** Sensor readings from the point's extensions; present only when the file measured them. */
	hr?: number;
	/** Turns of the pedals, or steps, per minute. */
	cadence?: number;
	/** Watts. */
	power?: number;
}

/** Separate segments must not be joined across an unrecorded gap. */
export interface RouteDraft {
	/** The name in the file, if it has one. */
	name: string | null;
	/** The sport, if the file names one the app knows. */
	sport: SportId | null;
	/** The pieces of the path. Between two pieces nothing was recorded. */
	segments: RoutePoint[][];
}

/** The parts of an element that have this name. */
function children(element: Element, name: string): Element[] {
	return xmlChildren(element, name);
}

/** The text inside the part with this name, or null. */
function text(element: Element, name: string): string | null {
	return xmlText(element, name);
}

/** A text as a number, or null when it is not one. */
function number(value: string | null): number | null {
	return xmlNumber(value);
}

/**
 * Sensor extension elements by local name, namespace-agnostic: Garmin TrackPointExtension
 * (`hr`, `cad`), the bare `power` Strava and many head units write, and Garmin's
 * `PowerInWatts`. A reading that is not a finite non-negative number is not a measurement.
 */
const SENSOR_NAMES: Readonly<Record<string, 'hr' | 'cadence' | 'power'>> = {
	hr: 'hr',
	heartrate: 'hr',
	cad: 'cadence',
	cadence: 'cadence',
	power: 'power',
	powerinwatts: 'power',
	watts: 'power'
};

/** The heart rate, cadence and power stored with a point, wherever the device put them. */
function sensors(point: Element): Pick<RoutePoint, 'hr' | 'cadence' | 'power'> {
	const found: { hr?: number; cadence?: number; power?: number } = {};
	/** Looks through an element and everything in it for sensor values. */
	const visit = (element: Element) => {
		for (const child of Array.from(element.childNodes)) {
			if (child.nodeType !== 1) continue;
			const node = child as Element;
			const field = SENSOR_NAMES[(node.localName ?? '').toLowerCase()];
			if (field) {
				const value = number(node.textContent?.trim() ?? null);
				if (value !== null && value >= 0 && found[field] === undefined) found[field] = value;
			} else visit(node);
		}
	};
	for (const extensions of children(point, 'extensions')) visit(extensions);
	return found;
}

/** A text as a moment in Unix milliseconds, or null when it is not one. */
function time(value: string | null): number | null {
	return xmlTime(value);
}

/**
 * Read a GPX file with exactly one track or route into a RouteDraft: points per segment,
 * the name, and the sport when the file's `<type>` names cycling or running. The outdoor
 * context's GPX codec worker and the Strava import both call this. Every point is checked
 * before conversion, and a file whose lines the converter would shorten is refused, so an import
 * never silently drops part of a line. A piece of a single point is no line
 * and is left out. DOCTYPE and ENTITY declarations are refused outright (no XML
 * entity tricks).
 */
export function parseGpx(xml: string): Result<RouteDraft> {
	if (
		xml.length > FORMAT_LIMITS.inputBytes ||
		new TextEncoder().encode(xml).length > FORMAT_LIMITS.inputBytes ||
		/<!DOCTYPE|<!ENTITY/i.test(xml)
	)
		return err('GPX exceeds 256 MiB or contains unsupported XML declarations.');
	try {
		const document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(
			xml,
			'application/xml'
		);
		const root = document.documentElement;
		if (!root || root.localName !== 'gpx') return err('Invalid GPX document.');
		const paths = [...children(root, 'trk'), ...children(root, 'rte')];
		if (paths.length !== 1) return err('GPX must contain exactly one track or route.');
		const path = paths[0];
		const sourceSegments = path.localName === 'trk' ? children(path, 'trkseg') : [path];
		const sourcePoints = sourceSegments
			.map((segment) => children(segment, path.localName === 'trk' ? 'trkpt' : 'rtept'))
			// One point draws no line; the converter leaves such a piece out as well.
			.filter((segment) => segment.length >= 2);
		const count = sourcePoints.reduce((sum, segment) => sum + segment.length, 0);
		if (!count || count > FORMAT_LIMITS.points)
			return err('GPX needs at least two points in a row and at most 5000000 points.');
		for (const segment of sourcePoints) {
			for (const point of segment) {
				const lat = number(point.getAttribute('lat'));
				const lng = number(point.getAttribute('lon'));
				if (
					lat === null ||
					lng === null ||
					Math.abs(lat) > 90 ||
					Math.abs(lng) > 180 ||
					(children(point, 'ele').length > 0 && number(text(point, 'ele')) === null) ||
					(children(point, 'time').length > 0 && time(text(point, 'time')) === null)
				)
					return err('GPX contains an invalid coordinate, altitude or timestamp.');
			}
		}
		let segments: RoutePoint[][] | undefined;
		for (const feature of gpxGen(document)) {
			if (feature.geometry?.type !== 'LineString' && feature.geometry?.type !== 'MultiLineString')
				continue;
			if (segments) return err('GPX contains more than one path.');
			const coordinates =
				feature.geometry.type === 'LineString'
					? [feature.geometry.coordinates]
					: feature.geometry.coordinates;
			if (
				coordinates.length !== sourcePoints.length ||
				coordinates.some((segment, i) => segment.length !== sourcePoints[i].length)
			)
				return err('GPX conversion would drop track points.');
			segments = coordinates.map((segment, i) =>
				segment.map((position, j) => ({
					lat: position[1],
					lng: position[0],
					alt: position[2] ?? null,
					time: time(text(sourcePoints[i][j], 'time')),
					...sensors(sourcePoints[i][j])
				}))
			);
		}
		if (!segments) return err('GPX has no supported path.');
		const type = text(path, 'type')?.toLowerCase();
		return ok({
			name: text(path, 'name') ?? text(children(root, 'metadata')[0] ?? root, 'name'),
			sport:
				type && /^(cycling|biking|bike|ride)$/.test(type)
					? 'ride'
					: type && /^(running|run)$/.test(type)
						? 'run'
						: type && /^(swimming|swim|openwater|open-water|open_water)$/.test(type)
							? 'swim'
							: type && /^(rowing|row)$/.test(type)
								? 'row'
								: null,
			segments
		});
	} catch (error) {
		return err(`Invalid GPX: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** Make text safe to put in an XML file, and refuse signs that XML does not allow. */
function escapeXml(value: string): string {
	for (const char of value) {
		const code = char.codePointAt(0)!;
		if (
			![9, 10, 13].includes(code) &&
			!(code >= 32 && code <= 0xd7ff) &&
			!(code >= 0xe000 && code <= 0xfffd) &&
			!(code >= 0x10000 && code <= 0x10ffff)
		)
			throw new RangeError('GPX text contains unsupported XML characters.');
	}
	return value.replace(/[&<>"']/g, (char) => {
		return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]!;
	});
}

/** Builders require valid typed input and throw RangeError on values XML cannot represent. */
export function buildGpx(route: RouteDraft): string {
	const parts = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<gpx version="1.1" creator="Too Many Watts" xmlns="http://www.topografix.com/GPX/1/1"><trk>'
	];
	if (route.name !== null) parts.push(`<name>${escapeXml(route.name)}</name>`);
	if (route.sport !== null) parts.push(`<type>${escapeXml(route.sport)}</type>`);
	if (
		!route.segments.length ||
		route.segments.some((segment) => segment.length < 2) ||
		route.segments.reduce((count, segment) => count + segment.length, 0) > FORMAT_LIMITS.points
	)
		throw new RangeError('GPX needs 2 to 5000000 points in nonempty segments.');
	for (const segment of route.segments) {
		parts.push('<trkseg>');
		for (const point of segment) {
			if (
				!Number.isFinite(point.lat) ||
				!Number.isFinite(point.lng) ||
				Math.abs(point.lat) > 90 ||
				Math.abs(point.lng) > 180 ||
				(point.alt !== null && !Number.isFinite(point.alt)) ||
				(point.time !== null && !Number.isFinite(new Date(point.time).getTime()))
			)
				throw new RangeError('GPX point contains an invalid coordinate, altitude or timestamp.');
			parts.push(`<trkpt lat="${point.lat}" lon="${point.lng}">`);
			if (point.alt !== null) parts.push(`<ele>${point.alt}</ele>`);
			if (point.time !== null) parts.push(`<time>${new Date(point.time).toISOString()}</time>`);
			parts.push('</trkpt>');
		}
		parts.push('</trkseg>');
	}
	parts.push('</trk></gpx>');
	const xml = parts.join('');
	if (new TextEncoder().encode(xml).length > FORMAT_LIMITS.inputBytes)
		throw new RangeError('GPX exceeds the 256 MiB limit.');
	return xml;
}
