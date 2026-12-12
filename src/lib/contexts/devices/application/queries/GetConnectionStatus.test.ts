// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { fixture } from '../use-cases/ConnectDevice.test';
import { ConnectDevice } from '../use-cases/ConnectDevice';
import { GetConnectionStatus } from './GetConnectionStatus';
it('publishes live connection rows and saved devices', async () => {
	const { deps } = fixture();
	const status = GetConnectionStatus(deps);
	const seen: string[] = [];
	const stop = status.subscribe((rows) => seen.push(rows.map((r) => r.state).join()));
	await ConnectDevice(deps)('simulator', 'simulator');
	stop();
	expect(seen).toEqual(['', 'connecting', 'connected']);
	expect(status.list()).toMatchObject([{ protocol: 'simulator', state: 'connected', since: 1000 }]);
	expect(await status.saved()).toHaveLength(1);
});
