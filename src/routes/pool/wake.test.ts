// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { ScreenWakeGateway } from '$lib/contexts/riding/domain/ports';
import { togglePoolWake } from './wake';

describe('togglePoolWake', () => {
	it('asks only from the explicit toggle and releases on the next toggle', async () => {
		const release = vi.fn();
		const hold = vi.fn(async () => ok({ release }));
		const gateway: ScreenWakeGateway = { hold };
		expect(hold).not.toHaveBeenCalled();
		const first = await togglePoolWake(null, gateway, () => {});
		expect(first.ok && first.value).toEqual({ release });
		expect(hold).toHaveBeenCalledTimes(1);
		expect(release).not.toHaveBeenCalled();
		const second = await togglePoolWake(first.ok ? first.value : null, gateway, () => {});
		expect(second).toEqual(ok(null));
		expect(release).toHaveBeenCalledTimes(1);
		expect(hold).toHaveBeenCalledTimes(1);
	});

	it('keeps a refusal visible and does not invent a hold', async () => {
		const result = await togglePoolWake(null, { hold: async () => err('denied') }, () => {});
		expect(result).toEqual(err('denied'));
	});
});
