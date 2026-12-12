// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { fixture } from './ConnectDevice.test';
import { ConnectDevice } from './ConnectDevice';
import { SetTrainerMode } from './SetTrainerMode';
it('sets ERG, resistance and slope on the connected trainer', async () => {
	const { sim, board, deps } = fixture();
	expect(await SetTrainerMode(deps)('erg', 200)).toEqual({
		ok: false,
		error: 'No connected trainer supports ERG target.'
	});
	await ConnectDevice(deps)('simulator', 'simulator');
	for (const [mode, value] of [
		['erg', 200],
		['resistance', 40],
		['slope', -2.5]
	] as const) {
		expect((await SetTrainerMode(deps)(mode, value)).ok).toBe(true);
		expect(sim.target).toEqual({ mode, value });
		expect(board.get('simulator')?.control).toEqual({ mode, value });
	}
});
it('validates targets and publishes trainer rejections', async () => {
	const { sim, board, deps, events } = fixture();
	await ConnectDevice(deps)('simulator', 'simulator');
	expect((await SetTrainerMode(deps)('erg', -5)).ok).toBe(false);
	sim.reject('Not permitted.');
	expect(await SetTrainerMode(deps)('erg', 200)).toEqual({ ok: false, error: 'Not permitted.' });
	expect(events.at(-1)).toBe('ControlRejected:Not permitted.');
	expect(board.get('simulator')?.control).toBeNull();
});
