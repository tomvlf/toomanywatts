// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { manualClock } from '../ports';
import { SimulatedTrainerGateway } from '../simulator';
import { reconnector, type ReconnectEvent } from './reconnector';

function setup() {
	const clock = manualClock();
	const gateway = SimulatedTrainerGateway({ clock });
	const events: ReconnectEvent['type'][] = [];
	const keeper = reconnector({
		gateway,
		deviceId: 'simulator',
		clock,
		onEvent: (e) => events.push(e.type)
	});
	return { clock, gateway, events, keeper };
}
it('retries at once, then backs off 1, 2 and 5 s until the link is back', async () => {
	const { clock, gateway, events, keeper } = setup();
	gateway.failConnects(3);
	keeper.lost();
	await clock.advance(0);
	expect(events).toEqual(['retrying']);
	await clock.advance(999);
	expect(events).toHaveLength(1);
	await clock.advance(1);
	await clock.advance(2000);
	expect(events).toEqual(['retrying', 'retrying', 'retrying']);
	await clock.advance(5000);
	expect(events.at(-1)).toBe('back');
	expect(gateway.connected).toBe(true);
});
it('stops retrying once closed and ignores duplicate losses', async () => {
	const { clock, gateway, events, keeper } = setup();
	gateway.failConnects(10);
	keeper.lost();
	keeper.lost();
	await clock.advance(0);
	keeper.close();
	await clock.advance(60_000);
	expect(events).toEqual(['retrying']);
	expect(keeper.closed).toBe(true);
	expect(gateway.connected).toBe(false);
});
