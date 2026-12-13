// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';

/**
 * The test pipeline externalizes the `svelte` runtime, so Node's export conditions resolve it
 * to the server entry while components compile for the client. These two mocks point the
 * runtime back at the real client build so components genuinely mount.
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

import { flushSync, mount, unmount } from 'svelte';
import { SPORTS } from '$lib/shared-kernel/sports';
import { sampleWorkoutProfile } from '../domain/services/profile';
import type { WorkoutProfileDto } from '../application/queries/workout-profile';
import WorkoutTile from './WorkoutTile.svelte';

/** A stored ride exactly as it lives in the repository: three relative blocks. */
const workout = {
	id: 'fixture',
	name: 'Cadence ladder',
	sport: 'ride' as const,
	steps: [
		{ minutes: 5, percent: 50 },
		{ minutes: 5, percent: 75 },
		{ minutes: 5, percent: 45 }
	]
};

const sampled = sampleWorkoutProfile(workout, SPORTS.ride);
if (!sampled.ok) throw Error(sampled.error);
const profile: WorkoutProfileDto = {
	id: workout.id,
	sport: 'ride',
	sportLabel: 'Ride',
	...sampled.value
};

it('renders one polygon per step with the duration label and tooltips', () => {
	const host = document.createElement('section');
	document.body.appendChild(host);
	const component = mount(WorkoutTile, {
		target: host,
		props: { profile, label: 'Cadence ladder blocks' }
	});
	flushSync();
	const svg = host.querySelector('svg')!;
	expect(svg.getAttribute('role')).toBe('img');
	expect(svg.getAttribute('aria-label')).toBe('Cadence ladder blocks');
	const blocks = [...host.querySelectorAll('polygon')];
	expect(blocks).toHaveLength(3);
	// Every block explains itself to pointer and screen reader users alike.
	expect(blocks[0]!.querySelector('title')!.textContent).toBe('0:00-5:00: 50%');
	expect(blocks[1]!.querySelector('title')!.textContent).toBe('5:00-10:00: 75%');
	expect(host.querySelector('figcaption')!.textContent).toBe('15 min');
	unmount(component);
	host.remove();
});
