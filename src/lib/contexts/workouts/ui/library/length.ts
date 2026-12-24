// SPDX-License-Identifier: Apache-2.0
/** A length as the library says it: "45 min", "1 h", "1 h 05". */
export const hoursMinutes = (minutes: number): string =>
	minutes < 60
		? `${minutes} min`
		: `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`;

/** The slider's length for the large number, its units apart so they can be set small. */
export function bigLength(minutes: number): readonly Readonly<{ text: string; unit: boolean }>[] {
	return (minutes >= 180 ? '3 h +' : hoursMinutes(minutes))
		.split(/ ?(h|min|\+) ?/)
		.map((text, i) => ({ text, unit: i % 2 === 1 }))
		.filter(({ text }) => text);
}
