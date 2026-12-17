// SPDX-License-Identifier: Apache-2.0
/**
 * Opt-in calibration of the named-climb matcher on the athlete's own Strava bulk export
 * (plan step NC 2.3). Skipped unless TMW_STRAVA_ARCHIVE names the export ZIP; the export
 * and any expectations derived from it stay outside the repository, because they hold
 * the athlete's ride history.
 *
 *   TMW_STRAVA_ARCHIVE=<export.zip> [TMW_STRAVA_EXPECTED=<expected.json>] \
 *     npx vitest run src/lib/contexts/analysis/domain/terrain/namedClimbs.archive
 *
 * TMW_STRAVA_EXPECTED, when set, is a hand-checked JSON list of `{ "file", "id" }` pairs:
 * the activity file inside the export and the named climb it ascends, once per ascent.
 * The matcher must then find exactly that multiset over the whole history: 100% recall
 * and no false positives.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { openStravaZip, type StravaActivityFile } from '$lib/formats/strava';
import type { TerrainPoint } from './climbs';
import { haversineMetres, pointToPolylineMetres } from './geo';
import { matchNamedClimbs, NAMED_CLIMB_MATCH, type NamedClimbGeometry } from './namedClimbs';

const archive = process.env.TMW_STRAVA_ARCHIVE;
const expectedPath = process.env.TMW_STRAVA_EXPECTED;
const packs = join(__dirname, '../../data/climbs');

/** The climbs the plan names as ridden: each must be found at least once. */
const REQUIRED = [
	'osm:muur-van-geraardsbergen',
	'osm:berendries',
	'cycletrip:mont-ventoux:from-malauc-ne'
];

/**
 * The analyzed point stream, as the import builds it: a FIT record without a position
 * and a GPX segment break both end the uninterrupted span with a null.
 */
function pointsOf(file: StravaActivityFile): (TerrainPoint | null)[] {
	const points: (TerrainPoint | null)[] = [];
	if (file.kind === 'fit') {
		for (const sample of file.activity.samples)
			points.push(
				sample.lat === null || sample.lng === null
					? null
					: { lat: sample.lat, lng: sample.lng, elevation: sample.alt }
			);
		return points;
	}
	file.route.segments.forEach((segment, index) => {
		if (index) points.push(null);
		for (const point of segment)
			points.push({ lat: point.lat, lng: point.lng, elevation: point.alt });
	});
	return points;
}

/**
 * How far a true ascent may stray from the straight checkpoint polyline: the match
 * radius plus the longest checkpoint leg, as a hairpin between two checkpoints can bulge
 * further than half the chord (Col de la Chaîne: 160 m off a 200 m leg). A ride on
 * another road strays further for longer and misses the checkpoints anyway.
 */
function deviationBound(climb: NamedClimbGeometry): number {
	let longest = 0;
	for (let i = 1; i < climb.checkpoints.length; i++)
		longest = Math.max(longest, haversineMetres(climb.checkpoints[i - 1], climb.checkpoints[i]));
	return NAMED_CLIMB_MATCH.radiusM + longest;
}

it.skipIf(!archive)(
	'finds every ascent in the athlete export and no false positives',
	{ timeout: 600_000 },
	() => {
		const catalog = new Map<string, NamedClimbGeometry>();
		for (const file of readdirSync(packs).filter((name) => /^[a-z]{2}\.json$/.test(name)))
			for (const entry of JSON.parse(
				readFileSync(join(packs, file), 'utf8')
			) as NamedClimbGeometry[])
				catalog.set(entry.id, entry);
		const opened = openStravaZip(new Uint8Array(readFileSync(archive!)));
		if (!opened.ok) throw new Error(opened.error);

		const found: string[] = [];
		const strays: string[] = [];
		for (const entry of opened.value.entries()) {
			if (!entry.ok) continue;
			const points = pointsOf(entry.file);
			for (const attempt of matchNamedClimbs(points, [...catalog.values()])) {
				const climb = catalog.get(attempt.namedClimbId)!;
				found.push(`${entry.filename} ${climb.id}`);
				if (attempt.joinedM > 0)
					console.info(`Late join ${Math.round(attempt.joinedM)} m: ${entry.filename} ${climb.id}`);
				// Independent of the matcher's own checkpoint test: every fix of the ascent stays on the climb.
				let deviation = 0;
				for (let i = attempt.startIdx; i <= attempt.endIdx; i++) {
					const point = points[i];
					if (point)
						deviation = Math.max(deviation, pointToPolylineMetres(point, climb.checkpoints));
				}
				const ratio = attempt.distanceM / climb.lengthM;
				if (
					deviation > deviationBound(climb) ||
					attempt.coverage < 1 - NAMED_CLIMB_MATCH.maxMissedShare
				)
					strays.push(
						`${entry.filename} ${climb.id}: ${Math.round(deviation)} m off, ratio ${ratio.toFixed(2)}`
					);
			}
		}
		found.sort();
		console.info(`Named-climb ascents in the export (${found.length}):\n${found.join('\n')}`);

		expect(strays).toEqual([]);
		for (const id of REQUIRED)
			expect(
				found.some((key) => key.endsWith(` ${id}`)),
				id
			).toBe(true);
		if (expectedPath) {
			const expected = (
				JSON.parse(readFileSync(expectedPath, 'utf8')) as { file: string; id: string }[]
			)
				.map(({ file, id }) => `${file} ${id}`)
				.sort();
			expect(found).toEqual(expected);
		}
	}
);
