// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { manualClock } from '../memory';
import { SimulatedTrainerGateway } from '../simulator';
import { reconnector, Reconnector, RETRY_BACKOFF_MS, type ReconnectEvent } from './reconnector';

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

it('retries at once, then backs off on the doubling schedule until the link is back', async () => {
	const { clock, gateway, events, keeper } = setup();
	gateway.failConnects(3);
	keeper.lost();
	await clock.advance(0);
	expect(events).toEqual(['retrying']);
	// First backoff is 1500 ms: nothing happens before it elapses.
	await clock.advance(1499);
	expect(events).toHaveLength(1);
	await clock.advance(1);
	// Second attempt fails; next wait is 3000 ms.
	await clock.advance(3000);
	expect(events).toEqual(['retrying', 'retrying', 'retrying']);
	// Third failure waits 6000 ms, then the fourth attempt succeeds.
	await clock.advance(6000);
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

it('caps the backoff at the final schedule entry', async () => {
	const clock = manualClock();
	const gateway = SimulatedTrainerGateway({ clock });
	const waits: number[] = [];
	const keeper = new Reconnector({
		gateway,
		deviceId: 'simulator',
		clock,
		onEvent: (e) => {
			if (e.type === 'retrying') waits.push(e.inMs);
		}
	});
	gateway.failConnects(10);
	keeper.lost();
	// Run through enough attempts to exceed the schedule length.
	for (let i = 0; i < RETRY_BACKOFF_MS.length + 2; i++) {
		await clock.advance(0);
		await clock.advance(30_000);
	}
	// Every wait after the schedule is exhausted equals the final entry.
	const tail = waits.slice(RETRY_BACKOFF_MS.length);
	expect(tail.length).toBeGreaterThan(0);
	for (const wait of tail) expect(wait).toBe(RETRY_BACKOFF_MS[RETRY_BACKOFF_MS.length - 1]);
	keeper.close();
});

it('rejects an empty backoff schedule', () => {
	const clock = manualClock();
	const gateway = SimulatedTrainerGateway({ clock });
	expect(
		() =>
			new Reconnector({
				gateway,
				deviceId: 'simulator',
				clock,
				onEvent: () => {},
				backoffMs: []
			})
	).toThrow('Backoff schedule must not be empty.');
});
