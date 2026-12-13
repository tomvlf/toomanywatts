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

import { flushSync, mount, unmount } from 'svelte';
import { memoryBasemapStore } from '../domain/memory';
import { ChooseBasemap } from '../application/use-cases/ChooseBasemap';
import { readBasemap } from '../application/queries/basemap';
import BasemapSettings from './BasemapSettings.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

function render(store: ReturnType<typeof memoryBasemapStore>) {
	view = mount(BasemapSettings, {
		target: document.body,
		props: { readBasemap: readBasemap(store), chooseBasemap: ChooseBasemap(store) }
	});
	flushSync();
	return document.querySelector<HTMLInputElement>('input[type=checkbox]')!;
}

function click(input: HTMLInputElement) {
	input.click();
	flushSync();
}

it('starts off, discloses the tile host before opting in, and saves the choice', () => {
	const store = memoryBasemapStore();
	const toggle = render(store);
	expect(toggle.checked).toBe(false);
	expect(document.querySelector('[role=status]')?.textContent).toBe('Maps use the offline grid.');
	const disclosure = document.getElementById(toggle.getAttribute('aria-describedby')!);
	expect(disclosure?.textContent).toContain('tile.openstreetmap.org');
	expect(disclosure?.textContent).toMatch(/IP\s+address/);

	click(toggle);
	expect(store.saved).toBe('openstreetmap');
	expect(document.querySelector('[role=status]')?.textContent).toBe('OpenStreetMap tiles are on.');

	click(toggle);
	expect(store.saved).toBe('none');
	expect(toggle.checked).toBe(false);
	expect(document.querySelector('[role=status]')?.textContent).toBe('Maps use the offline grid.');
});

it('shows a stored opt-in as checked', () => {
	expect(render(memoryBasemapStore('openstreetmap')).checked).toBe(true);
});

it('reports a storage failure and leaves the switch off and disabled', () => {
	const toggle = render(memoryBasemapStore(null, 'Map settings are unavailable on this device'));
	expect(toggle.checked).toBe(false);
	expect(toggle.disabled).toBe(true);
	expect(document.querySelector('[role=alert]')?.textContent).toContain('unavailable');
});

it('reverts the switch when saving fails, never showing an unsaved setting', () => {
	const store = memoryBasemapStore('none');
	view = mount(BasemapSettings, {
		target: document.body,
		props: {
			readBasemap: readBasemap(store),
			chooseBasemap: ChooseBasemap(memoryBasemapStore(null, 'quota exceeded'))
		}
	});
	flushSync();
	const toggle = document.querySelector<HTMLInputElement>('input[type=checkbox]')!;
	click(toggle);
	expect(toggle.checked).toBe(false);
	expect(document.querySelector('[role=alert]')?.textContent).toBe('quota exceeded');
	expect(document.querySelector('[role=status]')?.textContent).toBe('Maps use the offline grid.');
});
