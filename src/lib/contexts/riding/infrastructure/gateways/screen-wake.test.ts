// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { browserScreenWake } from './screen-wake';

/** A wake lock API whose sentinels the test can drop, as the browser does on a hidden page. */
function fakeWakeLock(refuse: string | null = null) {
	const sentinels: { released: boolean; release(): Promise<void> }[] = [];
	return {
		sentinels,
		refuse,
		async request() {
			if (this.refuse) throw new DOMException(this.refuse, 'NotAllowedError');
			const sentinel = {
				released: false,
				async release() {
					sentinel.released = true;
				}
			};
			sentinels.push(sentinel);
			return sentinel;
		}
	};
}

function fakePage() {
	const listeners = new Set<() => void>();
	return {
		visibilityState: 'visible' as DocumentVisibilityState,
		addEventListener: (_: string, listener: () => void) => void listeners.add(listener),
		removeEventListener: (_: string, listener: () => void) => void listeners.delete(listener),
		listeners,
		show() {
			this.visibilityState = 'visible';
			for (const listener of listeners) listener();
		}
	};
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it('holds the screen on, takes the lock again after the page was hidden, and releases it', async () => {
	const api = fakeWakeLock();
	const page = fakePage();
	const reports: string[] = [];
	const held = await browserScreenWake(
		() => api,
		() => page as unknown as Document
	).hold((message) => reports.push(message));
	if (!held.ok) throw Error(held.error);
	expect(api.sentinels).toHaveLength(1);
	// The browser drops the lock while the page is hidden.
	api.sentinels[0].released = true;
	page.show();
	await settle();
	expect(api.sentinels).toHaveLength(2);
	held.value.release();
	expect(api.sentinels[1].released).toBe(true);
	expect(page.listeners.size).toBe(0);
	expect(reports).toEqual([]);
});

it('reports a refused reacquisition instead of throwing', async () => {
	const api = fakeWakeLock();
	const page = fakePage();
	const reports: string[] = [];
	const held = await browserScreenWake(
		() => api,
		() => page as unknown as Document
	).hold((message) => reports.push(message));
	if (!held.ok) throw Error(held.error);
	api.sentinels[0].released = true;
	api.refuse = 'Battery saver is on';
	page.show();
	await settle();
	expect(reports).toEqual(['Cannot keep the screen on: Battery saver is on']);
});

it('says so when the browser has no wake lock or refuses it', async () => {
	expect(await browserScreenWake(() => undefined).hold(() => {})).toEqual({
		ok: false,
		error: 'This browser cannot keep the screen on.'
	});
	const refused = await browserScreenWake(
		() => fakeWakeLock('Battery saver is on'),
		() => fakePage() as unknown as Document
	).hold(() => {});
	expect(refused).toEqual({ ok: false, error: 'Cannot keep the screen on: Battery saver is on' });
});
