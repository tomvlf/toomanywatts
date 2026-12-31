// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { PENDING_OAUTH_KEY, localPendingOAuthStore } from './oauth-pending.local';

function memoryStorage(initial: Record<string, string> = {}) {
	const items = new Map(Object.entries(initial));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	};
}

const attempt = {
	state: 'state-1',
	verifier: 'verifier-1',
	redirectUri: 'https://app.example/settings/intervals/callback',
	createdAt: 5
};

describe('localPendingOAuthStore', () => {
	it('keeps the sessionStorage key stable and dies with the tab', () => {
		expect(PENDING_OAUTH_KEY).toBe('tmw.intervals.oauth-pending');
	});

	it('round-trips one attempt and clears it', () => {
		const storage = memoryStorage();
		const store = localPendingOAuthStore(() => storage);
		expect(store.read()).toEqual(ok(null));
		expect(store.write(attempt)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(attempt));
		expect(store.clear()).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(null));
		expect(storage.items.has(PENDING_OAUTH_KEY)).toBe(false);
	});

	it('reads a corrupt or partial entry as no attempt', () => {
		for (const raw of [
			'{',
			'7',
			JSON.stringify({ state: 's', verifier: 'v' }),
			JSON.stringify({ ...attempt, createdAt: 'x' }),
			JSON.stringify({ ...attempt, redirectUri: '' })
		]) {
			expect(
				localPendingOAuthStore(() => memoryStorage({ [PENDING_OAUTH_KEY]: raw })).read()
			).toEqual(ok(null));
		}
	});

	it('reports unavailable or blocked storage instead of faking an attempt', () => {
		const missing = localPendingOAuthStore(() => undefined);
		expect(missing.read().ok).toBe(false);
		expect(missing.write(attempt).ok).toBe(false);
		const blocked = localPendingOAuthStore(() => ({
			getItem: () => {
				throw new DOMException('denied', 'SecurityError');
			},
			setItem: () => {
				throw new DOMException('full', 'QuotaExceededError');
			},
			removeItem: () => {}
		}));
		expect(blocked.read().ok).toBe(false);
		expect(blocked.write(attempt).ok).toBe(false);
	});
});

describe('localPendingOAuthStore failure paths', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('reports a throwing storage getter', () => {
		const store = localPendingOAuthStore(() => {
			throw new Error('denied');
		});
		expect(store.read().ok).toBe(false);
		expect(store.write(attempt).ok).toBe(false);
	});

	it('reports a removeItem failure on clear', () => {
		const store = localPendingOAuthStore(() => ({
			getItem: () => null,
			setItem: () => {},
			removeItem: () => {
				throw new DOMException('denied', 'SecurityError');
			}
		}));
		expect(store.clear().ok).toBe(false);
	});

	it('reports unavailable browser storage on clear', () => {
		expect(localPendingOAuthStore(() => undefined).clear().ok).toBe(false);
	});

	it('reports unavailable browser storage when constructed without one', () => {
		vi.stubGlobal('sessionStorage', undefined);
		expect(localPendingOAuthStore().read().ok).toBe(false);
	});
});
