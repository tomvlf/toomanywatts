// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { ChooseBikeWeight } from '../application/use-cases/ChooseBikeWeight';
import { readBikeWeight } from '../application/queries/bike-weight';
import { memoryBikeWeightStore } from '../domain/memory';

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

const { flushSync, mount } = await import('svelte');
const { default: BikeSetting } = await import('./BikeSetting.svelte');

afterEach(() => {
	document.body.innerHTML = '';
});

function setup(initial: number | null = null) {
	const store = memoryBikeWeightStore(initial);
	const host = document.body.appendChild(document.createElement('div'));
	mount(BikeSetting, {
		target: host,
		props: { read: readBikeWeight(store), choose: ChooseBikeWeight(store) }
	});
	flushSync();
	const field = host.querySelector('#bike-weight') as HTMLInputElement;
	const save = (value: string) => {
		field.value = value;
		field.dispatchEvent(new Event('input', { bubbles: true }));
		host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
		flushSync();
	};
	const text = (role: string) => host.querySelector(`[role="${role}"]`)?.textContent;
	return { store, host, field, save, text };
}

it('labels the field with its unit and shows 9 kg until set', () => {
	const { host, field } = setup();
	expect(host.querySelector('label[for="bike-weight"]')?.textContent).toBe('Bike weight (kg)');
	expect(field.value).toBe('9');
});

it('saves a new weight, accepting a comma decimal', () => {
	const { store, field, save, text } = setup();
	save('7,6');
	expect(store.saved).toBe(7.6);
	expect(field.value).toBe('7.6');
	expect(text('status')).toBe('Bike weight 7.6 kg saved on this device.');
});

it('refuses a weight outside the range and keeps the stored one', () => {
	const { store, field, save, text } = setup(8);
	save('50');
	expect(store.saved).toBe(8);
	expect(text('alert')).toBe('Enter a bike weight from 3 to 30 kg.');
	expect(field.getAttribute('aria-invalid')).toBe('true');
});

it('refuses an empty field', () => {
	const { save, text } = setup();
	save(' ');
	expect(text('alert')).toBe('Enter the bike weight as a number of kilograms.');
});
