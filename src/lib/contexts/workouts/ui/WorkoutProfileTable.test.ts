// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';

/**
 * The test pipeline externalizes the `svelte` runtime, so Node's export conditions resolve it
 * to the server entry while components compile for the client. These two mocks point the
 * runtime back at the real client build so components genuinely mount; the canvas itself is
 * covered by the workouts e2e suite, and uPlot (which needs a real 2D canvas context) is
 * replaced by a recorder asserting on the options and data it receives.
 */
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

// vitest hoists vi.mock above these imports, so the component receives the client runtime.
import { flushSync, mount, unmount } from 'svelte';
import type { WorkoutProfileDto } from '../application/queries/workout-profile';
import WorkoutProfileTable from './WorkoutProfileTable.svelte';

const none = { watts: null, percent: null, pace: null, hr: null };
const profile: WorkoutProfileDto = {
	id: 'fixture',
	sport: 'ride',
	sportLabel: 'Ride',
	axis: 'percent',
	seconds: 900,
	samples: [],
	segments: [
		{
			start: 0,
			end: 300,
			phase: 'warmup',
			from: none,
			to: none,
			fromValue: 50,
			toValue: 50,
			zone: 1
		},
		{
			start: 300,
			end: 480,
			phase: 'main',
			from: none,
			to: none,
			fromValue: 105,
			toValue: 105,
			zone: 4
		},
		{
			start: 480,
			end: 900,
			phase: 'cooldown',
			from: none,
			to: none,
			fromValue: 60,
			toValue: 60,
			zone: 2
		}
	],
	bands: []
};

function render(props: { profile: WorkoutProfileDto }) {
	const host = document.createElement('section');
	document.body.appendChild(host);
	const component = mount(WorkoutProfileTable, { target: host, props });
	flushSync();
	return {
		host,
		column: (name: string) =>
			[...host.querySelectorAll<HTMLTableCellElement>('th')].find((th) =>
				th.textContent!.includes(name)
			)!,
		firstColumn: () =>
			[...host.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')!.textContent),
		done() {
			unmount(component);
			host.remove();
		}
	};
}

it('lists the chart segments in time order with named zones', () => {
	const table = render({ profile });
	expect(table.host.querySelector('caption')!.textContent).toContain('Workout steps');
	expect(table.firstColumn()).toEqual(['0:00', '5:00', '8:00']);
	expect(table.host.querySelector('tbody tr')!.textContent).toContain('Z1 recovery');
	expect(table.column('Start').getAttribute('aria-sort')).toBe('ascending');
	table.done();
});

it('sorts by a column from its header button and reverses on a second press', () => {
	const table = render({ profile });
	table.column('Target').querySelector('button')!.click();
	flushSync();
	expect(table.column('Target').getAttribute('aria-sort')).toBe('descending');
	expect(table.column('Start').hasAttribute('aria-sort')).toBe(false);
	expect(table.firstColumn()).toEqual(['5:00', '8:00', '0:00']);
	table.column('Target').querySelector('button')!.click();
	flushSync();
	expect(table.column('Target').getAttribute('aria-sort')).toBe('ascending');
	expect(table.firstColumn()).toEqual(['0:00', '8:00', '5:00']);
	// Phase is descriptive, not sortable.
	expect(table.column('Phase').querySelector('button')).toBeNull();
	table.done();
});

it('says so when there is nothing prescribed instead of drawing an empty table', () => {
	const table = render({ profile: { ...profile, segments: [] } });
	expect(table.host.querySelector('table')).toBeNull();
	expect(table.host.textContent).toContain('no prescribed steps');
	table.done();
});
