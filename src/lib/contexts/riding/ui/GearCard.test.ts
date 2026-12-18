// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import type { ShiftingSnapshot } from '../application/use-cases/RideShifting';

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
const { default: GearCard } = await import('./GearCard.svelte');

afterEach(() => {
	document.body.innerHTML = '';
});

const base: ShiftingSnapshot = {
	gear: 11,
	label: '12/24',
	gearCount: 24,
	ratio: 1.82,
	targetWatts: 64,
	grade: 0,
	limited: false,
	bailout: { active: false, streak: 0, sensed: true },
	trainer: { sent: null, error: null }
};

function show(snapshot: Partial<ShiftingSnapshot> = {}) {
	const onshift = vi.fn();
	const host = document.body.appendChild(document.createElement('div'));
	mount(GearCard, { target: host, props: { snapshot: { ...base, ...snapshot }, onshift } });
	flushSync();
	const button = (name: string) =>
		host.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement;
	return { host, onshift, button };
}

it('shows the gear and its target, and shifts both ways', () => {
	const { host, onshift, button } = show();
	expect(host.querySelector('.value')?.textContent).toBe('12/24');
	expect(host.querySelector('.target')?.textContent).toBe('Target 64 W');
	button('Shift up').click();
	button('Shift down').click();
	expect(onshift.mock.calls).toEqual([[1], [-1]]);
});

it('reads -- without cadence and says when the bailout eased off', () => {
	expect(show({ targetWatts: null }).host.querySelector('.target')?.textContent).toBe('Target --');
	document.body.innerHTML = '';
	const { host } = show({ bailout: { active: true, streak: 0, sensed: true } });
	expect(host.querySelector('.target')?.textContent).toBe('Target Light resistance');
	expect(host.textContent).toContain('Pedal at 60 rpm or more to return to ERG.');
});

it('disables the shift past either end and says the table ended', () => {
	const low = show({ gear: 0, label: '1/24', limited: true });
	expect(low.button('Shift down').disabled).toBe(true);
	expect(low.host.textContent).toContain('Lowest gear: there is no easier one.');
	document.body.innerHTML = '';
	const high = show({ gear: 23, label: '24/24', limited: true });
	expect(high.button('Shift up').disabled).toBe(true);
	expect(high.host.textContent).toContain('Highest gear: there is no harder one.');
});

it('reports a refused target', () => {
	const { host } = show({ trainer: { sent: null, error: 'Not permitted' } });
	expect(host.querySelector('[role="alert"]')?.textContent?.trim()).toBe(
		'The trainer refused the shifting target: Not permitted'
	);
});
