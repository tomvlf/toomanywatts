// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StartSession } from '../../../riding/application/use-cases/StartSession';
import { browserClock } from './clock';

const noon = Date.parse('2026-01-01T12:00:00Z');
const hour = 3_600_000;
let release: (() => void) | undefined;

beforeEach(() => {
	vi.useFakeTimers({ now: noon });
});
afterEach(() => {
	release?.();
	vi.useRealTimers();
});

it('never goes back while a ride holds it, and follows the phone again afterwards', () => {
	release = browserClock.hold!();
	expect(browserClock.now()).toBe(noon);
	// The phone corrects itself: its clock was an hour fast.
	vi.setSystemTime(noon - hour);
	expect(browserClock.now()).toBe(noon);
	vi.setSystemTime(noon - hour + 5000);
	expect(browserClock.now()).toBe(noon + 5000);
	release();
	expect(browserClock.now()).toBe(noon - hour + 5000);
});

it('is not let go by a ride that ended before the current one began', () => {
	const old = browserClock.hold!();
	release = browserClock.hold!();
	browserClock.now();
	vi.setSystemTime(noon - hour);
	old();
	expect(browserClock.now()).toBe(noon);
});

it('keeps recording every second when the phone clock jumps back an hour', () => {
	release = browserClock.hold!();
	const session = StartSession(
		{ id: 'ride', recordingId: 'recording', sport: 'ride', mode: 'indoor' },
		browserClock
	);
	if (!session.ok) throw new Error(session.error);
	for (let second = 1; second <= 20; second++) {
		vi.setSystemTime(noon + second * 1000 - (second > 10 ? hour : 0));
		session.value.receive({
			at: browserClock.now(),
			power: 200,
			speed: null,
			cadence: null,
			hr: null
		});
		session.value.tick();
	}
	const { samples } = session.value;
	// At most the second of the jump itself is lost, and time only moves forward.
	expect(samples.length).toBeGreaterThanOrEqual(19);
	expect(samples.every((sample) => sample.power === 200)).toBe(true);
	expect(samples.every((sample, i) => !i || sample.at > samples[i - 1].at)).toBe(true);
	expect(samples.at(-1)!.at - noon).toBeLessThanOrEqual(20_000);
});
