// SPDX-License-Identifier: Apache-2.0
import { globSync } from 'node:fs';
import { basename } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { figuresOf, figureUrl, keepFigures } from './figure-files';

afterEach(() => vi.unstubAllGlobals());

/** A store of addresses that stands in for the browser's own. */
function fakeStore(held: string[]) {
	const store = {
		held: new Set(held),
		keys: async () => [...store.held].map((url) => ({ url })),
		delete: async (url: string) => store.held.delete(url),
		add: async (url: string) => void store.held.add(url)
	};
	vi.stubGlobal('location', { href: 'https://app.test/' });
	vi.stubGlobal('caches', { open: async () => store });
	return store;
}

it('finds a picture by its name and refuses an unknown one', () => {
	expect(figureUrl('stands-ride-man')).toContain('figure-stands-ride-man');
	expect(() => figureUrl('stands-ride-dog')).toThrow('stands-ride-dog');
});

it('needs the pictures of one person, and the shared ones', () => {
	const man = figuresOf('man');
	expect(man).toContain(figureUrl('cat'));
	expect(man).toContain(figureUrl('stands-swim-man'));
	expect(man).not.toContain(figureUrl('stands-swim-woman'));
	// "woman" ends in "man": she still gets her own.
	expect(figuresOf('woman')).toContain(figureUrl('stands-swim-woman'));
	expect(figuresOf('woman')).not.toContain(figureUrl('stands-swim-man'));
});

it('stores the chosen person and drops the other one and old versions', async () => {
	const at = (url: string) => new URL(url, 'https://app.test/').href;
	const store = fakeStore([
		at(figureUrl('stands-run-man')),
		'https://app.test/figure-old.webp',
		at(figureUrl('cat'))
	]);
	await keepFigures('woman');
	expect([...store.held].sort()).toEqual(figuresOf('woman').map(at).sort());
});

it('stays quiet when the device cannot store anything', async () => {
	vi.stubGlobal('caches', { open: () => Promise.reject(new Error('full')) });
	await expect(keepFigures('man')).resolves.toBeUndefined();
});

it('is the only kind of picture file in the app, because the others need a line in vite.config.ts', () => {
	const files = globSync('src/**/*.{webp,png,jpg,avif,gif}').map((file) => basename(file));
	expect(files.length).toBeGreaterThan(20);
	expect(files.filter((file) => !/^figure-.*\.webp$/.test(file))).toEqual([]);
});
