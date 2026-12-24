// SPDX-License-Identifier: Apache-2.0
// The small drawing of a workout in the library: one SVG path per zone, as the prototype draws it.
import { outlineBlocks, type LibraryWorkoutDto } from '../../application/dto';

/** Share of the height for a % of threshold: threshold at two thirds, sprints near the top. */
const lift = (percent: number) =>
	percent <= 120 ? (percent / 120) * 0.8 : 0.8 + 0.2 * Math.min(1, (percent - 120) / 100);

/** The library's own bands: sweet spot stands between tempo and threshold, with its own color. */
const BANDS: readonly (readonly [below: number, name: string])[] = [
	[56, '1'],
	[76, '2'],
	[84, '3'],
	[95, 'sweet'],
	[106, '4'],
	[121, '5'],
	[151, '6']
];
const band = (percent: number) => BANDS.find(([below]) => percent < below)?.[1] ?? '7';

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * Paths by zone color, `gap` apart where a step is wide enough. Empty when the workout has no
 * outline: nothing is drawn, never a guess.
 */
export function outlinePaths(
	item: Pick<LibraryWorkoutDto, 'outline' | 'sport'>,
	width: number,
	height: number,
	gap = 0
): readonly Readonly<{ fill: string; d: string }>[] {
	const blocks = item.outline ? outlineBlocks(item.outline, item.sport) : [];
	const last = blocks.at(-1);
	if (!last) return [];
	const total = last.start + last.seconds;
	const paths = new Map<string, string>();
	for (const { start, seconds, from, to } of blocks) {
		const x0 = (start / total) * width;
		const end = ((start + seconds) / total) * width;
		const x1 = end - x0 > gap * 3 ? end - gap : end;
		const y0 = round(height - lift(from) * height);
		const y1 = round(height - lift(to) * height);
		// A ramp takes the color between its middle and its harder end.
		const zone = band(Math.max(from, to) * 0.5 + ((from + to) / 2) * 0.5);
		const fill = `var(--color-library-zone-${zone})`;
		paths.set(
			fill,
			`${paths.get(fill) ?? ''}M${round(x0)} ${height}V${y0}L${round(x1)} ${y1}V${height}z`
		);
	}
	return [...paths].map(([fill, d]) => ({ fill, d }));
}
