// SPDX-License-Identifier: Apache-2.0
import { globSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAGE_TITLES } from './page-titles';

describe('page titles', () => {
	it('names every page, each by its own name', () => {
		const routes = globSync('**/+page.svelte', { cwd: 'src/routes' })
			.map((file) => `/${file.replaceAll('\\', '/').replace(/\/?\+page\.svelte$/, '')}`)
			.sort();
		expect(Object.keys(PAGE_TITLES).sort()).toEqual(routes);
		expect(new Set(Object.values(PAGE_TITLES)).size).toBe(routes.length);
	});
});
