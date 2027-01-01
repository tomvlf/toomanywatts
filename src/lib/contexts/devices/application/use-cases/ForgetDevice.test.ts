// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { memoryRegistry } from '../../domain/memory';
import { ForgetDevice } from './ForgetDevice';
it('forgets a remembered device', async () => {
	const device = {
		id: 'a',
		name: 'Strap',
		kind: 'hr',
		protocols: ['hrs'],
		protocol: 'hrs',
		lastConnectedAt: 1
	} as const;
	const registry = memoryRegistry([device]);
	await ForgetDevice({ registry })('a');
	expect(await registry.list()).toEqual([]);
});
