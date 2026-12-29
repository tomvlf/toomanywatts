// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { observeHeight } from './height';

const element = (height: number) =>
	({ getBoundingClientRect: () => ({ height }) }) as HTMLElement;

describe('observeHeight', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('reads fractional heights and follows resize until stopped', () => {
		let resize: (() => void) | undefined;
		const disconnectObserver = vi.fn();
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(callback: () => void) {
					resize = callback;
				}
				observe = vi.fn();
				disconnect = disconnectObserver;
			}
		);
		const update = vi.fn();
		const stop = observeHeight(element(12.375), update);
		expect(update).toHaveBeenCalledWith(12.375);
		resize?.();
		expect(update).toHaveBeenCalledTimes(2);
		stop();
		expect(disconnectObserver).toHaveBeenCalledOnce();
	});

	it('still measures once when ResizeObserver is unavailable', () => {
		vi.stubGlobal('ResizeObserver', undefined);
		const update = vi.fn();
		const stop = observeHeight(element(20.5), update);
		expect(update).toHaveBeenCalledWith(20.5);
		expect(stop).not.toThrow();
	});
});
