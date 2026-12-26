// SPDX-License-Identifier: Apache-2.0
// The one drawing of a workout: minutes across, share of threshold up, each step in its zone's
// color. The library, Coach and Calendar draw the same workout the same way.
import type { EffortBlock } from '$lib/shared-kernel/effort';

/** Share of the height for a % of threshold: threshold at two thirds, sprints near the top. */
const lift = (percent: number) =>
	percent <= 120 ? (percent / 120) * 0.8 : 0.8 + 0.2 * Math.min(1, (percent - 120) / 100);

/** Where threshold lies, as a share of the drawing's height. */
export const THRESHOLD_HEIGHT = lift(100);

/** One decimal; finer steps cannot be seen. */
const round = (value: number) => Math.round(value * 10) / 10;

/** The colour of a training zone; grey for a step without one. */
export const zoneFill = (zone: number | null) =>
	zone === null ? 'var(--color-zone-none)' : `var(--color-zone-${zone})`;

/** One SVG path per zone color, `gap` apart where a step is wide enough. Empty without steps. */
export function effortPaths(
	blocks: readonly EffortBlock[],
	width: number,
	height: number,
	gap = 0
): readonly Readonly<{ fill: string; d: string }>[] {
	const total = blocks.reduce((sum, { seconds }) => sum + seconds, 0);
	if (!(total > 0)) return [];
	const paths = new Map<string, string>();
	let start = 0;
	for (const { seconds, from, to, zone } of blocks) {
		const x0 = (start / total) * width;
		start += seconds;
		const end = (start / total) * width;
		const x1 = end - x0 > gap * 3 ? end - gap : end;
		const y0 = round(height - lift(from) * height);
		const y1 = round(height - lift(to) * height);
		const fill = zoneFill(zone);
		paths.set(
			fill,
			`${paths.get(fill) ?? ''}M${round(x0)} ${height}V${y0}L${round(x1)} ${y1}V${height}z`
		);
	}
	return [...paths].map(([fill, d]) => ({ fill, d }));
}
