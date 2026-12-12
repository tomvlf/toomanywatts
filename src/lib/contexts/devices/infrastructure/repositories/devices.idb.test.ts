// SPDX-License-Identifier: Apache-2.0
import { it, expect, vi } from 'vitest';
import { memoryRecords } from '../../../persistence/domain/memory';
import type { SavedDevice } from '../../domain/model';
import { deviceRegistry } from './devices.idb';
const device = (id: string): SavedDevice => ({
	id,
	name: id,
	kind: 'hr',
	protocols: ['hrs'],
	protocol: 'hrs',
	lastConnectedAt: 1
});
it('batches saves made in one tick into a single write', async () => {
	const store = memoryRecords<SavedDevice>();
	const putAll = vi.spyOn(store, 'putAll');
	const registry = deviceRegistry(store);
	await Promise.all([
		registry.save(device('a')),
		registry.save(device('b')),
		registry.save(device('a'))
	]);
	expect(putAll).toHaveBeenCalledTimes(1);
	expect((await registry.list()).map((d) => d.id)).toEqual(['a', 'b']);
	await registry.forget('a');
	expect((await registry.list()).map((d) => d.id)).toEqual(['b']);
});
