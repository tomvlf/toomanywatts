// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { matchNamedClimbs } from './namedClimbs';
import belgianCatalog from '../../data/climbs/be.json';
import source from '../../data/climbs/flanders-roads.source.json';

type Figures = Readonly<{
	lengthM?: number;
	gainM?: number;
	gradePct?: number;
	topM?: number;
}>;
type FlandersRecord = Readonly<{
	id: string;
	name: string;
	nameSource: string;
	foot: number[];
	top: number[];
	ways: number[];
	heights?: { footM: number; topM: number };
	publishedFigures?: Figures;
	proof: string;
	note?: string;
}>;

const records = source.climbs as readonly FlandersRecord[];
const catalog = new Map(belgianCatalog.map((entry) => [entry.id, entry]));

/** Whether measured and published figures agree, as `proof.figures` in the source defines. */
function agrees(record: FlandersRecord, lengthM: number) {
	const { publishedFigures: published, heights } = record;
	if (!published || !heights) return { length: false, gain: false, top: false };
	const gain = heights.topM - heights.footM;
	const publishedGain =
		published.gainM ?? ((published.lengthM ?? 0) * (published.gradePct ?? 0)) / 100;
	return {
		length: !!published.lengthM && Math.abs(lengthM / published.lengthM - 1) <= 0.13,
		gain: publishedGain > 0 && Math.abs(gain - publishedGain) <= Math.max(7, 0.13 * publishedGain),
		top: published.topM === undefined || Math.abs(heights.topM - published.topM) <= 7
	};
}

describe('Flemish named climbs', () => {
	it('ships every curated record, from foot to top, going up', () => {
		for (const record of records) {
			const entry = catalog.get(record.id);
			expect(entry, record.id).toBeDefined();
			const [foot, top] = [entry!.checkpoints[0], entry!.checkpoints.at(-1)!];
			expect(
				haversineMetres(foot, { lat: record.foot[0], lng: record.foot[1] }),
				record.id
			).toBeLessThan(15);
			expect(
				haversineMetres(top, { lat: record.top[0], lng: record.top[1] }),
				record.id
			).toBeLessThan(15);
			expect(record.heights!.topM - record.heights!.footM, record.id).toBeGreaterThan(9);
		}
	});

	it('has a name source and a proven road for each climb', () => {
		for (const record of records) {
			expect(record.nameSource, record.id).toMatch(/^https:\/\//);
			expect(record.ways.length, record.id).toBeGreaterThan(0);
			expect(['figures', 'street', 'article'], record.id).toContain(record.proof);
			if (record.proof !== 'figures') continue;
			const fit = agrees(record, catalog.get(record.id)!.lengthM);
			expect(fit, record.id).toEqual({ length: true, gain: true, top: true });
		}
	});

	it('explains every summit height that differs from the published one', () => {
		for (const record of records) {
			const published = record.publishedFigures?.topM;
			if (published === undefined || Math.abs(record.heights!.topM - published) <= 7) continue;
			expect(record.note, record.id).toBeTruthy();
		}
	});

	it('recognizes each climb on its own road, never downhill', () => {
		for (const record of records) {
			const entry = catalog.get(record.id)!;
			const up = matchNamedClimbs(entry.checkpoints, [entry]);
			expect(
				up.map((attempt) => attempt.namedClimbId),
				record.id
			).toEqual([record.id]);
			expect(matchNamedClimbs([...entry.checkpoints].reverse(), [entry]), record.id).toEqual([]);
		}
	});

	it('leaves the climbs it could not prove out of the pack', () => {
		const names = new Set(records.map((record) => record.name));
		for (const { name, reason } of source.leftOut) {
			expect(names.has(name), name).toBe(false);
			expect(reason, name).not.toBe('');
		}
	});
});
