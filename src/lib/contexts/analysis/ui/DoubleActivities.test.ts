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
import { err, ok } from '$lib/shared-kernel/types';
import DoubleActivities from './DoubleActivities.svelte';

const copy = (id: string, load: number | null) => ({
	id,
	name: id === 'b' ? null : 'Evening ride',
	startedAt: new Date(2026, 11, 1, 18).getTime(),
	minutes: 60,
	load,
	gps: id === 'a'
});
const groups = ok([[copy('a', 50.4), copy('b', null)]]);
let view: Record<string, unknown> | undefined;
afterEach(() => {
	if (view) unmount(view);
	view = undefined;
	document.body.innerHTML = '';
});
const show = (props: Partial<Parameters<typeof DoubleActivities>[1]> = {}) => {
	const remove = vi.fn(async () => ok(undefined));
	view = mount(DoubleActivities, {
		target: document.body,
		props: { groups, href: (id: string) => `/activity/${id}`, remove, ...props }
	});
	flushSync();
	return remove;
};
const buttons = () => [...document.querySelectorAll('button')];
const press = async (name: string) => {
	buttons()
		.find((button) => button.textContent!.trim() === name)!
		.click();
	for (let i = 0; i < 5; i++) await tick();
	flushSync();
};

it('shows the copies together and removes one only after a second tap', async () => {
	const remove = show();
	const facts = [...document.querySelectorAll('li p')].map((one) => one.textContent);
	expect(facts[0]).toMatch(/Evening ride.*Load 50 · GPS/s);
	expect(facts[1]).toMatch(/Activity.*Load --\s*$/s);
	expect(document.querySelector('a')!.getAttribute('href')).toBe('/activity/a');
	await press('Delete');
	expect(remove).not.toHaveBeenCalled();
	await press('Keep activity');
	expect(buttons()).toHaveLength(2);
	await press('Delete');
	await press('Delete activity');
	expect(remove).toHaveBeenCalledWith('a');
});
it.each([
	['a refusal', async () => err('Storage is full.')],
	['a crash', async () => Promise.reject(new Error('Storage is full.'))]
])('reports %s', async (_, remove) => {
	show({ remove });
	await press('Delete');
	await press('Delete activity');
	expect(document.body.textContent).toContain('Storage is full.');
	expect(buttons().every((button) => !button.disabled)).toBe(true);
});
it('says that there are none, or why it cannot tell', () => {
	show({ groups: ok([]) });
	expect(document.body.textContent).toContain('No activity is here twice.');
	unmount(view!);
	show({ groups: err('Blocked.') });
	expect(document.querySelector('[role=alert]')!.textContent).toBe('Blocked.');
	unmount(view!);
	show({ groups: null });
	expect(document.querySelector('[role=status]')!.textContent).toBe('--');
});
