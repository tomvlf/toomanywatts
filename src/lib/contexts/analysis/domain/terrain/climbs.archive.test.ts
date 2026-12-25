// SPDX-License-Identifier: Apache-2.0
/**
 * Opt-in calibration of climb detection and grouping on the athlete's own Strava bulk
 * export. Skipped unless TMW_STRAVA_ARCHIVE names the export ZIP, which stays outside the
 * repository: it is ride history.
 *
 *   TMW_STRAVA_ARCHIVE=<export.zip> npx vitest run src/lib/contexts/analysis/domain/terrain/climbs.archive
 *
 * Detection judges a ride by its altitude, so it cannot tell what it missed. This check
 * can: it follows the road of every detected hill through every ride with the named-climb
 * matcher, which looks at position and order only. Each full pass foot to top should then
 * be an ascent of that hill. One that is not was missed, or listed as another climb.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { openStravaZip, type StravaActivityFile } from '$lib/formats/strava';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { createClimbIndex } from './climbGroups';
import { detectClimbs, type Climb, type TerrainPoint } from './climbs';
import { matchNamedClimbs } from './namedClimbs';

const archive = process.env.TMW_STRAVA_ARCHIVE;

/** The point stream as the import builds it, null where the fix is lost. */
function pointsOf(file: StravaActivityFile): (TerrainPoint | null)[] {
	if (file.kind === 'fit')
		return file.activity.samples.map(({ lat, lng, alt, at }) =>
			lat === null || lng === null ? null : { lat, lng, elevation: alt, at }
		);
	return file.route.segments.flatMap((segment, index) => [
		...(index ? [null] : []),
		...segment.map(({ lat, lng, alt }) => ({ lat, lng, elevation: alt }))
	]);
}

type Ascent = Readonly<{ ride: string; climb: Climb; path: LatLng[] }> & { group: string };

it.skipIf(!archive)(
	'counts nearly every ascent of a known hill, under that hill',
	{ timeout: 600_000 },
	() => {
		const opened = openStravaZip(new Uint8Array(readFileSync(archive!)));
		if (!opened.ok) throw new Error(opened.error);
		const rides = new Map<string, (TerrainPoint | null)[]>();
		const ascents: Ascent[] = [];
		const index = createClimbIndex();
		for (const entry of opened.value.entries()) {
			if (!entry.ok) continue;
			const points = pointsOf(entry.file);
			rides.set(entry.filename, points);
			const climbs = detectClimbs(points);
			if (!climbs.ok) throw new Error(`${entry.filename}: ${climbs.error}`);
			const own = climbs.value.map((climb, i): Ascent => ({
				ride: entry.filename,
				climb,
				path: points.slice(climb.start, climb.end + 1).filter((point) => point !== null),
				group: `${entry.filename}#${i}`
			}));
			const { groups, merges } = index.group(
				own.map(({ path, climb }) => ({ polyline: path, gain: climb.gain, faint: climb.faint })),
				entry.filename
			);
			groups.forEach((ref, i) => {
				if (ref) own[i].group = 'group' in ref ? ref.group : own[ref.sameAs].group;
			});
			const redirects = new Map(merges.map(({ from, to }) => [from, to]));
			ascents.push(...own);
			ascents.forEach((ascent, i) => {
				const merged = redirects.has(ascent.group);
				ascent.group = redirects.get(ascent.group) ?? ascent.group;
				if (!merged && ascent.ride !== entry.filename) return;
				index.add({
					id: String(i),
					trackId: ascent.ride,
					groupId: ascent.group,
					polyline: ascent.path,
					gain: ascent.climb.gain,
					faint: ascent.climb.faint
				});
			});
		}

		// A hill's road is its median ascent, as the climbs page shows it.
		const full = Map.groupBy(
			ascents.filter(({ climb }) => !climb.faint),
			({ group }) => group
		);
		const hills = [...full].map(([id, members]) => {
			const ordered = members.sort((a, b) => a.climb.lengthM - b.climb.lengthM);
			const { path, climb } = ordered[(ordered.length - 1) >> 1];
			return { id, checkpoints: path, lengthM: climb.lengthM };
		});
		let passes = 0;
		let elsewhere = 0;
		let missed = 0;
		for (const [ride, points] of rides) {
			const own = ascents.filter((ascent) => ascent.ride === ride && full.has(ascent.group));
			for (const pass of matchNamedClimbs(points, hills, { maxJoinShare: 0 })) {
				passes++;
				const shared = ({ climb }: Ascent) =>
					(Math.min(climb.end, pass.endIdx) - Math.max(climb.start, pass.startIdx) + 1) /
					(pass.endIdx - pass.startIdx + 1);
				const over = own.filter((ascent) => shared(ascent) > 0);
				if (over.some(({ group }) => group === pass.namedClimbId)) continue;
				if (over.some((ascent) => shared(ascent) >= 0.5)) elsewhere++;
				else missed++;
			}
		}
		const listed = ascents.filter(({ group }) => full.has(group)).length;
		console.info(
			`${rides.size} rides, ${hills.length} hills, ${listed} ascents; of ${passes} full passes ` +
				`${missed} were missed and ${elsewhere} listed as another climb`
		);
		expect(passes).toBeGreaterThan(0);
		expect(missed / passes).toBeLessThan(0.025);
		expect(elsewhere / passes).toBeLessThan(0.035);
	}
);
