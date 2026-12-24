// SPDX-License-Identifier: Apache-2.0

/** Join names as a sentence list: "A", "A and B", "A, B and C". */
const sentenceList = (names: readonly string[]) =>
	names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * Say what the all-sports load added up, so a sum of differently measured loads is never
 * presented as one sport's load: "Ride and Run load (powerTSS and rTSS)".
 */
export function combinedSource(
	sports: readonly string[],
	methods: readonly string[],
	label: (sport: string) => string
): string {
	return `${sentenceList(sports.map(label))} load (${sentenceList(methods)})`;
}
