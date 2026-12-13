<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import { unzonedFill, unprescribedFill, zoneColor } from './viz/palette';
	import { formatClock, formatValue } from './viz/profile-chart';
	import { formatDuration, tileGeometry } from './viz/tile';

	/**
	 * Compact block tile for lists: each prescribed step is a block whose width is proportional
	 * to its duration and height to its intensity, ramps drawn as trapezoids, coloured by
	 * zone. Unprescribed time keeps its real width in a neutral grey instead of a guessed
	 * target. SVG, no time axis; the row's text carries the names and numbers.
	 */
	let {
		profile,
		label = 'Workout blocks',
		width = 280,
		height = 48
	}: {
		profile: WorkoutProfileDto;
		label?: string;
		width?: number;
		height?: number;
	} = $props();

	const blocks = $derived(tileGeometry(profile, width, height));

	function describe(index: number) {
		const block = blocks[index]!;
		const segment = profile.segments[index]!;
		const target =
			segment.fromValue === null
				? 'no target'
				: segment.fromValue === segment.toValue
					? formatValue(profile, segment.fromValue)
					: `${formatValue(profile, segment.fromValue)} to ${formatValue(profile, segment.toValue)}`;
		return `${formatClock(segment.start)}-${formatClock(segment.end)}: ${target}`;
	}
</script>

<figure class="tile">
	<svg
		viewBox="0 0 {width} {height}"
		width="100%"
		{height}
		preserveAspectRatio="none"
		role="img"
		aria-label={label}
	>
		{#each blocks as block, index (index)}
			{@const segment = profile.segments[index]!}
			{@const fill =
				segment.fromValue === null
					? unprescribedFill
					: block.zone !== null
						? zoneColor(block.zone)
						: unzonedFill}
			<polygon
				points={block.points.map(([x, y]) => `${x},${y}`).join(' ')}
				{fill}
				class={segment.fromValue === null ? 'free' : block.phase}
			>
				<title>{describe(index)}</title>
			</polygon>
		{/each}
	</svg>
	<figcaption>{formatDuration(profile.seconds)}</figcaption>
</figure>

<style>
	figure {
		margin: 0;
		min-width: 0;
	}
	svg {
		display: block;
		width: 100%;
		border: 1px solid #cad6e6;
		border-radius: 4px;
	}
	/* Warmup and cooldown blocks read slightly softer than the main set. */
	polygon.warmup,
	polygon.cooldown {
		opacity: 0.75;
	}
	figcaption {
		margin-top: 0.15rem;
		font-size: 0.85rem;
		color: #435977;
		font-variant-numeric: tabular-nums;
	}
</style>
