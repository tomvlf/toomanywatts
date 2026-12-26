// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { browserLiveRides, ridesElsewhere } from './live-rides';

/** A minimal lock manager: a request holds its name until the callback's promise settles. */
function fakeLocks() {
	const held = new Map<string, number>();
	return {
		held,
		async request(name: string, callback: () => Promise<void>) {
			held.set(name, (held.get(name) ?? 0) + 1);
			try {
				return await callback();
			} finally {
				const count = (held.get(name) ?? 1) - 1;
				if (count) held.set(name, count);
				else held.delete(name);
			}
		},
		async query() {
			return { held: [...held.keys(), 'other-lock'].map((name) => ({ name })) };
		}
	};
}

it('reports a claimed ride as live until its claim is released', async () => {
	const locks = fakeLocks();
	const rides = browserLiveRides(() => locks as unknown as LockManager);
	const release = rides.claim('ride-1');
	await Promise.resolve();
	expect(await rides.live()).toEqual({ ok: true, value: new Set(['ride-1']) });
	release();
	await new Promise((resolve) => setTimeout(resolve));
	expect(await rides.live()).toEqual({ ok: true, value: new Set() });
});

it('reports a failed query instead of answering that nothing is recording', async () => {
	const rides = browserLiveRides(
		() =>
			({
				request: async () => {},
				query: async () => {
					throw new Error('denied');
				}
			}) as unknown as LockManager
	);
	expect(await rides.live()).toEqual({
		ok: false,
		error: 'Cannot tell which rides are still recording: Error: denied'
	});
});

it('claims and finds nothing without Web Locks', async () => {
	const rides = browserLiveRides(() => undefined);
	const release = rides.claim('ride-1');
	release();
	expect(await rides.live()).toEqual({ ok: true, value: new Set() });
});

it('follows rides in other tabs until their lock is free, whatever happened to the tab', async () => {
	const waiting = new Map<string, () => void>();
	let hear = (_: { data: unknown }) => {};
	const riding = ridesElsewhere(
		() =>
			({
				query: async () => ({ held: [{ name: 'tmw:ride:early' }, { name: 'other-lock' }] }),
				request: (name: string, _: unknown, granted: () => void) =>
					new Promise<void>((resolve) =>
						waiting.set(name, () => {
							granted();
							resolve();
						})
					)
			}) as unknown as LockManager,
		() => ({ addEventListener: (_: string, listener: never) => (hear = listener) }) as never
	);
	expect(riding()).toBe(false);
	await new Promise((resolve) => setTimeout(resolve));
	// A ride that started before this tab opened.
	expect(riding()).toBe(true);
	hear({ data: 'tmw:ride:later' });
	waiting.get('tmw:ride:early')!();
	expect(riding()).toBe(true);
	waiting.get('tmw:ride:later')!();
	expect(riding()).toBe(false);
});
