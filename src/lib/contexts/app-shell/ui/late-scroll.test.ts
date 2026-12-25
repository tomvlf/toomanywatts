// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scrollWhenHighEnough } from './late-scroll';

let resized: () => void;
let disconnect: ReturnType<typeof vi.fn<() => void>>;
/** Let the page grow, as a list does when its data arrives. */
function grow(height: number) {
	vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(height);
	resized();
}

describe('late scroll', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		disconnect = vi.fn<() => void>();
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe = vi.fn();
				disconnect = disconnect;
				constructor(callback: () => void) {
					resized = callback;
				}
			}
		);
		vi.stubGlobal('innerHeight', 800);
		vi.stubGlobal('scrollTo', vi.fn());
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('waits for the height, then scrolls once', () => {
		scrollWhenHighEnough(900, document.body);
		grow(1000);
		expect(scrollTo).not.toHaveBeenCalled();
		grow(2400);
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 900, behavior: 'instant' });
		expect(disconnect).toHaveBeenCalled();
	});

	it('gives way to the reader', () => {
		scrollWhenHighEnough(900, document.body);
		dispatchEvent(new Event('wheel'));
		expect(disconnect).toHaveBeenCalledOnce();
	});

	it('gives up after five seconds, or when told to', () => {
		scrollWhenHighEnough(900, document.body);
		vi.advanceTimersByTime(5000);
		expect(disconnect).toHaveBeenCalledOnce();
		scrollWhenHighEnough(900, document.body)();
		expect(disconnect).toHaveBeenCalledTimes(2);
	});
});
