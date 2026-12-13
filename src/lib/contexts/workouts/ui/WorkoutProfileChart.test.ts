// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';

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
import type { WorkoutProfileDto } from '../application/queries/workout-profile';
import WorkoutProfileChart from './WorkoutProfileChart.svelte';

const ride: WorkoutProfileDto = {
	id: 'fixture',
	sport: 'ride',
	sportLabel: 'Ride',
	axis: 'percent',
	seconds: 240,
	samples: Array.from({ length: 240 }, (_, t) => ({
		t,
		target: { watts: null, percent: t < 60 ? 50 : 100, pace: null, hr: null },
		value: t < 60 ? 50 : 100,
		zone: t < 60 ? 1 : 4
	})),
	segments: [],
	bands: [
		{ zone: 1, from: 0, to: 55 },
		{ zone: 2, from: 55, to: 76 },
		{ zone: 3, from: 76, to: 91 },
		{ zone: 4, from: 91, to: 106 },
		{ zone: 5, from: 106, to: 121 },
		{ zone: 6, from: 121, to: 151 },
		{ zone: 7, from: 151, to: null }
	]
};

function render(props: {
	profile: WorkoutProfileDto;
	actual?: { t: readonly number[]; value: readonly (number | null)[] };
}) {
	const host = document.createElement('section');
	document.body.appendChild(host);
	const component = mount(WorkoutProfileChart, { target: host, props });
	flushSync();
	return {
		host,
		done() {
			unmount(component);
			host.remove();
		}
	};
}

it('renders a canvas and named zone legend without a chart library', () => {
	const chart = render({ profile: ride });
	const canvas = chart.host.querySelector('canvas')!;
	expect(canvas.getAttribute('aria-label')).toBe('Prescribed target profile');
	expect([...chart.host.querySelectorAll('.zones > span')]).toHaveLength(7);
	expect(chart.host.querySelector<HTMLButtonElement>('.legend button')!.getAttribute('aria-pressed')).toBe(
		'true'
	);
	chart.done();
});

it('keeps legend and keyboard controls operable', () => {
	const chart = render({ profile: ride });
	const button = chart.host.querySelector<HTMLButtonElement>('.legend button')!;
	button.click();
	flushSync();
	expect(button.getAttribute('aria-pressed')).toBe('false');
	const slider = chart.host.querySelector<HTMLElement>('.chart')!;
	slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
	flushSync();
	expect(slider.getAttribute('aria-valuenow')).not.toBe('0');
	chart.done();
});

it('renders actual overlay controls with its own series', () => {
	const chart = render({
		profile: ride,
		actual: { t: [0, 30, 60], value: [52, 48, 104] }
	});
	const labels = [...chart.host.querySelectorAll<HTMLButtonElement>('.legend button')].map(
		(button) => button.textContent?.trim()
	);
	expect(labels).toEqual(['Target', 'Actual']);
	chart.done();
});
