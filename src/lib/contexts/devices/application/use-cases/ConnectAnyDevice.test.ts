// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryDetector } from '../../domain/memory';
import { simulatedTrainer } from '../../domain/simulator';
import { ConnectAnyDevice, NO_DETECTION } from './ConnectAnyDevice';
import { fixture } from './ConnectDevice.test';

it('connects the picked device with the detected protocol and saves that protocol', async () => {
	const { deps, registry } = fixture();
	const detector = memoryDetector(ok({ device: simulatedTrainer, protocol: 'simulator' }));
	const result = await ConnectAnyDevice({ ...deps, detector })();
	expect(result).toMatchObject({ ok: true, value: { state: 'connected', protocol: 'simulator' } });
	expect(detector.picks).toBe(1);
	expect(await registry.list()).toMatchObject([{ id: 'simulator', protocol: 'simulator' }]);
});

it('reports a cancelled picker or an unsupported device without connecting anything', async () => {
	const { deps, board, registry } = fixture();
	const refused = err('This device offers no service Too Many Watts can use.');
	expect(await ConnectAnyDevice({ ...deps, detector: memoryDetector(refused) })()).toEqual(refused);
	expect(board.get('simulator')).toBeUndefined();
	expect(await registry.list()).toEqual([]);
});

it('releases the picked link when the connect is refused', async () => {
	const { deps, board } = fixture();
	// A device is already connected on this protocol, so the new pick is refused.
	board.set('simulator', { state: 'connected' });
	let released = 0;
	const detector = {
		...memoryDetector(ok({ device: simulatedTrainer, protocol: 'simulator' })),
		release: () => released++
	};
	const result = await ConnectAnyDevice({ ...deps, detector })();
	expect(result).toEqual(err('Disconnect the current device first.'));
	expect(released).toBe(1);
});

it('says how to continue when this browser cannot detect devices', async () => {
	const { deps } = fixture();
	expect(await ConnectAnyDevice(deps)()).toEqual(err(NO_DETECTION));
});
