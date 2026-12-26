<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Home's grid, and nothing else: today, the week, form, the goal and the last ride, each a
	 * snippet the route fills. Rows are fixed, so nothing moves when a tile arrives. The tiles read
	 * their sizes from the custom properties set here.
	 */
	let {
		first = false,
		today,
		week,
		form,
		goal,
		last
	}: {
		/** The first visit: no last ride yet, so the goal takes its place too. */
		first?: boolean;
		/** Gets whether the page is wide: the landscape is drawn for it. */
		today: Snippet<[boolean]>;
		/** The week. */
		week: Snippet;
		/** Fitness and freshness. */
		form: Snippet;
		/** The goal. */
		goal: Snippet;
		/** The last activity. */
		last: Snippet;
	} = $props();

	/** 43.25rem at the browser's own text size, the width the grid's own query uses. */
	const WIDE_REM = 43.25;
	/** The width of the grid on screen, in pixels. */
	let width = $state(0);
	/** Whether there is room for the wide layout. */
	const wide = $derived(
		width >= WIDE_REM * parseFloat(getComputedStyle(document.documentElement).fontSize)
	);
</script>

<div class="home" bind:clientWidth={width}>
	<div class="grid" class:first>
		<div class="today">{@render today(wide)}</div>
		<div class="week">{@render week()}</div>
		<div class="form">{@render form()}</div>
		<div class="goal">{@render goal()}</div>
		{#if !first}<div class="last">{@render last()}</div>{/if}
	</div>
</div>

<style>
	.home {
		container: home / size;
		flex: 1;
		min-height: 0;
		margin-inline: 0;
		overflow: hidden auto;
	}
	.grid {
		--strip-height: 6.25rem;
		--panel-room: 6.25rem;
		box-sizing: border-box;
		display: grid;
		grid-template:
			'today today' minmax(min-content, 1fr)
			'week week' auto
			'form goal' 8.75rem
			'form last' 8.25rem / 1fr 1fr;
		gap: 0.625rem;
		min-height: max(100%, 41rem);
		padding: 0.625rem;
	}
	.grid > div {
		display: grid;
		min-width: 0;
		min-height: 0;
	}
	.today {
		grid-area: today;
	}
	.week {
		grid-area: week;
	}
	.form {
		grid-area: form;
	}
	.goal {
		grid-area: goal;
	}
	.last {
		grid-area: last;
	}
	.first .goal {
		grid-row-end: span 2;
	}
	/* The poster fills a tall tile; in the low one its own crop shows the hills. */
	.first .goal :global(.poster svg) {
		height: 100%;
		aspect-ratio: auto;
		margin: 0;
	}

	/* A low window: smaller tiles, and the page scrolls a little instead of losing the landscape. */
	@container home (max-height: 36rem) and (max-width: 43.24rem) {
		.grid {
			--today-pad: 0.75rem;
			--today-title: 2rem;
			--today-land: 2.75rem;
			--today-button: 48px;
			--panel-pad: 0.5rem 0.6rem;
			--panel-gap: 0.35rem;
			--strip-height: 5.5rem;
			--panel-room: 5.5rem;
			--day-gap: 2px;
			--day-pad: 0.35rem;
			--bar-scale: 0.8;
			--picks-height: 76px;
			--ride-foot: 0.35rem 0.75rem 0.4rem;
			grid-template-rows: minmax(min-content, 1fr) auto 6rem 5.5rem;
			gap: 0.4rem;
			min-height: 100%;
			padding: 0.4rem;
		}
	}
	/* A wide, low goal tile: move the poster up to its hills. */
	@container home (min-width: 34rem) and (max-width: 43.24rem) {
		.grid:not(.first) .goal :global(.poster svg) {
			margin-top: -47%;
		}
	}
	@container home (min-width: 43.25rem) {
		.grid {
			--tile-pad: 1.25rem;
			--tile-radius: 1.6rem;
			--tile-title: 1.75rem;
			--tile-text: 1.125rem;
			--today-pad: 1.75rem;
			--today-kicker: 1.375rem;
			--today-title: 4.5rem;
			--today-text: 1.375rem;
			--panel-pad: 1.25rem;
			--strip-height: 100%;
			--panel-room: 0;
			--strip-gap: 8px;
			--day-pad: 0.7rem;
			--day-text: 1rem;
			--day-time: 0.9375rem;
			--bar-width: 20px;
			--bar-scale: 1.9;
			--picks-gap: 1rem;
			--picks-foot: 0.9rem;
			--picks-text: 1.25rem;
			--ride-foot: 0.8rem 1.25rem 0.9rem;
			--ride-text: 1.125rem;
			--ride-title: 1.375rem;
			grid-template-columns: repeat(12, minmax(0, 1fr));
			grid-template-rows: minmax(0, 1.75fr) minmax(0, 1fr);
			grid-template-areas:
				'today today today today today today form form form goal goal goal'
				'week week week week week week week last last last last last';
			gap: 1rem;
			height: 100%;
			min-height: 40rem;
			padding: 1.25rem;
		}
		.first .week {
			grid-column: 1 / -1;
		}
		.first .goal {
			grid-row-end: auto;
		}
		.goal :global(.poster svg) {
			height: 100%;
			aspect-ratio: auto;
			margin: 0;
		}
	}
</style>
