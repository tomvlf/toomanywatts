// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { fixedLocation } from '../../domain/ports';
import { err } from '$lib/shared-kernel/types';
import { CheckLocation } from './CheckLocation';
it('does not invent a position after permission denial', async () => {
	const locate = CheckLocation(fixedLocation(err('Permission denied')));
	expect(await locate()).toEqual({ ok: false, error: 'Permission denied' });
});
