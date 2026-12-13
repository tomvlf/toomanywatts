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
import ConnectionStatus from './ConnectionStatus.svelte';

let view: Record<string, unknown> | undefined;
let online = true;
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	online = true;
	document.body.innerHTML = '';
});

function render() {
	const target = document.createElement('div');
	document.body.appendChild(target);
	view = mount(ConnectionStatus, { target });
	flushSync();
	return target;
}

it('says nothing while online but keeps a polite live region ready', () => {
	const host = render();
	expect(host.querySelector('[aria-live="polite"]')).not.toBeNull();
	expect(host.querySelector('[role="status"]')).toBeNull();
	expect(host.textContent!.trim()).toBe('');
});

it('reports going offline in text, with what still works, and clears on reconnect', () => {
	const host = render();
	online = false;
	window.dispatchEvent(new Event('offline'));
	flushSync();
	const text = host.textContent!;
	expect(text).toContain('Offline.');
	expect(text).toContain('keep working on this device');
	expect(text).toContain('wait for a connection');
	// The icon is decoration; the words carry the meaning.
	expect(host.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
	online = true;
	window.dispatchEvent(new Event('online'));
	flushSync();
	expect(host.textContent!.trim()).toBe('');
});

it('starts offline when the page loads without a connection', () => {
	online = false;
	expect(render().textContent).toContain('Offline.');
});
