// SPDX-License-Identifier: Apache-2.0
// What the keys of a slider do, shared by the day and the duration.

const BY: Readonly<Record<string, number>> = {
	ArrowLeft: -1,
	ArrowDown: -1,
	ArrowRight: 1,
	ArrowUp: 1,
	PageDown: -10,
	PageUp: 10
};
/** The step a key moves to between 0 and `last`; null for a key that is not the slider's. */
export function keyStep(key: string, step: number, last: number): number | null {
	if (key === 'Home') return 0;
	if (key === 'End') return last;
	const by = BY[key];
	return by === undefined ? null : Math.min(last, Math.max(0, step + by));
}
/** The step under a pointer `at` pixels along `length`. */
export const stepAt = (at: number, length: number, last: number) =>
	length > 0 ? Math.round(Math.min(1, Math.max(0, at / length)) * last) : 0;
