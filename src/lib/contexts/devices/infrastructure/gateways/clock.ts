import type { DeviceClock } from '../../domain/ports';
export const browserClock: DeviceClock = {
	now: () => Date.now(),
	after(ms, run) {
		const timer = setTimeout(run, ms);
		return () => clearTimeout(timer);
	}
};
