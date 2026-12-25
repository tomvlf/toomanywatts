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
 *
 * The second test looks the other way, for catalog gaps: hills the app's own climb
 * detection finds on several rides that no named climb covers. It prints them, most
 * ascents first, so a missing hill (as Berendries was) shows up without knowing its name.
 * TMW_UNNAMED_MIN_RIDES (default 3) sets how many rides make a hill frequent.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { openStravaZip, type StravaActivityFile } from '$lib/formats/strava';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { createClimbIndex } from './climbGroups';
import { detectClimbs, type Climb, type TerrainPoint } from './climbs';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { pointToPolylineMetres } from './geo';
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

/** Every shipped catalog entry by ID, from all country packs. */
function loadCatalog(): Map<string, NamedClimbGeometry> {
	const catalog = new Map<string, NamedClimbGeometry>();
	for (const file of readdirSync(packs).filter((name) => /^[a-z]{2}\.json$/.test(name)))
		for (const entry of JSON.parse(readFileSync(join(packs, file), 'utf8')) as NamedClimbGeometry[])
			catalog.set(entry.id, entry);
	return catalog;
}

function openArchive() {
	const opened = openStravaZip(new Uint8Array(readFileSync(archive!)));
	if (!opened.ok) throw new Error(opened.error);
	return opened.value;
}

it.skipIf(!archive)(
	'finds every ascent in the athlete export and no false positives',
	{ timeout: 600_000 },
	() => {
		const catalog = loadCatalog();
		const found: string[] = [];
		const strays: string[] = [];
		for (const entry of openArchive().entries()) {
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

/** One detected ascent of a hill no catalog pass names, as the climbs page would list it. */
type UnnamedAscent = Readonly<{
	ride: string;
	date: string;
	sport: string;
	climb: Climb;
	path: LatLng[];
}>;

/** The fixes of a detected climb, as AnalyzeTrackTerrain groups them. */
function climbPath(points: readonly (TerrainPoint | null)[], climb: Climb): LatLng[] {
	const path: LatLng[] = [];
	for (let i = climb.start; i <= climb.end; i++) {
		const point = points[i];
		if (point) path.push({ lat: point.lat, lng: point.lng });
	}
	return path;
}

/** The climbs page's naming rule: a pass names a climb when it overlaps half the pass. */
function named(climb: Climb, passes: readonly { startIdx: number; endIdx: number }[]): boolean {
	return passes.some((pass) => {
		const overlap = Math.min(climb.end, pass.endIdx) - Math.max(climb.start, pass.startIdx) + 1;
		return overlap >= Math.ceil((pass.endIdx - pass.startIdx + 1) * 0.5);
	});
}

function median(values: readonly number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
}

/** Month abbreviations of Dutch and English exports, January first. */
const MONTHS = [
	['jan'],
	['feb'],
	['mrt', 'maa', 'mar'],
	['apr'],
	['mei', 'may'],
	['jun'],
	['jul'],
	['aug'],
	['sep'],
	['okt', 'oct'],
	['nov'],
	['dec']
];

/** activities.csv dates are localized text ("1 okt 2016, 07:19:40"): read day, month, year. */
function isoDay(date: string): string {
	const match = /(\d{1,2})\.? ([a-zé]+)\.?,? (\d{4})/i.exec(date);
	if (!match) return date;
	const name = match[2].toLowerCase();
	const month = MONTHS.findIndex((names) => names.some((prefix) => name.startsWith(prefix))) + 1;
	return month
		? `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}`
		: date;
}

/** The catalog climb whose checkpoints pass closest to a path, to tell variants from gaps. */
function nearest(path: readonly LatLng[], catalog: readonly NamedClimbGeometry[]): string {
	let best = { id: '', metres: Infinity };
	for (const climb of catalog) {
		const metres = Math.max(
			pointToPolylineMetres(path[0], climb.checkpoints),
			pointToPolylineMetres(path[path.length - 1], climb.checkpoints)
		);
		if (metres < best.metres) best = { id: climb.id, metres };
	}
	return best.metres < 5_000 ? `${best.id} at ${Math.round(best.metres)} m` : 'none within 5 km';
}

const at = (point: LatLng) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;

it.skipIf(!archive)(
	'lists frequently ridden hills that no named climb covers',
	{ timeout: 600_000 },
	() => {
		const minRides = Number(process.env.TMW_UNNAMED_MIN_RIDES ?? 3);
		const catalog = [...loadCatalog().values()];
		const index = createClimbIndex();
		// Group IDs merge when a later ascent bridges two groups, as stored climbs do.
		const parent = new Map<string, string>();
		const root = (id: string): string => {
			const up = parent.get(id);
			if (!up || up === id) return id;
			const top = root(up);
			parent.set(id, top);
			return top;
		};
		const groups = new Map<string, { ascents: UnnamedAscent[]; named: number }>();
		let rides = 0;
		let detected = 0;
		for (const entry of openArchive().entries()) {
			if (!entry.ok) continue;
			const points = pointsOf(entry.file);
			const found = detectClimbs(points);
			if (!found.ok) throw new Error(`${entry.filename}: ${found.error}`);
			const climbs = { value: found.value.filter((climb) => !climb.faint) };
			if (!climbs.value.length) continue;
			rides++;
			detected += climbs.value.length;
			const passes = matchNamedClimbs(points, catalog);
			const paths = climbs.value.map((climb) => climbPath(points, climb));
			const grouping = index.group(
				climbs.value.map(({ gain, faint }, i) => ({ polyline: paths[i], gain, faint })),
				entry.filename
			);
			for (const { from, to } of grouping.merges) parent.set(root(from), root(to));
			const ids: string[] = [];
			climbs.value.forEach((climb, i) => {
				const ref = grouping.groups[i];
				const id = `${entry.filename}#${i}`;
				const groupId =
					ref && 'group' in ref ? root(ref.group) : ref && 'sameAs' in ref ? ids[ref.sameAs] : id;
				ids.push(groupId);
				index.add({ id, trackId: entry.filename, groupId, polyline: paths[i], gain: climb.gain });
				const group = groups.get(groupId) ?? { ascents: [], named: 0 };
				groups.set(groupId, group);
				if (named(climb, passes)) group.named++;
				else
					group.ascents.push({
						ride: entry.filename,
						date: entry.date,
						sport: entry.sport,
						climb,
						path: paths[i]
					});
			});
		}
		// Fold merged groups into their surviving root.
		const merged = new Map<string, { ascents: UnnamedAscent[]; named: number }>();
		for (const [id, group] of groups) {
			const into = merged.get(root(id)) ?? { ascents: [], named: 0 };
			into.ascents.push(...group.ascents);
			into.named += group.named;
			merged.set(root(id), into);
		}

		const frequent = [...merged.values()]
			.filter((group) => group.named === 0)
			.map((group) => ({
				...group,
				rides: new Set(group.ascents.map((ascent) => ascent.ride)).size
			}))
			.filter((group) => group.rides >= minRides)
			.sort((a, b) => b.rides - a.rides || b.ascents.length - a.ascents.length);
		const lines = frequent.map((group) => {
			const typical = [...group.ascents].sort((a, b) => a.climb.lengthM - b.climb.lengthM)[
				Math.floor(group.ascents.length / 2)
			];
			const dates = group.ascents.map((ascent) => isoDay(ascent.date)).sort();
			const sports = [...new Set(group.ascents.map((ascent) => ascent.sport))].join('/');
			return [
				`${group.rides} rides (${group.ascents.length} ascents, ${sports})`,
				`${Math.round(median(group.ascents.map((a) => a.climb.lengthM)))} m`,
				`+${Math.round(median(group.ascents.map((a) => a.climb.net)))} m`,
				`${median(group.ascents.map((a) => a.climb.avgGrade)).toFixed(1)}%`,
				`foot ${at(typical.path[0])} top ${at(typical.path[typical.path.length - 1])}`,
				`${dates[0]} .. ${dates[dates.length - 1]}`,
				`nearest catalog: ${nearest(typical.path, catalog)}`,
				`e.g. ${typical.ride}`
			].join(' | ');
		});
		console.info(
			`${rides} rides with climbs, ${detected} detected climbs, ${merged.size} hills; ` +
				`${frequent.length} hills ridden at least ${minRides} times have no catalog name:\n` +
				lines.join('\n')
		);
		expect(rides).toBeGreaterThan(0);
	}
);
