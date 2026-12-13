// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import '$lib/contexts/outdoor/domain/events';
import type { ImportSummary } from '$lib/contexts/outdoor/application/dto';
import type { Result } from '$lib/shared-kernel/types';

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

/** A real in-memory bus stands in for the composition root's; the component only listens. */
const bus = vi.hoisted(() => ({ current: null as EventBus | null }));
vi.mock('$lib/composition', () => ({
	get bus() {
		return bus.current;
	}
}));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));

const { flushSync, mount, unmount } = await import('svelte');
const { default: StravaImport } = await import('./StravaImport.svelte');

const done: ImportSummary = { imported: 3, duplicates: 0, skipped: 0, failed: 0, reasons: [] };

afterEach(() => {
	vi.useRealTimers();
	document.body.innerHTML = '';
});

/** Mount the import with a use case the test finishes by hand, then pick a file. */
async function start(name: string) {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
	bus.current = new EventBus();
	let finish: (result: Result<ImportSummary>) => void = () => {};
	const importActivities = vi.fn(
		() => new Promise<Result<ImportSummary>>((resolve) => (finish = resolve))
	);
	const host = document.body.appendChild(document.createElement('div'));
	const component = mount(StravaImport, { target: host, props: { importActivities } });
	const input = host.querySelector('input[type="file"]') as HTMLInputElement;
	Object.defineProperty(input, 'files', { value: [new File([new Uint8Array(4)], name)] });
	input.dispatchEvent(new Event('change', { bubbles: true }));
	// Let the file read settle so the use case is running and the bar is listening.
	await vi.waitFor(() => expect(importActivities).toHaveBeenCalled());
	flushSync();
	const text = (selector: string) => host.querySelector(selector)?.textContent?.trim() ?? null;
	const bar = () => host.querySelector('progress');
	return { host, component, finish, text, bar, emit: bus.current };
}

it('shows both phases of an archive with count, speed and time left', async () => {
	const { component, emit, text, bar, finish } = await start('export.zip');
	expect(text('#import-step')).toBe('Unpacking the archive...');
	expect(bar()).toBeNull();

	emit.emit('ImportDecoding', { done: 0, total: 400 });
	flushSync();
	expect(text('#import-step')).toBe('Step 1 of 2: Reading activity files');
	expect(bar()?.max).toBe(400);
	expect(bar()?.value).toBe(0);
	expect(text('.import-stats')).toContain('0 of 400 activities');
	expect(text('.import-stats')).toContain('Measuring speed...');

	vi.advanceTimersByTime(2_000);
	emit.emit('ImportDecoding', { done: 100, total: 400 });
	// Coalesced: nothing redraws until the redraw interval has passed.
	flushSync();
	expect(bar()?.value).toBe(0);
	vi.advanceTimersByTime(250);
	flushSync();
	expect(bar()?.value).toBe(100);
	expect(bar()?.getAttribute('aria-valuetext')).toBe('100 of 400 activities');
	expect(text('.import-stats')).toContain('50 activities/s');
	expect(text('.import-stats')).toContain('A few seconds left');

	emit.emit('ImportStarted', { total: 380 });
	flushSync();
	expect(text('#import-step')).toBe('Step 2 of 2: Saving activities');
	expect(bar()?.max).toBe(380);
	expect(bar()?.value).toBe(0);

	vi.advanceTimersByTime(10_000);
	emit.emit('ImportProgress', { done: 20, total: 380 });
	vi.advanceTimersByTime(250);
	flushSync();
	expect(text('.import-stats')).toContain('20 of 380 activities');
	expect(text('.import-stats')).toContain('2 activities/s');
	expect(text('.import-stats')).toContain('About 3 min left');

	finish({ ok: true, value: done });
	await vi.waitFor(() => {
		flushSync();
		expect(bar()).toBeNull();
	});
	expect(text('#import-step')).toBeNull();
	unmount(component);
});

it('shows a completed phase at once, without waiting for the redraw interval', async () => {
	const { component, emit, bar } = await start('export.zip');
	emit.emit('ImportDecoding', { done: 0, total: 3 });
	emit.emit('ImportDecoding', { done: 3, total: 3 });
	flushSync();
	expect(bar()?.value).toBe(3);
	unmount(component);
});

it('labels a single file without steps and stops listening once it ends', async () => {
	const { component, emit, text, bar, finish } = await start('ride.fit');
	expect(text('#import-step')).toBe('Reading the file...');
	emit.emit('ImportStarted', { total: 1 });
	flushSync();
	expect(text('#import-step')).toBe('Saving activities');
	expect(text('.import-stats')).toContain('0 of 1 activity');

	finish({ ok: true, value: { ...done, imported: 1 } });
	await vi.waitFor(() => {
		flushSync();
		expect(bar()).toBeNull();
	});
	emit.emit('ImportProgress', { done: 1, total: 1 });
	vi.advanceTimersByTime(250);
	flushSync();
	expect(bar()).toBeNull();
	unmount(component);
});
