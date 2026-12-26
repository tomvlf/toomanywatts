// SPDX-License-Identifier: Apache-2.0
import { existsSync, readdirSync } from 'node:fs';
import { dirname, basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { map, plan, routesOf, specs } from '../../scripts/lib/impact.mjs';
import { contexts } from './files';

const e2e = (...files: string[]) => plan(files).e2e;

describe('the browser specs a change can break (e2e/impact.json)', () => {
	it('names only specs that exist', () => {
		const named = [...map.smoke, ...map.notByPage, ...Object.values(map.code).flat()];
		expect(named.filter((name) => !specs.includes(name))).toEqual([]);
	});

	it('has a row for each context, and no row for code that is gone', () => {
		for (const name of contexts) expect(map.code).toHaveProperty([`src/lib/contexts/${name}/`]);
		const gone = [...Object.keys(map.code), ...map.everyPage].filter(
			(prefix) =>
				!existsSync(prefix) &&
				!(
					existsSync(dirname(prefix)) &&
					readdirSync(dirname(prefix)).some((file) => file.startsWith(basename(prefix)))
				)
		);
		expect(gone).toEqual([]);
	});

	it('reaches every spec by a page it opens or by a row', () => {
		const rows = new Set([...map.smoke, ...Object.values(map.code).flat()]);
		expect(specs.filter((name) => !rows.has(name) && !routesOf(name).length)).toEqual([]);
	});

	it('follows page code to the specs that open the page', () => {
		const road = e2e('src/lib/contexts/coaching/ui/road/RoadScene.svelte');
		expect(road).toContain('coach-road');
		expect(road).not.toContain('climbs');
	});

	it('uses the most precise row for other code', () => {
		expect(e2e('src/lib/contexts/analysis/domain/terrain/geo.ts')).toEqual(
			[...map.code['src/lib/contexts/analysis/domain/terrain/']!].sort()
		);
	});

	it('runs the smoke specs for a change to every page, and nothing for documentation', () => {
		expect(e2e('src/routes/base.css')).toEqual([...map.smoke].sort());
		expect(e2e('docs/DESIGN.md', 'src/lib/contexts/analysis/CONTEXT.md')).toEqual([]);
	});

	it('runs a changed spec, and each spec that uses a changed helper', () => {
		expect(e2e('e2e/climbs.spec.ts')).toEqual(['climbs']);
		expect(e2e('e2e/fixtures/coach-season.ts')).toContain('coach-road');
	});

	it('still counts a deleted file', () => {
		expect(plan(['src/lib/contexts/riding/domain/gone.ts'])).toMatchObject({
			lint: [],
			types: true
		});
		expect(e2e('src/lib/contexts/riding/domain/gone.ts')).toContain('riding');
	});
});
