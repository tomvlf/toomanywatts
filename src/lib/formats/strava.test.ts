// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { gzipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { registerSports, SPORTS } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';
import { decodeStravaFile, parseActivitiesCsv, readStravaZip } from './strava';
import { zipEntries } from './zip';

/** Narrow a Result to its error message; a passing result is a failed test. */
const failure = (result: Result<unknown>): string => {
	if (result.ok) throw new Error('Expected a failure.');
	return result.error;
};

const fixture = (name: string) =>
	new Uint8Array(readFileSync(new URL(`__fixtures__/${name}`, import.meta.url)));
const start = Date.parse('2026-01-01T10:00:00Z');
/** Build one bulk-export archive inline; stored entries keep the build honest and fast. */
const archive = (files: ReadonlyMap<string, Uint8Array>) => zipEntries(files);
const csv = (text: string) => strToU8(text);

describe('activities.csv manifest', () => {
	it('maps Strava activity types onto registered sports', () => {
		const result = parseActivitiesCsv(
			'"Activity ID","Activity Date","Activity Type","Filename"\n' +
				'"1","Sep 4, 2024, 3:45:12 PM","Ride","activities/1.fit.gz"\n' +
				'"2","Oct 1, 2024, 8:00:00 AM","VirtualRun","activities/2.fit.gz"\n'
		);
		expect(result).toMatchObject({
			ok: true,
			value: [
				{
					ok: true,
					filename: 'activities/1.fit.gz',
					type: 'Ride',
					date: 'Sep 4, 2024, 3:45:12 PM',
					sport: 'ride'
				},
				{ ok: true, sport: 'run', filename: 'activities/2.fit.gz' }
			]
		});
	});

	it('reports unknown types and missing files as skipped rows, never silently', () => {
		const result = parseActivitiesCsv(
			'Activity Date,Activity Type,Filename\n' +
				'"Oct 2, 2024",Swim,activities/3.fit.gz\n' +
				'"Oct 3, 2024",Hike,\n' +
				'"Oct 4, 2024",,\n'
		);
		expect(result).toMatchObject({
			ok: true,
			value: [
				{ ok: false, reason: 'Unsupported activity type: Swim' },
				{ ok: false, reason: 'No activity file in the export.' },
				{ ok: false, reason: 'No activity type.' }
			]
		});
	});

	it('maps an unregistered type once its sport is in the registry', () => {
		const registry = registerSports({
			id: 'swim',
			label: 'Swim',
			indoorControl: [],
			outdoorSensors: ['hr'],
			metrics: [],
			load: 'none',
			autoPauseSpeed: 0,
			unit: 'pace'
		});
		if (!registry.ok) throw new Error(registry.error);
		const result = parseActivitiesCsv(
			'Activity Type,Filename\nSwim,activities/3.fit.gz',
			registry.value
		);
		expect(result).toMatchObject({ ok: true, value: [{ ok: true, sport: 'swim' }] });
	});

	it('rejects manifests without the needed columns, malformed quotes and no rows alike', () => {
		expect(parseActivitiesCsv('a,b\n1,2\n')).toEqual({
			ok: false,
			error: expect.stringContaining('missing the Activity Type')
		});
		expect(parseActivitiesCsv('"Activity Type","Filename\nRide,activities/1.fit.gz\n')).toEqual({
			ok: false,
			error: expect.stringContaining('never closed')
		});
		expect(parseActivitiesCsv('"Activity Type","Filename"', SPORTS)).toEqual({
			ok: true,
			value: []
		});
	});
});

describe('single activity file', () => {
	it('decodes FIT, gunzipped FIT and GPX by file extension', () => {
		const fit = fixture('ride.fit');
		expect(decodeStravaFile('morning_ride.fit', fit)).toMatchObject({
			ok: true,
			value: { kind: 'fit', activity: { sport: 'ride', startedAt: start } }
		});
		expect(decodeStravaFile('activities/101.fit.gz', gzipSync(fit))).toMatchObject({
			ok: true,
			value: { kind: 'fit', activity: { sport: 'ride' } }
		});
		const gpx = strToU8(
			'<gpx><trk><name>Loop</name><trkseg>' +
				'<trkpt lat="51" lon="4"><time>2026-01-02T08:00:00Z</time></trkpt>' +
				'<trkpt lat="51.0001" lon="4.0002"/></trkseg></trk></gpx>'
		);
		expect(decodeStravaFile('activities/102.gpx', gpx)).toMatchObject({
			ok: true,
			value: { kind: 'gpx', route: { name: 'Loop', sport: null } }
		});
	});

	it('reports corrupt or unsupported files instead of inventing data', () => {
		expect(decodeStravaFile('broken.fit.gz', gzipSync(strToU8('not a fit file'))).ok).toBe(false);
		expect(decodeStravaFile('empty.gz', new Uint8Array()).ok).toBe(false);
		expect(failure(decodeStravaFile('route.tcx', strToU8('<xml/>')))).toContain('Unsupported');
	});
});

describe('Strava bulk export archive', () => {
	it('reads the manifest and decodes each mapped activity file', () => {
		const result = readStravaZip(fixture('strava-export.zip'));
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value).toHaveLength(4);
		const [ride, run, swim, hike] = result.value;
		expect(ride).toMatchObject({
			ok: true,
			filename: 'activities/101.fit.gz',
			sport: 'ride',
			date: 'Sep 4, 2024, 3:45:12 PM',
			file: { kind: 'fit', activity: { startedAt: start } }
		});
		if (!ride.ok || ride.file.kind !== 'fit') throw new Error('The ride entry was not decoded.');
		expect(ride.file.activity.samples[0]).toMatchObject({
			at: start,
			power: 180,
			hr: 135,
			speed: 8.5
		});
		expect(run).toMatchObject({
			ok: true,
			filename: 'activities/102.gpx',
			sport: 'run',
			file: { kind: 'gpx', route: { name: 'Long run', sport: 'run' } }
		});
		if (!run.ok || run.file.kind !== 'gpx') throw new Error('The run entry was not decoded.');
		expect(run.file.route.segments).toHaveLength(1);
		expect(run.file.route.segments[0][0]).toEqual({
			lat: 51,
			lng: 4,
			alt: 12.2,
			time: Date.parse('2026-01-02T08:00:00Z')
		});
		expect(swim).toMatchObject({
			ok: false,
			kind: 'skipped',
			reason: 'Unsupported activity type: Swim'
		});
		expect(hike).toMatchObject({
			ok: false,
			kind: 'skipped',
			reason: 'No activity file in the export.'
		});
	});

	it('reports corrupt activities without failing the rest of the import', () => {
		const gpx =
			'<gpx><trk><trkseg>' +
			'<trkpt lat="51" lon="4"><time>2026-01-02T08:00:00Z</time></trkpt>' +
			'<trkpt lat="51.0001" lon="4.0002"/></trkseg></trk></gpx>';
		const result = readStravaZip(
			archive(
				new Map<string, Uint8Array>([
					[
						'activities.csv',
						csv('Activity Type,Filename\nRide,activities/9.fit.gz\nRun,activities/10.gpx\n')
					],
					['activities/9.fit.gz', gzipSync(strToU8('corrupt fit bytes'))],
					['activities/10.gpx', strToU8(gpx)]
				])
			)
		);
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value[0]).toEqual({
			ok: false,
			kind: 'failed',
			filename: 'activities/9.fit.gz',
			reason: expect.stringContaining('Invalid FIT')
		});
		expect(result.value[1]).toMatchObject({ ok: true, sport: 'run' });
		// A manifest row without its archive entry is a reported failure, not a lost activity.
		const missing = readStravaZip(
			archive(
				new Map([['activities.csv', csv('Activity Type,Filename\nRide,activities/gone.fit.gz\n')]])
			)
		);
		expect(missing).toMatchObject({
			ok: true,
			value: [
				{
					ok: false,
					kind: 'failed',
					reason: 'No activities/gone.fit.gz in the archive.'
				}
			]
		});
	});

	it('rejects corrupt archives and manifests honestly', () => {
		const damaged = fixture('strava-export.zip').slice(0, 100);
		expect(readStravaZip(damaged).ok).toBe(false);
		const noManifest = readStravaZip(archive(new Map([['notes.txt', strToU8('no manifest')]])));
		expect(failure(noManifest)).toContain('no activities.csv');
		const binaryCsv = readStravaZip(
			archive(
				new Map<string, Uint8Array>([['activities.csv', new Uint8Array([0xff, 0xfe, 0x00, 0x81])]])
			)
		);
		expect(failure(binaryCsv)).toContain('not UTF-8');
		const noFilenameColumn = readStravaZip(
			archive(new Map([['activities.csv', csv('Activity Type\nRide\n')]]))
		);
		expect(failure(noFilenameColumn)).toContain('missing the Activity Type or Filename');
	});
});
