// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/** Point the externalized `svelte` runtime back at its client build so components mount. */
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

const { flushSync, mount, unmount } = await import('svelte');
const { default: GpxRouteImport } = await import('./GpxRouteImport.svelte');

type Imported = Result<{ id: string; name: string | null }>;

afterEach(() => {
	document.body.innerHTML = '';
});

async function pick(answer: Imported, size?: number) {
	const importRoute = vi.fn(async (_xml: string) => answer);
	const onimported = vi.fn();
	const host = document.body.appendChild(document.createElement('div'));
	const component = mount(GpxRouteImport, { target: host, props: { importRoute, onimported } });
	const input = host.querySelector('input[type="file"]') as HTMLInputElement;
	const file = new File(['<gpx/>'], 'route.gpx');
	if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
	Object.defineProperty(input, 'files', { value: [file] });
	input.dispatchEvent(new Event('change', { bubbles: true }));
	await vi.waitFor(() => {
		flushSync();
		expect(host.querySelector('[role="status"], [role="alert"]')?.textContent).not.toContain(
			'Reading'
		);
	});
	const text = (selector: string) => host.querySelector(selector)?.textContent?.trim() ?? null;
	return { component, importRoute, onimported, text };
}

it('stores a route, says it stays on this device and hands it to the page', async () => {
	const { component, importRoute, onimported, text } = await pick(
		ok({ id: 'r1', name: 'Kemmel loop' })
	);
	expect(importRoute).toHaveBeenCalledWith('<gpx/>');
	expect(onimported).toHaveBeenCalledWith({ id: 'r1', name: 'Kemmel loop' });
	expect(text('[role="status"]')).toBe('Route “Kemmel loop” stored on this device only.');
	unmount(component);
});

it('reports a refused file with the cause and the next step, and stores nothing', async () => {
	const { component, onimported, text } = await pick(err('The imported route has no points.'));
	expect(onimported).not.toHaveBeenCalled();
	expect(text('[role="alert"]')).toBe(
		'Could not import the route: The imported route has no points. Choose another GPX file.'
	);
	unmount(component);
});

it('ends a codec message without a full stop before the next step', async () => {
	const { component, text } = await pick(err('Invalid GPX: unclosed xml tag(s): gpx'));
	expect(text('[role="alert"]')).toBe(
		'Could not import the route: Invalid GPX: unclosed xml tag(s): gpx. Choose another GPX file.'
	);
	unmount(component);
});

it('refuses a file over the codec limit before reading it', async () => {
	const { component, importRoute, text } = await pick(ok({ id: 'x', name: null }), 268_435_457);
	expect(importRoute).not.toHaveBeenCalled();
	expect(text('[role="alert"]')).toBe(
		'That file is larger than 256 MiB. Choose a smaller GPX file.'
	);
	unmount(component);
});
