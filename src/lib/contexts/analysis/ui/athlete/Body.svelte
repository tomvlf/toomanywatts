<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Draws the parts of one figure as SVG elements. Geometry comes from body.ts; every color is
	// a token by role, set on the picture for the chosen figure. No literals, no markup.
	import type { Part, Role } from './body';

	let {
		parts,
		clipPrefix
	}: {
		/** The parts to draw, from back to front. */
		parts: readonly Part[];
		/** The prefix of the figure's clip path ids. */
		clipPrefix: string;
	} = $props();

	/** The color of each kind of part. */
	const TOKEN: Record<Role, string> = {
		skin: 'var(--body-skin)',
		skinShade: 'var(--body-skin-shade)',
		skinLine: 'var(--body-skin-line)',
		kit: 'var(--body-kit)',
		kitDark: 'var(--body-kit-dark)',
		hair: 'var(--body-hair)',
		accent: 'var(--body-accent)',
		heart: 'var(--body-heart)',
		white: 'var(--poster-paper)',
		ink: 'var(--body-ink)',
		floor: 'var(--body-floor)'
	};
	/** The color of a part. */
	const paint = (part: Part) => TOKEN[part.role];
	/** The shape a part must stay inside. */
	const clipped = (part: Part) => (part.clip ? `url(#${clipPrefix}-${part.clip})` : undefined);
</script>

{#each parts as part, i (i)}
	{#if part.tag === 'path'}
		<path
			d={part.d}
			fill={part.stroke === undefined ? paint(part) : 'none'}
			stroke={part.stroke === undefined ? undefined : paint(part)}
			stroke-width={part.stroke}
			stroke-linecap="round"
			stroke-linejoin="round"
			opacity={part.opacity}
			clip-path={clipped(part)}
			transform={part.transform}
		/>
	{:else if part.tag === 'circle'}
		<circle
			cx={part.cx}
			cy={part.cy}
			r={part.r}
			fill={paint(part)}
			opacity={part.opacity}
			clip-path={clipped(part)}
			transform={part.transform}
		/>
	{:else if part.tag === 'ellipse'}
		<ellipse
			cx={part.cx}
			cy={part.cy}
			rx={part.rx}
			ry={part.ry}
			fill={paint(part)}
			opacity={part.opacity}
			clip-path={clipped(part)}
			transform={part.transform}
		/>
	{:else}
		<rect
			x={part.x}
			y={part.y}
			width={part.width}
			height={part.height}
			rx={part.rx}
			fill={paint(part)}
			opacity={part.opacity}
			clip-path={clipped(part)}
			transform={part.transform}
		/>
	{/if}
{/each}
