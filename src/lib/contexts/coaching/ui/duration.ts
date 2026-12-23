// SPDX-License-Identifier: Apache-2.0

/** Minutes the way the plan setup says them: "45 min", "4 h" or "6 h 58". */
export function hours(minutes: number): string {
	const whole = Math.round(minutes);
	if (whole < 60) return `${whole} min`;
	const rest = whole % 60;
	return `${Math.floor(whole / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}

/** The same in the least room, for a day's column: "45" or "6:58". */
export function shortHours(minutes: number): string {
	const whole = Math.round(minutes);
	return whole < 60
		? String(whole)
		: `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
