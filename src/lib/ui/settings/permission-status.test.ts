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
import PermissionStatus from './PermissionStatus.svelte';
import type { PermissionProbe } from './permissions';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

/** Each row's term and state, once the asynchronous read has rendered. */
async function rows() {
	let found: string[][] = [];
	await vi.waitFor(() => {
		flushSync();
		found = [...document.querySelectorAll('dl')].map((dl) =>
			[dl.querySelector('dt'), dl.querySelector('dd')].map((node) => node?.textContent ?? '')
		);
		if (!found.length) throw Error('not rendered yet');
	});
	return found;
}

it('lists Bluetooth and location state in words under a labelled heading', async () => {
	view = mount(PermissionStatus, {
		target: document.body,
		props: {
			probe: {
				bluetooth: { getAvailability: async () => true },
				geolocation: {},
				permissions: { query: async () => ({ state: 'denied' }) }
			}
		}
	});
	expect(document.querySelector('[role=status]')?.textContent).toMatch(/Reading/);
	expect(await rows()).toEqual([
		['Bluetooth', 'Asked each time you connect'],
		['Location', 'Blocked for this site']
	]);
	const section = document.querySelector('section')!;
	expect(document.getElementById(section.getAttribute('aria-labelledby')!)?.textContent).toBe(
		'Browser permissions'
	);
});

it('reads again when the athlete comes back from the browser’s site settings', async () => {
	let state = 'denied';
	const probe: PermissionProbe = {
		geolocation: {},
		permissions: { query: async () => ({ state }) }
	};
	view = mount(PermissionStatus, { target: document.body, props: { probe } });
	expect((await rows())[1]).toEqual(['Location', 'Blocked for this site']);
	state = 'granted';
	document.dispatchEvent(new Event('visibilitychange'));
	await vi.waitFor(() => {
		flushSync();
		expect(document.querySelectorAll('dl')[1].querySelector('dd')?.textContent).toBe('Allowed');
	});
});
