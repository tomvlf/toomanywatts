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
import InterruptedRides from './InterruptedRides.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

const ride = { id: 'ride-1', label: 'Ride', started: 0, seconds: 75, simulated: true };

function render(rides = [ride], busy = false) {
	const onsave = vi.fn();
	const ondiscard = vi.fn();
	const target = document.createElement('div');
	document.body.appendChild(target);
	view = mount(InterruptedRides, { target, props: { rides, busy, onsave, ondiscard } });
	flushSync();
	const button = (name: string) =>
		[...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === name);
	return { target, onsave, ondiscard, button };
}

it('shows nothing without an unsaved ride', () => {
	expect(render([]).target.textContent?.trim()).toBe('');
});

it('offers to save a ride with what it kept', () => {
	const { target, onsave, button } = render();
	expect(target.textContent).toContain('1:15');
	expect(target.textContent).toContain('simulated');
	button('Save this ride')?.click();
	expect(onsave).toHaveBeenCalledWith('ride-1');
});

it('discards only after a second, deliberate tap', () => {
	const { ondiscard, button } = render();
	button('Discard')?.click();
	flushSync();
	expect(ondiscard).not.toHaveBeenCalled();
	button('Keep it')?.click();
	flushSync();
	expect(button('Yes, discard')).toBeUndefined();
	button('Discard')?.click();
	flushSync();
	button('Yes, discard')?.click();
	expect(ondiscard).toHaveBeenCalledWith('ride-1');
});

it('holds every action while a save is running', () => {
	const { button } = render([ride], true);
	expect(button('Save this ride')?.disabled).toBe(true);
	expect(button('Discard')?.disabled).toBe(true);
});
