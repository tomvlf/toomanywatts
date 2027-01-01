// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { manualClock } from '../../../domain/memory';
import { fakeBluetooth, FakeCharacteristic, FakeDevice } from '../../__fixtures__/fake-bluetooth';
import { ObcGateway } from './obc';
import { OBC } from '../../acl/obc';

it('drops a connect that succeeds after its deadline instead of counting every press twice', async () => {
	const clock = manualClock();
	const buttons = new FakeCharacteristic();
	const device = new FakeDevice('c', 'Click', { [OBC.service]: { [OBC.buttonState]: buttons } });
	const real = device.gatt.connect;
	const waiting: (() => void)[] = [];
	(device.gatt as { connect: unknown }).connect = () =>
		new Promise((resolve) => waiting.push(() => void real().then(resolve)));
	const gateway = ObcGateway({ clock, bluetooth: () => fakeBluetooth([device]).api });
	const presses: unknown[] = [];
	gateway.onButton!((p) => presses.push(p));
	const first = gateway.connect('c');
	await clock.advance(1);
	await clock.advance(20_000);
	expect((await first).ok).toBe(false);
	const second = gateway.connect('c');
	await clock.advance(1000);
	waiting.forEach((go) => go());
	for (let i = 0; i < 5; i++) await clock.advance(1);
	expect((await second).ok).toBe(true);
	buttons.push([1, 1, 1]);
	expect(presses).toHaveLength(1);
});

it('releases a device that answers after its deadline when nobody tries it again', async () => {
	const clock = manualClock();
	const device = new FakeDevice('c', 'Click', {
		[OBC.service]: { [OBC.buttonState]: new FakeCharacteristic() }
	});
	const real = device.gatt.connect;
	let answer = () => {};
	(device.gatt as { connect: unknown }).connect = () =>
		new Promise((resolve) => (answer = () => void real().then(resolve)));
	const gateway = ObcGateway({ clock, bluetooth: () => fakeBluetooth([device]).api });
	const pending = gateway.connect('c');
	await clock.advance(1);
	await clock.advance(20_000);
	expect((await pending).ok).toBe(false);
	answer();
	for (let i = 0; i < 5; i++) await clock.advance(1);
	expect(device.gatt.connected).toBe(false);
});

it('stays disconnected when the rider disconnects while the link is still being made', async () => {
	const clock = manualClock();
	const device = new FakeDevice('c', 'Click', {
		[OBC.service]: { [OBC.buttonState]: new FakeCharacteristic() }
	});
	const real = device.gatt.connect;
	let answer = () => {};
	(device.gatt as { connect: unknown }).connect = () =>
		new Promise((resolve) => (answer = () => void real().then(resolve)));
	const gateway = ObcGateway({ clock, bluetooth: () => fakeBluetooth([device]).api });
	const pending = gateway.connect('c');
	await clock.advance(1);
	await gateway.disconnect();
	answer();
	expect((await pending).ok).toBe(false);
	expect(device.gatt.connected).toBe(false);
});
