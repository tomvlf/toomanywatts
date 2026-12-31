<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Play and the months: a real range input for keys and screen readers, with the bars on
	// top of it. The hand moves over the bars themselves, so every browser agrees on which
	// month lies under a finger.
	import { onMount } from 'svelte';
	import { barsOf, playDelay, wordsAt, yearsOf, type Timeline } from './timeline';
	import { messages } from '../messages';

	/** The timeline's words. */
	const m = messages();

	let {
		timeline,
		index,
		onchoose
	}: {
		/** The months with their kilometres. */
		timeline: Timeline;
		/** The chosen month, counted from the first on the timeline. */
		index: number;
		/** Called to go to another month. */
		onchoose: (index: number) => void;
	} = $props();

	/** The number of the last month. */
	const last = $derived(timeline.gain.length - 1);
	/** The bars to draw. */
	const bars = $derived(barsOf(timeline));
	/** The width, in pixels. */
	let width = $state(0);
	/** The years under the bars. */
	const years = $derived(width ? yearsOf(timeline, width) : []);
	/** The chosen month in words, for people who hear the page. */
	const spoken = $derived(wordsAt(timeline, index).spoken);

	/* ---- playing ---- */
	let playing = $state(false);
	/** The number of the wait until the next month. */
	let timer = 0;
	/** Stops playing. */
	function stop() {
		clearTimeout(timer);
		playing = false;
	}
	/** Goes one month on, and waits for the next. */
	function step() {
		if (index >= last) return stop();
		onchoose(index + 1);
		timer = window.setTimeout(step, playDelay(timeline.gain.length));
	}
	/** Starts or stops playing. */
	function toggle() {
		if (playing) return stop();
		playing = true;
		// From the beginning, or on from a month that was chosen.
		if (index >= last) onchoose(0);
		timer = window.setTimeout(step, playDelay(timeline.gain.length));
	}
	onMount(() => () => clearTimeout(timer));

	/* ---- choosing ---- */
	let input: HTMLInputElement;
	/** Stops playing and goes to a month. */
	function choose(to: number) {
		stop();
		onchoose(Math.min(last, Math.max(0, to)));
	}
	/** Goes to the month under the finger. */
	function point(event: PointerEvent) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		choose(Math.floor(((event.clientX - box.left) / box.width) * timeline.gain.length));
	}
	/** Begins choosing with the finger or the mouse. */
	function press(event: PointerEvent) {
		if (event.button !== 0) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		input.focus({ focusVisible: false } as FocusOptions);
		point(event);
	}
</script>

<svelte:document
	onvisibilitychange={() => {
		if (document.hidden) stop();
	}}
/>

<div class="time">
	<button type="button" class="play" aria-label={playing ? m.pause : m.play} onclick={toggle}>
		<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
			{#if playing}
				<path d="M8.5 6v12M15.5 6v12" class="pause" />
			{:else}
				<path d="M8 5.5v13l10.5-6.5z" class="play" />
			{/if}
		</svg>
	</button>
	<!-- The range input inside takes the keyboard and speaks; this only adds the hand. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="rail"
		bind:clientWidth={width}
		onpointerdown={press}
		onpointermove={(event) => {
			if (event.buttons & 1) point(event);
		}}
	>
		<div class="bars" aria-hidden="true">
			{#each bars as bar (bar.at)}
				<i
					style:flex-grow={bar.months}
					style:height="{bar.height * 100}%"
					class:on={bar.at <= index}
					class:now={index >= bar.at && index < bar.at + bar.months}
				></i>
			{/each}
		</div>
		{#each years as { year, left } (year)}
			<span aria-hidden="true" style:left="{left}px">{year}</span>
		{/each}
		<input
			bind:this={input}
			type="range"
			min="0"
			max={last}
			value={index}
			aria-label={m.month}
			aria-valuetext={spoken}
			oninput={(event) => choose(event.currentTarget.valueAsNumber)}
		/>
	</div>
</div>

<style>
	.time {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: end;
		gap: 1rem;
		padding: 0.75rem var(--pad) 1rem;
		background: var(--heatmap-strip);
	}
	.play {
		display: grid;
		place-items: center;
		width: 60px;
		height: 60px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--heatmap-play);
		color: var(--heatmap-strip);
		cursor: pointer;
		touch-action: manipulation;
	}
	.play:focus-visible {
		outline: 3px solid var(--heatmap-ink);
		outline-offset: 3px;
	}
	.play {
		fill: currentColor;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linejoin: round;
	}
	.pause {
		fill: none;
		stroke: currentColor;
		stroke-width: 3.4;
		stroke-linecap: round;
	}
	.rail {
		position: relative;
		height: 104px;
		cursor: ew-resize;
		touch-action: none;
		user-select: none;
	}
	.rail:has(:focus-visible) {
		outline: 3px solid var(--heatmap-play);
		outline-offset: 4px;
		border-radius: 4px;
	}
	.bars {
		position: absolute;
		inset: 0 0 26px;
		display: flex;
		align-items: end;
	}
	.bars i {
		flex: 1 1 0;
		min-width: 0;
		min-height: 3px;
		/* A gap that never eats a narrow bar. */
		margin-inline: min(1px, 8%);
		border-radius: 3px 3px 0 0;
		background: var(--heatmap-later);
	}
	.bars .on {
		background: var(--heatmap-play);
	}
	.bars .now {
		background: var(--heatmap-new);
	}
	.rail span {
		position: absolute;
		bottom: 0;
		font-size: 0.875rem;
		line-height: 1.25;
		color: var(--heatmap-year);
		font-variant-numeric: tabular-nums;
	}
	.rail input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		pointer-events: none;
	}
	@container heatmap (min-width: 43.25rem) {
		.time {
			gap: 1.75rem;
			padding-block: 1rem 1.5rem;
		}
		.play {
			width: 76px;
			height: 76px;
		}
		.rail {
			height: 128px;
		}
	}
	@media (max-height: 480px) {
		.time {
			padding-block: 0.5rem;
		}
		.play {
			width: 54px;
			height: 54px;
		}
		.rail {
			height: 64px;
		}
	}
</style>
