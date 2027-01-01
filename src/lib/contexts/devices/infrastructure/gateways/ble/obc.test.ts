// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { manualClock } from '../../../domain/memory';
import type { ControllerPress } from '../../../domain/model';
import { FakeCharacteristic, FakeDevice, fakeBluetooth } from '../../__fixtures__/fake-bluetooth';
import { fromHex } from '../../acl/bytes';
import { OBC, OBC_BUTTON, encodeAppInfo } from '../../acl/obc';
import { OBC_APP, ObcGateway } from './obc';

function controller(options: { appInfo?: boolean; haptic?: boolean } = {}) {
	const buttons = new FakeCharacteristic();
	const appInfo = new FakeCharacteristic();
	const haptic = new FakeCharacteristic();
	const device = new FakeDevice('obc-1', 'Shifter', {
		[OBC.service]: {
			[OBC.buttonState]: buttons,
			...(options.appInfo !== false && { [OBC.appInfo]: appInfo }),
			...(options.haptic !== false && { [OBC.haptic]: haptic })
		}
	});
	const bluetooth = fakeBluetooth([device]);
	const gateway = ObcGateway({ clock: manualClock(), bluetooth: () => bluetooth.api });
	const presses: ControllerPress[] = [];
	const notices: (string | null)[] = [];
	gateway.onButton?.((press) => presses.push(press));
	gateway.onNotice?.((notice) => notices.push(notice));
	const connect = async () => {
		for await (const info of gateway.scan()) return gateway.connect(info.id);
		throw new Error('nothing picked');
	};
	return { gateway, buttons, appInfo, haptic, bluetooth, presses, notices, connect };
}

describe('OpenBikeControl gateway', () => {
	it('offers the OBC service in the picker and connects a controller without readings or control', async () => {
		const c = controller();
		expect(await c.connect()).toMatchObject({
			ok: true,
			value: { protocol: 'obc', device: { kind: 'controller', name: 'Shifter' } }
		});
		expect(c.bluetooth.requests[0].filters).toEqual([{ services: [OBC.service] }]);
		const caps = c.gateway.getCapabilities();
		expect([caps.erg, caps.resistance, caps.slope, caps.speed, caps.incline]).toEqual([
			false,
			false,
			false,
			false,
			false
		]);
		expect(await c.gateway.setErgTarget(200)).toMatchObject({ ok: false });
	});

	it('tells the controller which buttons TMW handles', async () => {
		const c = controller();
		await c.connect();
		const expected = encodeAppInfo(OBC_APP.id, OBC_APP.version, Object.values(OBC_BUTTON));
		expect(expected.ok && c.appInfo.writes).toEqual([expected.ok && expected.value]);
		expect(c.notices.at(-1) ?? null).toBeNull();
	});

	it('publishes the press edge only, and drops malformed messages', async () => {
		const c = controller();
		await c.connect();
		expect(c.buttons.notifying).toBe(true);
		c.buttons.push(fromHex('01 01 01'));
		c.buttons.push(fromHex('01 01 01'));
		c.buttons.push(fromHex('01 01 00 30 01'));
		c.buttons.push(fromHex('01 01'));
		c.buttons.push(fromHex('01 03 0c'));
		expect(c.presses).toEqual([
			{ button: 0x01, value: 1 },
			{ button: 0x30, value: 1 },
			{ button: 0x03, value: 11 }
		]);
	});

	it('stops publishing after a user disconnect', async () => {
		const c = controller();
		await c.connect();
		await c.gateway.disconnect();
		c.buttons.push(fromHex('01 02 01'));
		expect(c.presses).toEqual([]);
	});

	it('vibrates on request, and says so when it cannot', async () => {
		const c = controller();
		expect(await c.gateway.haptic?.('single')).toEqual({
			ok: false,
			error: 'No controller is connected.'
		});
		await c.connect();
		expect(await c.gateway.haptic?.('single')).toEqual({ ok: true, value: undefined });
		expect([...c.haptic.writes[0]!]).toEqual([0x03, 0x01, 0x00, 0x80]);

		const plain = controller({ haptic: false, appInfo: false });
		expect((await plain.connect()).ok).toBe(true);
		expect(await plain.gateway.haptic?.('single')).toEqual({
			ok: false,
			error: 'This device cannot vibrate.'
		});
		// Without App Info the controller still sends every button; the rider is told once.
		expect(plain.notices.at(-1)).toMatch(/^The controller did not take the button list: /);
		plain.buttons.push(fromHex('01 02 01'));
		expect(plain.presses).toEqual([{ button: 0x02, value: 1 }]);
	});
});
