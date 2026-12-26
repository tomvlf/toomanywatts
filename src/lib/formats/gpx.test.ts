// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGpx, parseGpx } from './gpx';

const xml = readFileSync(new URL('__fixtures__/route.gpx', import.meta.url), 'utf8');

describe('GPX route codec (including workers without browser DOM)', () => {
	it('preserves segment breaks, measured zeroes and per-point missing values', () => {
		const result = parseGpx(xml);
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value).toEqual({
			name: 'Canal & bridge',
			sport: 'ride',
			segments: [
				[
					{ lat: 51, lng: 4, alt: 12.2, time: Date.parse('2026-01-01T10:00:00Z') },
					{ lat: 51.0001, lng: 4.0002, alt: null, time: null }
				],
				[
					{ lat: 51.0003, lng: 4.0004, alt: 0, time: Date.parse('2026-01-01T10:00:03Z') },
					{ lat: 51.0004, lng: 4.0005, alt: null, time: Date.parse('2026-01-01T10:00:04Z') }
				]
			]
		});
		expect(parseGpx(buildGpx(result.value))).toEqual(result);
	});

	it('reads heart rate, cadence and power from point extensions, namespace-agnostic', () => {
		const result = parseGpx(`<?xml version="1.0"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"
	xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"
	xmlns:gpxpx="http://www.garmin.com/xmlschemas/PowerExtension/v1">
	<trk><type>cycling</type><trkseg>
		<trkpt lat="51" lon="4"><time>2026-01-01T10:00:00Z</time><extensions>
			<power>0</power>
			<gpxtpx:TrackPointExtension><gpxtpx:hr>141</gpxtpx:hr><gpxtpx:cad>88</gpxtpx:cad></gpxtpx:TrackPointExtension>
		</extensions></trkpt>
		<trkpt lat="51.0001" lon="4.0001"><time>2026-01-01T10:00:01Z</time><extensions>
			<gpxpx:PowerInTrackpointExtension><gpxpx:PowerInWatts>251</gpxpx:PowerInWatts></gpxpx:PowerInTrackpointExtension>
			<gpxtpx:TrackPointExtension><gpxtpx:hr>-1</gpxtpx:hr><gpxtpx:cad>n/a</gpxtpx:cad></gpxtpx:TrackPointExtension>
		</extensions></trkpt>
		<trkpt lat="51.0002" lon="4.0002"><time>2026-01-01T10:00:02Z</time></trkpt>
	</trkseg></trk>
</gpx>`);
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		const at = Date.parse('2026-01-01T10:00:00Z');
		expect(result.value.segments).toEqual([
			[
				{ lat: 51, lng: 4, alt: null, time: at, power: 0, hr: 141, cadence: 88 },
				{ lat: 51.0001, lng: 4.0001, alt: null, time: at + 1000, power: 251 },
				{ lat: 51.0002, lng: 4.0002, alt: null, time: at + 2000 }
			]
		]);
	});

	it('parses route points and their timestamps, without inferring sport from a name', () => {
		const result = parseGpx(
			'<gpx><rte><name>Bike ride</name><rtept lat="0" lon="0"><time>2026-01-01T10:00:00+01:00</time></rtept><rtept lat="1" lon="1"/></rte></gpx>'
		);
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value.sport).toBeNull();
		expect(result.value.segments[0][0].time).toBe(Date.parse('2026-01-01T09:00:00Z'));
		expect(parseGpx(xml.replace('cycling', 'running'))).toMatchObject({
			ok: true,
			value: { sport: 'run' }
		});
	});

	it.each([
		'not XML',
		'<gpx><trk></gpx>',
		'<html/>',
		xml.replace('lat="51"', 'lat="91"'),
		xml.replace('lat="51"', 'lat="51junk"'),
		xml.replace('lat="51"', 'lat="0x30"'),
		xml.replace('lat="51"', 'lat=""'),
		xml.replace('<ele>12.2</ele>', '<ele>nope</ele>'),
		xml.replace('2026-01-01T10:00:00Z', '2026-01-01T10:00:00'),
		xml.replace('2026-01-01T10:00:00Z', '2026-02-31T10:00:00Z'),
		'<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///etc/passwd">]>' + xml,
		'<gpx><trk/><trk/></gpx>'
	])('returns an honest error for malformed or unsupported GPX (%#)', (input) => {
		expect(parseGpx(input).ok).toBe(false);
	});

	it('leaves out a piece of one point, which draws no line, and keeps the rest', () => {
		const lonely =
			'<trkseg><trkpt lat="52" lon="5"><time>2026-01-01T11:00:00Z</time></trkpt></trkseg>';
		const full = parseGpx(xml);
		if (!full.ok) throw new Error(full.error);
		// Before, between and after the real pieces: the points must stay with their own readings.
		expect(parseGpx(xml.replace('<trkseg>', `${lonely}<trkseg>`))).toEqual(full);
		expect(parseGpx(xml.replace('</trkseg>', `</trkseg>${lonely}`))).toEqual(full);
		expect(parseGpx(xml.replace('</trk>', `${lonely}<trkseg/></trk>`))).toEqual(full);
		// With nothing else in the file there is no path to import.
		expect(parseGpx(`<gpx><trk>${lonely}</trk></gpx>`).ok).toBe(false);
	});

	it('escapes markup in names rather than writing active XML', () => {
		const route = {
			name: '<route> & "quotes"',
			sport: null,
			segments: [
				[
					{ lat: 0, lng: 0, alt: null, time: null },
					{ lat: 1, lng: 1, alt: null, time: null }
				]
			]
		};
		const output = buildGpx(route);
		expect(output).toContain('&lt;route&gt; &amp; &quot;quotes&quot;');
		expect(parseGpx(output)).toEqual({ ok: true, value: route });
		expect(() => buildGpx({ ...route, segments: [] })).toThrow(RangeError);
		expect(() => buildGpx({ ...route, name: '\0' })).toThrow(RangeError);
	});
});
