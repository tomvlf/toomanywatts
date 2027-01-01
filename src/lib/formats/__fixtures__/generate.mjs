// SPDX-License-Identifier: Apache-2.0
// Synthetic test data only. Run with Node to regenerate the binary fixtures.
import { readFileSync, writeFileSync } from 'node:fs';
import { FitEncoder, FitBaseType as T } from 'fit-file-parser/encoder';
import { zipSync, gzipSync, strToU8 } from 'fflate';

const start = FitEncoder.toFitTimestamp(new Date('2026-01-01T10:00:00Z'));
/** @type {(number: number, baseType: number, size: number, value: number) => import('fit-file-parser/encoder').FitEncoderField} */
const f = (number, baseType, size, value) => ({ number, baseType, size, value });

/** @param {number} sport */
function activity(sport, sparse = false) {
	const encoder = new FitEncoder();
	encoder.writeMessage(0, [f(0, T.Enum, 1, 4), f(4, T.Uint32, 4, start)]);
	encoder.writeMessage(20, [
		f(253, T.Uint32, 4, start),
		f(7, T.Uint16, 2, 180),
		f(3, T.Uint8, 1, 135),
		f(4, T.Uint8, 1, 85),
		f(6, T.Uint16, 2, 7000),
		f(73, T.Uint32, 4, 8500),
		f(0, T.Sint32, 4, Math.round((51 / 180) * 2 ** 31)),
		f(1, T.Sint32, 4, Math.round((4 / 180) * 2 ** 31)),
		f(2, T.Uint16, 2, 2561),
		f(78, T.Uint32, 4, 2562)
	]);
	encoder.writeMessage(
		20,
		sparse
			? [
					f(253, T.Uint32, 4, start + 1),
					f(7, T.Uint16, 2, 65535),
					f(3, T.Uint8, 1, 255),
					f(4, T.Uint8, 1, 255),
					f(0, T.Sint32, 4, 0x7fffffff),
					f(1, T.Sint32, 4, 0x7fffffff),
					f(6, T.Uint16, 2, 65535),
					f(2, T.Uint16, 2, 65535)
				]
			: [f(253, T.Uint32, 4, start + 1), f(7, T.Uint16, 2, 0)]
	);
	encoder.writeMessage(19, [f(2, T.Uint32, 4, start), f(253, T.Uint32, 4, start + 1)]);
	encoder.writeMessage(18, [
		f(2, T.Uint32, 4, start),
		f(253, T.Uint32, 4, start + 1),
		f(5, T.Enum, 1, sport)
	]);
	return encoder.close();
}

function poolSwim() {
	const encoder = new FitEncoder();
	encoder.writeMessage(0, [f(0, T.Enum, 1, 4), f(4, T.Uint32, 4, start)]);
	const lengths = [
		{ at: 0, seconds: 50, active: true, speed: 2000, strokes: 20 },
		{ at: 50, seconds: 50, active: true, speed: 2000, strokes: 20 },
		{ at: 100, seconds: 30, active: false, speed: 0, strokes: 0 },
		{ at: 130, seconds: 100, active: true, speed: 1000, strokes: 40 }
	];
	for (const length of lengths) {
		encoder.writeMessage(101, [
			f(2, T.Uint32, 4, start + length.at),
			f(253, T.Uint32, 4, start + length.at + length.seconds),
			f(3, T.Uint32, 4, length.seconds * 1000),
			f(5, T.Uint16, 2, length.strokes),
			f(6, T.Uint16, 2, length.speed),
			f(12, T.Enum, 1, length.active ? 1 : 0)
		]);
	}
	encoder.writeMessage(18, [
		f(2, T.Uint32, 4, start),
		f(253, T.Uint32, 4, start + 230),
		f(5, T.Enum, 1, 5),
		f(6, T.Enum, 1, 17),
		f(7, T.Uint32, 4, 230000),
		f(9, T.Uint32, 4, 30000),
		f(44, T.Uint16, 2, 10000)
	]);
	return encoder.close();
}

function sessionSwim() {
	const encoder = new FitEncoder();
	encoder.writeMessage(0, [f(0, T.Enum, 1, 4), f(4, T.Uint32, 4, start)]);
	encoder.writeMessage(18, [
		f(2, T.Uint32, 4, start),
		f(253, T.Uint32, 4, start + 600),
		f(5, T.Enum, 1, 5),
		f(6, T.Enum, 1, 17),
		f(7, T.Uint32, 4, 600000),
		f(9, T.Uint32, 4, 100000),
		f(44, T.Uint16, 2, 2500)
	]);
	return encoder.close();
}

function openWaterSwim() {
	const encoder = new FitEncoder();
	encoder.writeMessage(0, [f(0, T.Enum, 1, 4), f(4, T.Uint32, 4, start)]);
	for (let second = 0; second < 4; second++) {
		encoder.writeMessage(20, [
			f(253, T.Uint32, 4, start + second),
			f(73, T.Uint32, 4, 1500),
			f(0, T.Sint32, 4, Math.round((51 / 180) * 2 ** 31)),
			f(1, T.Sint32, 4, Math.round((4 / 180) * 2 ** 31))
		]);
	}
	encoder.writeMessage(18, [
		f(2, T.Uint32, 4, start),
		f(253, T.Uint32, 4, start + 3),
		f(5, T.Enum, 1, 5),
		f(6, T.Enum, 1, 18),
		f(7, T.Uint32, 4, 3000),
		f(9, T.Uint32, 4, 600)
	]);
	return encoder.close();
}

/** @type {[string, Uint8Array][]} */
const fixtures = [
	['ride.fit', activity(2)],
	['run.fit', activity(1)],
	['missing.fit', activity(2, true)],
	['unknown-sport.fit', activity(0)],
	['pool-swim.fit', poolSwim()],
	['session-swim.fit', sessionSwim()],
	['open-water-swim.fit', openWaterSwim()]
];
for (const [name, bytes] of fixtures) {
	writeFileSync(new URL(name, import.meta.url), bytes);
}
/** @type {import('fflate').ZipOptions} */
const options = { level: 6, mtime: new Date('2000-01-01T00:00:00Z') };
writeFileSync(
	new URL('files.zip', import.meta.url),
	zipSync({
		'route.gpx': [readFileSync(new URL('route.gpx', import.meta.url)), options],
		'notes.txt': [strToU8('Synthetic fixture, not athlete data.\n'), options]
	})
);
writeFileSync(
	new URL('strava.zip', import.meta.url),
	zipSync({
		'activities.csv': [
			strToU8('Activity ID,Activity Type,Filename\n42,Ride,activities/42.fit\n'),
			options
		],
		'activities/42.fit': [activity(2), options]
	})
);
/** A Strava bulk export: the activities.csv manifest plus per-activity files. */
const RUN_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="StravaSummit" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Long run</name><type>running</type><trkseg>
    <trkpt lat="51" lon="4"><ele>12.2</ele><time>2026-01-02T08:00:00Z</time></trkpt>
    <trkpt lat="51.0001" lon="4.0002"><ele>12.4</ele><time>2026-01-02T08:00:01Z</time></trkpt>
    <trkpt lat="51.0002" lon="4.0004"><ele>12.6</ele><time>2026-01-02T08:00:02Z</time></trkpt>
  </trkseg></trk>
</gpx>
`;
writeFileSync(
	new URL('strava-export.zip', import.meta.url),
	zipSync({
		'activities.csv': [
			strToU8(
				'"Activity ID","Activity Date","Activity Name","Activity Type","Filename"\n' +
					'"101","Sep 4, 2024, 3:45:12 PM","Morning Ride","Ride","activities/101.fit.gz"\n' +
					'"102","Oct 1, 2024, 8:00:00 AM","Long run","Run","activities/102.gpx"\n' +
					'"103","Oct 2, 2024, 6:00:00 AM","Pool swim","Swim","activities/103.fit.gz"\n' +
					'"104","Oct 3, 2024, 6:00:00 AM","Hike","Hike",""\n'
			),
			options
		],
		'activities/101.fit.gz': [gzipSync(activity(2)), options],
		'activities/102.gpx': [strToU8(RUN_GPX), options],
		// The machine file and the manifest both identify this as a swim.
		'activities/103.fit.gz': [gzipSync(activity(5)), options]
	})
);
/** A Dutch Strava export: localized headers, dates and activity-type labels. The GPX
 * carries no sport of its own, so the localized Hardlopen label must map to run. */
const NL_RUN_GPX = RUN_GPX.replace('<name>Long run</name>', '<name>Lange loop</name>').replace(
	'<type>running</type>',
	''
);
writeFileSync(
	new URL('strava-export-nl.zip', import.meta.url),
	zipSync({
		'activities.csv': [
			strToU8(
				'"Activiteits-ID","Datum van activiteit","Naam activiteit","Activiteitstype","Bestandsnaam"\n' +
					'"101","4 september 2024, 15:45:12","Ochtendrit","Fietsrit","activities/101.fit.gz"\n' +
					'"102","1 oktober 2024, 08:00:00","Lange loop","Hardlopen","activities/102.gpx"\n' +
					'"103","2 oktober 2024, 06:00:00","Wandeling","Wandelen","activities/103.fit.gz"\n' +
					'"104","3 oktober 2024, 06:00:00","Bergwandeling","Bergwandelen",""\n'
			),
			options
		],
		'activities/101.fit.gz': [gzipSync(activity(2)), options],
		'activities/102.gpx': [strToU8(NL_RUN_GPX), options],
		'activities/103.fit.gz': [gzipSync(activity(0)), options]
	})
);
