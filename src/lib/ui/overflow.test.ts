// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { overflowWhenNeeded } from './overflow';

const element = (clientHeight: number, scrollHeight: number) => ({
	clientHeight,
	scrollHeight,
	dataset: {} as { overflow?: string },
	children: []
});

describe('overflowWhenNeeded', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('ignores one rounded pixel but keeps real overflow scrollable until stopped', () => {
		let resize: (() => void) | undefined;
		let mutate: (() => void) | undefined;
		const disconnectResize = vi.fn();
		const disconnectMutations = vi.fn();
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(callback: () => void) {
					resize = callback;
				}
				observe = vi.fn();
				disconnect = disconnectResize;
			}
		);
		vi.stubGlobal(
			'MutationObserver',
			class {
				constructor(callback: () => void) {
					mutate = callback;
				}
				observe = vi.fn();
				disconnect = disconnectMutations;
			}
		);
		const fake = element(158, 159);
		const action = overflowWhenNeeded(fake as unknown as HTMLElement);
		expect(fake.dataset.overflow).toBe('clip');
		fake.scrollHeight = 160;
		resize?.();
		expect(fake.dataset.overflow).toBe('auto');
		fake.scrollHeight = 159;
		mutate?.();
		expect(fake.dataset.overflow).toBe('clip');
		action.destroy();
		expect(disconnectResize).toHaveBeenCalledOnce();
		expect(disconnectMutations).toHaveBeenCalledOnce();
	});

	it('leaves the stylesheet fallback alone when ResizeObserver is unavailable', () => {
		vi.stubGlobal('ResizeObserver', undefined);
		const fake = element(100, 100);
		const action = overflowWhenNeeded(fake as unknown as HTMLElement);
		expect(fake.dataset.overflow).toBeUndefined();
		expect(action.destroy).not.toThrow();
	});
});
