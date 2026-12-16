// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { PERSIST_REQUEST_KEY, localPersistRequestLog } from './persist-request.local';

const fakeStorage = (initial: Record<string, string> = {}) => {
	const items = new Map(Object.entries(initial));
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value)
	};
};

it('round-trips the last request under one key', () => {
	const storage = fakeStorage();
	const log = localPersistRequestLog(() => storage);
	expect(log.read()).toEqual(ok(null));
	expect(log.write({ granted: false, at: 5 })).toEqual(ok(undefined));
	expect(storage.getItem(PERSIST_REQUEST_KEY)).toBe('{"granted":false,"at":5}');
	expect(log.read()).toEqual(ok({ granted: false, at: 5 }));
});

it('treats malformed values as never asked', () => {
	for (const raw of ['nope', '{"granted":"yes","at":1}', '{"granted":true}', 'null']) {
		const log = localPersistRequestLog(() => fakeStorage({ [PERSIST_REQUEST_KEY]: raw }));
		expect(log.read()).toEqual(ok(null));
	}
});

it('reports blocked storage instead of pretending', () => {
	const blocked = localPersistRequestLog(() => {
		throw new Error('blocked');
	});
	expect(blocked.read().ok).toBe(false);
	expect(blocked.write({ granted: true, at: 1 }).ok).toBe(false);
	expect(localPersistRequestLog(() => undefined).read().ok).toBe(false);
});
