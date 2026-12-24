// SPDX-License-Identifier: Apache-2.0

/** Whole hours and minutes, rounded before the split so 119.7 minutes is 2 h, never "1 h 60". */
function split(minutes: number) {
	const whole = Math.round(minutes);
	return { h: Math.floor(whole / 60), m: whole % 60 };
}
const two = (value: number) => String(value).padStart(2, '0');

/** Minutes the way the Coach pages say them: "45 min", "4 h", "6 h 58", "--" when unknown. */
export function hours(minutes: number | null): string {
	if (minutes === null) return '--';
	const { h, m } = split(minutes);
	if (!h) return `${m} min`;
	return m ? `${h} h ${two(m)}` : `${h} h`;
}

/** The same in the least room, for a day's column: "45", "6:58", "--" when unknown. */
export function shortHours(minutes: number | null): string {
	if (minutes === null) return '--';
	const { h, m } = split(minutes);
	return h ? `${h}:${two(m)}` : `${m}`;
}
