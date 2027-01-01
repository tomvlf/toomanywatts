// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads what somebody typed in the "Your swim" sheet.
 */

/** The longest swim that can be typed: a whole day. */
const DAY_SECONDS = 86_400;

/** Whole metres such as "1500", "1,500" or "1.500"; null when it is not a distance. */
export function parseMetres(text: string): number | null {
	const typed = text.trim();
	if (!/^(\d+|\d{1,3}([.,\s]\d{3})+)$/.test(typed)) return null;
	return Number(typed.replace(/\D/g, '')) || null;
}

/** Seconds from "0:45" (hours and minutes), "1:02:30" or only minutes such as "45"; null otherwise. */
export function parseSwimTime(text: string): number | null {
	const typed = /^(?:(\d{1,2}):([0-5]?\d)(?::([0-5]?\d))?|(\d{1,3}))$/.exec(text.trim());
	if (!typed) return null;
	const [, hours = 0, minutes = 0, seconds = 0, only = 0] = typed;
	const total = Number(hours) * 3600 + (Number(minutes) + Number(only)) * 60 + Number(seconds);
	return total > 0 && total <= DAY_SECONDS ? total : null;
}

/** A time as the sheet writes it, such as "0:45". */
export function swimTimeText(seconds: number): string {
	const minutes = Math.round(seconds / 60);
	return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** A moment as the date field of the browser writes it, such as "2027-01-01T09:30". */
export function whenText(epochMs: number): string {
	const at = new Date(epochMs);
	/** Two digits, such as 09. */
	const two = (value: number) => String(value).padStart(2, '0');
	return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`;
}
