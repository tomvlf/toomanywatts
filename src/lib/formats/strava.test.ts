// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { gzipSync, strFromU8, strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { registerSports, SPORTS } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';
import {
	decodeStravaFile,
	MAX_NAME_LENGTH,
	openStravaZip,
	parseActivitiesCsv,
	readStravaZip
} from './strava';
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
const tcx = strToU8(
	'\n\n<?xml version="1.0"?>' +
		'<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" ' +
		'xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">' +
		'<Activities><Activity Sport="Biking"><Lap><Track>' +
		'<Trackpoint><Time>2026-01-02T08:00:00Z</Time><Position><LatitudeDegrees>51</LatitudeDegrees>' +
		'<LongitudeDegrees>4</LongitudeDegrees></Position><AltitudeMeters>100</AltitudeMeters>' +
		'<HeartRateBpm><Value>120</Value></HeartRateBpm><Cadence>80</Cadence>' +
		'<Extensions><ns3:TPX><ns3:Watts>200</ns3:Watts></ns3:TPX></Extensions></Trackpoint>' +
		'<Trackpoint><Time>2026-01-02T08:00:01Z</Time><Position><LatitudeDegrees>51.001</LatitudeDegrees>' +
		'<LongitudeDegrees>4</LongitudeDegrees></Position><AltitudeMeters>106</AltitudeMeters>' +
		'</Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>'
);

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

	it('keeps the activity title, null when the cell is empty, cut when too long', () => {
		const long = 'x'.repeat(MAX_NAME_LENGTH + 10);
		const result = parseActivitiesCsv(
			'"Activity ID","Activity Date","Activity Name","Activity Type","Filename"\n' +
				'"1","Sep 4, 2024, 3:45:12 PM","Toertje van West-Vlaanderen","Ride","activities/1.fit.gz"\n' +
				'"2","Sep 5, 2024, 3:45:12 PM","","Ride","activities/2.fit.gz"\n' +
				`"3","Sep 6, 2024, 3:45:12 PM","${long}","Ride","activities/3.fit.gz"\n`
		);
		expect(result.ok && result.value.map((row) => row.ok && row.name)).toEqual([
			'Toertje van West-Vlaanderen',
			null,
			'x'.repeat(MAX_NAME_LENGTH)
		]);
	});

	it('reads the kind of ride or run from the localized type, none for a plain one', () => {
		const result = parseActivitiesCsv(
			'Activity Date,Activity Type,Filename\n' +
				'"Sep 4, 2024",Mountain Bike Ride,activities/1.fit.gz\n' +
				'"Sep 5, 2024",Virtuele fietsrit,activities/2.fit.gz\n' +
				'"Sep 6, 2024",Ride,activities/3.fit.gz\n' +
				'"Sep 7, 2024",Trail Run,activities/4.fit.gz\n'
		);
		expect(result.ok && result.value.map((row) => row.ok && row.kind)).toEqual([
			'mtb',
			'indoor',
			null,
			'trail'
		]);
	});

	it.each([
		// Names on Strava's own help page about sport types, in English, French and Italian.
		['E-Bike Ride', 'ride', 'ebike'],
		['E-Mountain Bike Ride', 'ride', 'ebike'],
		['Trail Run', 'run', 'trail'],
		['Course à pied', 'run', null],
		['Trail', 'run', 'trail'],
		['Sortie à vélo', 'ride', null],
		['Cyclisme', 'ride', null],
		['VTT', 'ride', 'mtb'],
		['Gravel', 'ride', 'gravel'],
		['Corsa', 'run', null],
		['Trail running', 'run', 'trail'],
		['Ciclismo', 'ride', null],
		['Mountain biking', 'ride', 'mtb'],
		['Gravel biking', 'ride', 'gravel']
	])('knows the activity type "%s"', (type, sport, kind) => {
		const result = parseActivitiesCsv(`Activity Type,Filename\n${type},activities/1.gpx\n`);
		expect(result).toMatchObject({ ok: true, value: [{ ok: true, sport, kind }] });
	});

	it('finds the title column of a Dutch export', () => {
		const result = parseActivitiesCsv(
			'Activiteits-ID,Datum van activiteit,Naam activiteit,Activiteitstype,Bestandsnaam\n' +
				'1,"4 sep 2024, 15:45:12",Zone 2,Fietsrit,activities/1.fit.gz\n'
		);
		expect(result).toMatchObject({ ok: true, value: [{ name: 'Zone 2', sport: 'ride' }] });
	});

	it('keeps unmapped types as file-deferred rows and skips only missing files', () => {
		const result = parseActivitiesCsv(
			'Activity Date,Activity Type,Filename\n' +
				'"Oct 2, 2024",Curling,activities/3.fit.gz\n' +
				'"Oct 3, 2024",Hike,\n' +
				'"Oct 4, 2024",,activities/5.fit.gz\n'
		);
		expect(result).toMatchObject({
			ok: true,
			value: [
				{ ok: true, filename: 'activities/3.fit.gz', type: 'Curling', sport: null },
				{ ok: false, reason: 'No activity file in the export.' },
				// Without any type the file's own metadata must decide the sport.
				{ ok: true, filename: 'activities/5.fit.gz', type: null, sport: null }
			]
		});
	});

	it('maps localized headers and activity types onto the built-in sports', () => {
		const result = parseActivitiesCsv(
			'"Activiteits-ID","Datum van activiteit","Activiteitstype","Bestandsnaam"\n' +
				'"1","4 september 2024, 15:45:12","Fietsrit","activities/1.fit.gz"\n' +
				'"2","1 oktober 2024, 08:00:00","Hardlopen","activities/2.gpx"\n' +
				'"3","2 oktober 2024, 06:00:00","Wandelen","activities/3.fit.gz"\n'
		);
		expect(result).toMatchObject({
			ok: true,
			value: [
				{
					ok: true,
					filename: 'activities/1.fit.gz',
					type: 'Fietsrit',
					date: '4 september 2024, 15:45:12',
					sport: 'ride'
				},
				{ ok: true, type: 'Hardlopen', sport: 'run' },
				// Walk stays unmapped: the file decides, or the activity is skipped.
				{ ok: true, type: 'Wandelen', sport: null }
			]
		});
	});

	it('resolves unknown-locale columns by value shape and the fixed GDPR layout', () => {
		// Headers in an unlisted language: the file column is recognized by its paths alone.
		const probed = parseActivitiesCsv(
			'Typ,Plik\nRide,activities/9.fit.gz\nRun,activities/10.gpx\n'
		);
		expect(probed).toMatchObject({
			ok: true,
			value: [
				{ ok: true, filename: 'activities/9.fit.gz', type: null, sport: null },
				{ ok: true, filename: 'activities/10.gpx' }
			]
		});
		// The wide GDPR generation keeps one column order in every language: type at 3.
		const header = Array.from({ length: 61 }, (_, index) => `Kolumna ${index + 1}`);
		const row = Array.from({ length: 61 }, (_, index) =>
			index === 1
				? '"4 września 2024, 15:45:12"'
				: index === 3
					? 'Jazda rowerem'
					: index === 12
						? 'activities/9.fit.gz'
						: ''
		);
		const wide = parseActivitiesCsv([header.join(','), row.join(',')].join('\n'));
		expect(wide).toMatchObject({
			ok: true,
			value: [{ ok: true, filename: 'activities/9.fit.gz', type: 'Jazda rowerem', sport: null }]
		});
	});

	it('normalizes localized swim names and keeps their pool or open-water kind', () => {
		const result = parseActivitiesCsv(
			'Activity Type,Filename\n' +
				'Natación,activities/1.fit.gz\n' +
				'Natação,activities/2.fit.gz\n' +
				'Nage en eau libre,activities/3.fit.gz\n' +
				'Openwaterzwemmen,activities/4.fit.gz\n' +
				'Pool Swim,activities/5.fit.gz'
		);
		expect(result).toMatchObject({
			ok: true,
			value: [
				{ ok: true, sport: 'swim', kind: null },
				{ ok: true, sport: 'swim', kind: null },
				{ ok: true, sport: 'swim', kind: 'open-water' },
				{ ok: true, sport: 'swim', kind: 'open-water' },
				{ ok: true, sport: 'swim', kind: 'pool' }
			]
		});
	});

	it('normalizes localized rowing names, and knows the machine from the boat', () => {
		const types = ['Rowing', 'Virtual Row', 'Roeien', 'Aviron', 'Rudern', 'Canottaggio', 'Remo'];
		const result = parseActivitiesCsv(
			['Activity Type,Filename', ...types.map((type, i) => `${type},activities/${i}.fit.gz`)].join(
				'\n'
			)
		);
		expect(result).toMatchObject({
			ok: true,
			value: types.map((_, i) => ({ ok: true, sport: 'row', kind: i === 1 ? 'indoor' : null }))
		});
	});

	it('maps an unregistered type once its sport is in the registry', () => {
		const registry = registerSports({
			id: 'curling',
			label: 'Curling',
			indoorControl: [],
			outdoorSensors: ['hr'],
			metrics: [],
			load: 'none',
			autoPauseSpeed: 0,
			unit: 'pace'
		});
		if (!registry.ok) throw new Error(registry.error);
		const result = parseActivitiesCsv(
			'Activity Type,Filename\nCurling,activities/3.fit.gz',
			registry.value
		);
		expect(result).toMatchObject({ ok: true, value: [{ ok: true, sport: 'curling' }] });
	});

	it('rejects manifests without a recognizable file column, malformed quotes and no rows alike', () => {
		expect(parseActivitiesCsv('a,b\n1,2\n')).toEqual({
			ok: false,
			error: expect.stringContaining('no recognizable Filename column')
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
		expect(decodeStravaFile('activities/103.gpx.gz', gzipSync(gpx))).toMatchObject({
			ok: true,
			value: { kind: 'gpx', route: { name: 'Loop', sport: null } }
		});
		expect(decodeStravaFile('activities/104.tcx.gz', gzipSync(tcx))).toMatchObject({
			ok: true,
			value: {
				kind: 'tcx',
				route: {
					sport: 'ride',
					segments: [
						[
							{
								lat: 51,
								lng: 4,
								alt: 100,
								time: Date.parse('2026-01-02T08:00:00Z'),
								hr: 120,
								cadence: 80,
								power: 200
							},
							{
								lat: 51.001,
								lng: 4,
								alt: 106,
								time: Date.parse('2026-01-02T08:00:01Z')
							}
						]
					]
				}
			}
		});
	});

	it('keeps a TCX ride whose sensor wrote a value that cannot be real', () => {
		const odd = strFromU8(tcx)
			.replace('<Value>120</Value>', '<Value>-1</Value>')
			.replace('<Cadence>80</Cadence>', '<Cadence>n/a</Cadence>');
		const result = decodeStravaFile('activities/104.tcx', strToU8(odd));
		if (!result.ok || result.value.kind !== 'tcx') throw new Error('The TCX was refused.');
		const [first] = result.value.route.segments[0];
		// The two odd readings count as not measured; the watts beside them stay.
		expect(first.hr ?? null).toBeNull();
		expect(first.cadence ?? null).toBeNull();
		expect(first.power).toBe(200);
	});

	it('reports corrupt or unsupported files instead of inventing data', () => {
		expect(decodeStravaFile('broken.fit.gz', gzipSync(strToU8('not a fit file'))).ok).toBe(false);
		expect(decodeStravaFile('empty.gz', new Uint8Array()).ok).toBe(false);
		expect(failure(decodeStravaFile('route.tcx', strToU8('<xml/>')))).toContain('Invalid TCX');
	});
});

describe('Strava bulk export archive', () => {
	it('decodes compressed TCX activities through the bulk archive importer', () => {
		const result = readStravaZip(
			archive(
				new Map([
					['activities.csv', csv('Activity Type,Filename\nRun,activities/9.tcx.gz\n')],
					['activities/9.tcx.gz', gzipSync(tcx)]
				])
			)
		);
		expect(result).toMatchObject({
			ok: true,
			value: [{ ok: true, sport: 'ride', file: { kind: 'tcx' } }]
		});
	});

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
			ok: true,
			sport: 'swim',
			file: { kind: 'fit', activity: { sport: 'swim' } }
		});
		expect(hike).toMatchObject({
			ok: false,
			kind: 'skipped',
			reason: 'No activity file in the export.'
		});
	});

	it('reads a localized Dutch export end to end', () => {
		const result = readStravaZip(fixture('strava-export-nl.zip'));
		expect(result.ok).toBe(true);
		if (!result.ok) throw new Error(result.error);
		expect(result.value).toHaveLength(4);
		const [rit, loop, wandeling, bergwandeling] = result.value;
		expect(rit).toMatchObject({
			ok: true,
			type: 'Fietsrit',
			date: '4 september 2024, 15:45:12',
			sport: 'ride'
		});
		// The Dutch GPX carries no sport of its own, so the localized label maps to run.
		expect(loop).toMatchObject({ ok: true, type: 'Hardlopen', sport: 'run' });
		expect(wandeling).toMatchObject({
			ok: false,
			kind: 'skipped',
			reason: 'Unsupported activity type: Wandelen'
		});
		expect(bergwandeling).toMatchObject({
			ok: false,
			kind: 'skipped',
			reason: 'No activity file in the export.'
		});
	});

	it('reports progress once per manifest row, skipped and failed rows included', () => {
		const calls: [number, number][] = [];
		const result = readStravaZip(fixture('strava-export.zip'), undefined, (done, total) =>
			calls.push([done, total])
		);
		expect(result.ok).toBe(true);
		expect(calls).toEqual([
			[0, 4],
			[1, 4],
			[2, 4],
			[3, 4],
			[4, 4]
		]);
	});

	it('reports no progress when the archive or manifest is rejected', () => {
		const calls: unknown[] = [];
		readStravaZip(new Uint8Array([1, 2, 3]), undefined, (...call) => calls.push(call));
		readStravaZip(archive(new Map([['notes.txt', csv('hi')]])), undefined, (...call) =>
			calls.push(call)
		);
		expect(calls).toEqual([]);
	});

	it('lets the machine activity file win over the localized manifest', () => {
		const result = readStravaZip(
			archive(
				new Map<string, Uint8Array>([
					['activities.csv', csv('Activity Type,Filename\nRide,activities/9.fit.gz\n')],
					['activities/9.fit.gz', gzipSync(fixture('run.fit'))]
				])
			)
		);
		// The FIT session classifies the activity; the manifest label is only a fallback.
		expect(result).toMatchObject({
			ok: true,
			value: [{ ok: true, type: 'Ride', sport: 'run' }]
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

	it('opens an export lazily: unlisted files are never read, rows decode one at a time', () => {
		const gpx =
			'<gpx><trk><trkseg>' +
			'<trkpt lat="51" lon="4"><time>2026-01-02T08:00:00Z</time></trkpt>' +
			'<trkpt lat="51.0001" lon="4.0002"><time>2026-01-02T08:00:01Z</time></trkpt>' +
			'</trkseg></trk></gpx>';
		const bytes = zipSync({
			'activities.csv': [
				csv('Activity Type,Filename\nRide,activities/1.gpx\nRun,activities/2.gpx\n'),
				{ level: 0 }
			],
			'activities/1.gpx': [strToU8(gpx.replace('<gpx>', '<gpx><!--BROKEN-->')), { level: 0 }],
			'activities/2.gpx': [strToU8(gpx), { level: 0 }],
			'media/photo.jpg': [strToU8('PHOTO-BYTES'), { level: 0 }]
		});
		// Damage the stored bytes of one activity and of the photo the manifest never names.
		const text = strFromU8(bytes, true);
		bytes[text.indexOf('BROKEN')] ^= 1;
		bytes[text.indexOf('PHOTO-BYTES')] ^= 1;
		const opened = openStravaZip(bytes);
		if (!opened.ok) throw new Error(opened.error);
		expect(opened.value.total).toBe(2);
		const rows = opened.value.entries();
		expect(rows.next().value).toEqual({
			ok: false,
			kind: 'failed',
			filename: 'activities/1.gpx',
			reason: expect.stringContaining('checksum mismatch')
		});
		expect(rows.next().value).toMatchObject({ ok: true, filename: 'activities/2.gpx' });
		expect(rows.next().done).toBe(true);
		// The eager reader keeps the same per-row honesty and ignores the photo too.
		expect(readStravaZip(bytes)).toMatchObject({ ok: true, value: [{ ok: false }, { ok: true }] });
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
		expect(failure(noFilenameColumn)).toContain('no recognizable Filename column');
	});
});
