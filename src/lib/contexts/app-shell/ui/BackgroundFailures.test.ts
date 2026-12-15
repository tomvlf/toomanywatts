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
import BackgroundFailures from './BackgroundFailures.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

function render(messages: string[], ondismiss = () => {}) {
	const target = document.createElement('div');
	document.body.appendChild(target);
	view = mount(BackgroundFailures, { target, props: { messages, ondismiss } });
	flushSync();
	return target;
}

it('shows nothing without failures', () => {
	expect(render([]).textContent?.trim()).toBe('');
});

it('names background failures as such, never as missing offline support', () => {
	const host = render(['Cannot estimate FTP: estimator crashed']);
	const alert = host.querySelector('[role="alert"]');
	expect(alert?.textContent).toContain('Some background work did not finish.');
	expect(alert?.textContent).toContain('Cannot estimate FTP: estimator crashed');
	expect(alert?.textContent).not.toContain('Offline support');
});

it('lets the athlete dismiss them', () => {
	const ondismiss = vi.fn();
	const host = render(['Coaching replan failed: no plan'], ondismiss);
	host.querySelector('button')?.click();
	expect(ondismiss).toHaveBeenCalledOnce();
});
