// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { nativeScreenWake, type ScreenOnPlugin, type WakePage } from './screen-wake-native';

/** A scripted screen-on plugin recording every call. */
function fakePlugin(options: { refuse?: boolean; throw?: boolean } = {}) {
	const calls: boolean[] = [];
	const plugin: ScreenOnPlugin = {
		setScreenOn: ({ on }) => {
			calls.push(on);
			if (options.throw) return Promise.reject(new Error('bridge dead'));
			if (options.refuse && on)
				return Promise.resolve({ ok: false as const, error: { message: 'battery saver' } });
			return Promise.resolve({ ok: true as const });
		}
	};
	return { plugin, calls };
}

/** A page double recording visibility listeners. */
function fakePage(state = 'visible') {
	const listeners: (() => void)[] = [];
	const page: WakePage = {
		visibilityState: state,
		addEventListener: (_type, listener) => listeners.push(listener),
		removeEventListener: (_type, listener) => {
			const index = listeners.indexOf(listener);
			if (index >= 0) listeners.splice(index, 1);
		}
	};
	return { page, fire: () => listeners.forEach((listener) => listener()) };
}

describe('nativeScreenWake', () => {
	it('holds the screen on and releases it idempotently', async () => {
		const { plugin, calls } = fakePlugin();
		const { page } = fakePage();
		const gateway = nativeScreenWake(plugin, () => page);
		const held = await gateway.hold(() => {});
		expect(held.ok).toBe(true);
		if (!held.ok) return;
		expect(calls).toEqual([true]);
		held.value.release();
		held.value.release();
		await Promise.resolve();
		expect(calls).toEqual([true, false]);
	});

	it('reports a refusal without holding', async () => {
		const { plugin } = fakePlugin({ refuse: true });
		const gateway = nativeScreenWake(plugin, () => undefined);
		const held = await gateway.hold(() => {});
		expect(held).toEqual({ ok: false, error: 'Cannot keep the screen on: battery saver' });
	});

	it('reports a broken bridge instead of throwing', async () => {
		const { plugin } = fakePlugin({ throw: true });
		const gateway = nativeScreenWake(plugin, () => undefined);
		const held = await gateway.hold(() => {});
		expect(held.ok).toBe(false);
	});

	it('takes the hold again when the page becomes visible and reports failures', async () => {
		const { plugin, calls } = fakePlugin();
		const { page, fire } = fakePage();
		const gateway = nativeScreenWake(plugin, () => page);
		const reported: string[] = [];
		const held = await gateway.hold((message) => reported.push(message));
		if (!held.ok) return;
		fire();
		await Promise.resolve();
		expect(calls).toEqual([true, true]);
		held.value.release();
		fire();
		await Promise.resolve();
		// A released hold does not reacquire.
		expect(calls).toEqual([true, true, false]);
		expect(reported).toEqual([]);
	});

	it('does not reacquire while the page is hidden', async () => {
		const { plugin, calls } = fakePlugin();
		const { page, fire } = fakePage('hidden');
		const gateway = nativeScreenWake(plugin, () => page);
		const held = await gateway.hold(() => {});
		if (!held.ok) return;
		fire();
		await Promise.resolve();
		expect(calls).toEqual([true]);
		held.value.release();
	});
});
