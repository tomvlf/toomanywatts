<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The bottle drawing of the Athlete hero and its shelf: glass, drink to the fill line, cap.
	// Geometry comes from bottle.ts; colors are the fixed --athlete-* tokens of the hero world.
	import { BOTTLE_BODY, bottleParts } from './bottle';

	let {
		fill,
		wave = false,
		clipId
	}: {
		/** 0 to 1: how full the bottle is. */
		fill: number;
		/** The big bottle waves: a tilted surface and three measure ticks. */
		wave?: boolean;
		/** Unique clip-path id per bottle instance. */
		clipId: string;
	} = $props();

	/** The parts of the bottle. */
	const parts = $derived(bottleParts(fill, wave));

	/** The color of each kind of part. */
	const token: Record<string, string> = {
		glass: '--athlete-glass',
		drink: '--athlete-drink',
		foam: '--athlete-drink-foam',
		shade: '--athlete-ink',
		stripe: '--athlete-marking',
		tick: '--athlete-ink',
		cap: '--athlete-ink',
		'cap-soft': '--athlete-ink-soft'
	};
</script>

<defs>
	<clipPath id={clipId}>
		<path d={BOTTLE_BODY} />
	</clipPath>
</defs>
{#each parts as part, i (i)}
	{#if part.stroke}
		<path
			d={part.d}
			fill="none"
			stroke="var({token[part.role]})"
			stroke-width={part.stroke}
			stroke-linecap="round"
			opacity={part.opacity}
			clip-path={part.clipped ? `url(#${clipId})` : undefined}
		/>
	{:else}
		<path
			class:level={wave && (part.role === 'drink' || part.role === 'foam')}
			d={part.d}
			style:d={wave ? `path("${part.d}")` : undefined}
			fill="var({token[part.role]})"
			opacity={part.opacity}
			clip-path={part.clipped ? `url(#${clipId})` : undefined}
		/>
	{/if}
{/each}

<style>
	/* The big bottle fills and empties between months; the shelf bottles stand still. */
	.level {
		transition: d 0.35s ease-out;
	}
	@media (prefers-reduced-motion: reduce) {
		.level {
			transition: none;
		}
	}
</style>
