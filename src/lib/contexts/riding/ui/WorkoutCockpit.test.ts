// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import type { WorkoutController, WorkoutSnapshot } from '../application/use-cases/RunWorkout';
import { startRun, view, type WorkoutPlan } from '../domain/workout-run';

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
const { default: WorkoutCockpit } = await import('./WorkoutCockpit.svelte');

afterEach(() => {
	document.body.innerHTML = '';
});

const plan: WorkoutPlan = {
	workoutId: 'workout-1',
	ftp: 200,
	steps: [
		{
			seconds: 60,
			phase: 'steady',
			from: { watts: 100, percent: null, pace: null, hr: null },
			to: { watts: 100, percent: null, pace: null, hr: null },
			cadence: 90
		}
	]
};

function snapshot(trainer: WorkoutSnapshot['trainer'] = { sent: null, error: null }) {
	const started = startRun(plan);
	if (!started.ok) throw new Error(started.error);
	return {
		view: view(started.value),
		bailout: { active: false, streak: 0, sensed: true },
		trainer,
		log: []
	} satisfies WorkoutSnapshot;
}

function show(trainer?: WorkoutSnapshot['trainer']) {
	const host = document.body.appendChild(document.createElement('div'));
	mount(WorkoutCockpit, {
		target: host,
		props: {
			controller: {} as WorkoutController,
			snapshot: snapshot(trainer),
			steps: plan.steps,
			power: 100,
			unit: 'watts',
			onerg: vi.fn()
		}
	});
	flushSync();
	return host;
}

it('stays silent while the trainer answers', () => {
	expect(show().querySelector('[role="alert"]')).toBeNull();
});

it('reports a trainer refusal as an alert', () => {
	const host = show({ sent: null, error: 'Not permitted' });
	const alert = host.querySelector('[role="alert"]');
	expect(alert?.textContent).toContain('Not permitted');
});
