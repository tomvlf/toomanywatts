// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { register } from './register';

/** A container that already controls the page and has a new version waiting. */
function browser() {
	const worker = Object.assign(new EventTarget(), { state: 'installed', postMessage: vi.fn() });
	const registration = Object.assign(new EventTarget(), {
		waiting: worker as unknown,
		installing: null as unknown,
		active: {}
	});
	const container = Object.assign(new EventTarget(), {
		controller: {},
		register: vi.fn(async () => registration),
		ready: Promise.resolve({ active: { postMessage: vi.fn() } })
	});
	const reload = vi.fn();
	vi.stubGlobal('navigator', { serviceWorker: container });
	vi.stubGlobal('location', { reload });
	const from = (data: unknown) => container.dispatchEvent(new MessageEvent('message', { data }));
	const takeOver = () => container.dispatchEvent(new Event('controllerchange'));
	return { worker, registration, reload, from, takeOver };
}

/** Register and keep what the shell was told about updates. */
async function shell(bus = new EventBus()) {
	const told = { apply: undefined as (() => void) | undefined, refused: 0, replaced: 0 };
	await register(bus, {
		waiting: (apply) => (told.apply = apply),
		refused: () => told.refused++,
		replaced: () => told.replaced++
	});
	return told;
}

afterEach(() => vi.unstubAllGlobals());

it('offers a waiting update and asks it to take over only when applied', async () => {
	const { worker } = browser();
	const told = await shell();
	expect(worker.postMessage).not.toHaveBeenCalled();
	told.apply?.();
	expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
});

it('offers an update installed during this visit', async () => {
	const { worker, registration } = browser();
	registration.waiting = null;
	const told = await shell();
	expect(told.apply).toBeUndefined();
	registration.installing = worker;
	registration.dispatchEvent(new Event('updatefound'));
	worker.dispatchEvent(new Event('statechange'));
	told.apply?.();
	expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
});

it('reloads once the applied update controls the page, and not before', async () => {
	const { reload, takeOver } = browser();
	const told = await shell();
	takeOver();
	expect(reload).not.toHaveBeenCalled();
	told.apply?.();
	expect(reload).not.toHaveBeenCalled();
	takeOver();
	expect(reload).toHaveBeenCalledOnce();
});

it('reports a refused update and drops its reload, so no later takeover reloads the tab', async () => {
	const { reload, from, takeOver } = browser();
	const bus = new EventBus();
	const errors: string[] = [];
	bus.on('pwa:error', (message) => errors.push(message));
	const told = await shell(bus);
	told.apply?.();
	from({ type: 'UPDATE_REFUSED' });
	expect(told.refused).toBe(1);
	expect(errors).toEqual([]);
	takeOver();
	expect(reload).not.toHaveBeenCalled();
});

it('tells a tab that another tab replaced its version, without reloading it', async () => {
	const { reload, takeOver } = browser();
	const told = await shell();
	takeOver();
	expect(told.replaced).toBe(1);
	expect(reload).not.toHaveBeenCalled();
});

it('does not count the first install taking control as a replaced version', async () => {
	const { takeOver } = browser();
	(navigator.serviceWorker as { controller: unknown }).controller = null;
	const told = await shell();
	takeOver();
	expect(told.replaced).toBe(0);
	takeOver();
	expect(told.replaced).toBe(1);
});

it('reloads the tab that applied the update instead of calling it replaced', async () => {
	const { reload, takeOver } = browser();
	const told = await shell();
	told.apply?.();
	takeOver();
	expect(reload).toHaveBeenCalledOnce();
	expect(told.replaced).toBe(0);
});

it('keeps cache failures as offline-support errors', async () => {
	const { from } = browser();
	const bus = new EventBus();
	const errors: string[] = [];
	bus.on('pwa:error', (message) => errors.push(message));
	const told = await shell(bus);
	from({ type: 'CACHE_ERROR', message: 'Quota exceeded' });
	expect(errors).toEqual(['Quota exceeded']);
	expect(told.refused).toBe(0);
});
