// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';

/** Point the externalized svelte runtime at its client build so the component mounts. */
vi.mock('svelte', async () => {
	const { createRequire } = await import('node:module');
	const clientEntry = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/index-client.js');
	return await import(clientEntry);
});
vi.mock('svelte/internal/init-operations', async () => {
	const { createRequire } = await import('node:module');
	const real = createRequire(import.meta.url)
		.resolve('svelte/package.json')
		.replace('package.json', 'src/internal/init-operations.js');
	return await import(real);
});

import { flushSync, mount, tick, unmount } from 'svelte';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { NamedClimbCatalogStatus } from '../application/dto';
import NamedClimbStatus from './NamedClimbStatus.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

/** Mount the row with one status answer and wait for it to settle. */
async function run(status: () => Promise<Result<NamedClimbCatalogStatus>>) {
	view = mount(NamedClimbStatus, { target: document.body, props: { status } });
	flushSync();
	for (let i = 0; i < 5; i++) await tick();
	flushSync();
	const [term] = [...document.querySelectorAll('dt')].map((node) => node.textContent);
	const values = [...document.querySelectorAll('dd')].map((node) => node.textContent);
	return { term, values };
}

it('names the catalog this install holds, so two installs can be compared', async () => {
	const shown = await run(async () =>
		ok({ version: '9f2a1b3c4d5e6f70', count: 2407, packs: 9 })
	);
	expect(shown.term).toBe('Named climbs');
	expect(shown.values).toEqual(['2,407 climbs', 'Catalog 9f2a1b3c4d5e6f70 · 9 packs']);
});

it('says the catalog is unavailable with the cause and the next step, never zero climbs', async () => {
	const shown = await run(async () =>
		err('Named-climb catalog unavailable (offline). Connect once to load it.')
	);
	expect(shown.values).toEqual([
		'Unavailable',
		'Named-climb catalog unavailable (offline). Connect once to load it.'
	]);
});
