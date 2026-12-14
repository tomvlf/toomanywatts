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
import { memoryColorSchemeStore } from '../domain/memory';
import { ChooseColorScheme } from '../application/use-cases/ChooseColorScheme';
import { readColorScheme } from '../application/queries/color-scheme';
import ColorSchemeSettings from './ColorSchemeSettings.svelte';

let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});

function render(store: ReturnType<typeof memoryColorSchemeStore>) {
	const apply = vi.fn();
	view = mount(ColorSchemeSettings, {
		target: document.body,
		props: {
			readColorScheme: readColorScheme(store),
			chooseColorScheme: ChooseColorScheme(store),
			apply
		}
	});
	flushSync();
	const radio = (name: string) =>
		[...document.querySelectorAll<HTMLInputElement>('input[type=radio]')].find(
			(input) => input.closest('label')!.textContent!.trim() === name
		)!;
	return { apply, radio, status: () => document.querySelector('[role=status]')!.textContent };
}

it('offers every scheme and starts on Match device', () => {
	const { radio, status } = render(memoryColorSchemeStore());
	expect(document.querySelectorAll('input[type=radio]')).toHaveLength(10);
	expect(radio('Match device').checked).toBe(true);
	expect(status()).toBe('Color scheme: Match device.');
});

it('saves and applies a choice at once', () => {
	const store = memoryColorSchemeStore();
	const { apply, radio, status } = render(store);
	radio('Deep plum').click();
	flushSync();
	expect(store.saved).toBe('plum');
	expect(apply).toHaveBeenCalledWith('plum');
	expect(status()).toBe('Color scheme: Deep plum.');
});

it('shows a stored choice and reports blocked storage without applying anything', () => {
	expect(render(memoryColorSchemeStore('dusk')).radio('Dusk blue').checked).toBe(true);
	unmount(view!);
	view = undefined;
	document.body.innerHTML = '';
	const { apply, radio } = render(memoryColorSchemeStore(null, 'Storage is blocked'));
	expect(radio('Volt').disabled).toBe(true);
	expect(document.querySelector('[role=alert]')!.textContent).toBe('Storage is blocked');
	expect(apply).not.toHaveBeenCalled();
});
