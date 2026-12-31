<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The large picture of a workout.
-->
<script lang="ts">
	import EffortShape from '$lib/ui/effort/EffortShape.svelte';
	import { THRESHOLD_HEIGHT } from '$lib/ui/effort/shape';
	import type { WorkoutDrawing } from '../application/queries/profile-blocks';
	import type { WorkoutProfileDto } from '../application/queries/workout-profile';
	import { messages } from './messages';
	import { cursorHover } from './viz/profile-chart';
	import { keyboardTime } from './viz/profile-table';

	/**
	 * A workout as the picture of its page: the drawing the rest of the app shows small, here as
	 * large as the screen allows. With a `profile` it is a slider over the workout's time.
	 */
	let {
		drawing,
		profile = null,
		label,
		threshold = '',
		time = $bindable(null)
	}: {
		/** The steps to draw. */
		drawing: WorkoutDrawing;
		/** What the workout asks at each second; without it the picture is not a slider. */
		profile?: WorkoutProfileDto | null;
		/** The name for screen readers. */
		label: string;
		/** Names the threshold line, "FTP 250 W". */
		threshold?: string;
		/** The second under the cursor. */
		time?: number | null;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** What is asked under the cursor, in words. */
	const readout = $derived(profile ? cursorHover(profile, time) : '');

	/** The arrow keys move the cursor. */
	function onkeydown(event: KeyboardEvent) {
		const next = profile && keyboardTime(profile, time, event.key);
		if (next === null) return;
		event.preventDefault();
		time = next;
	}

	/** A finger or mouse moves the cursor. */
	function follow(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (!profile) return;
		const box = event.currentTarget.getBoundingClientRect();
		const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
		time = Math.min(profile.seconds - 1, Math.floor(share * profile.seconds));
	}
</script>

{#snippet shape()}
	{#if drawing.ofThreshold && drawing.blocks.length}
		<span class="threshold" style:bottom="{THRESHOLD_HEIGHT * 100}%"><span>{threshold}</span></span>
	{/if}
	<EffortShape blocks={drawing.blocks} width={1000} height={400} gap={2} />
{/snippet}

<div class="workout-picture">
	{#if profile}
		<p class="readout" aria-hidden="true">{readout}</p>
		<div
			class="shape"
			role="slider"
			tabindex="0"
			aria-label={label}
			aria-valuemin={0}
			aria-valuemax={profile.seconds}
			aria-valuenow={time ?? 0}
			aria-valuetext={readout || m.before_first_step}
			{onkeydown}
			onpointerdown={follow}
			onpointermove={follow}
			onpointerleave={() => (time = null)}
		>
			{@render shape()}
			{#if time !== null}
				<span class="cursor" style:left="{(time / profile.seconds) * 100}%"></span>
			{/if}
		</div>
	{:else}
		<div class="shape" role="img" aria-label={label}>{@render shape()}</div>
	{/if}
</div>

<style>
	.workout-picture {
		display: flex;
		flex-direction: column;
		height: 100%;
		background: var(--color-surface-sunken);
	}
	.readout {
		display: grid;
		flex: none;
		place-items: center;
		max-width: none;
		height: 4.25rem;
		margin: 0 4.25rem;
		font-size: 1.0625rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
	.shape {
		position: relative;
		flex: 1;
		min-height: 0;
		border-bottom: 4px solid var(--color-zone-none);
		cursor: crosshair;
		touch-action: pan-y;
	}
	.shape[role='img'] {
		margin-top: 4.25rem;
		cursor: default;
	}
	.shape:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: -3px;
	}
	.threshold {
		position: absolute;
		inset-inline: 0;
		border-top: 2px dashed var(--color-muted);
		pointer-events: none;
	}
	.threshold span {
		position: absolute;
		bottom: 0.25rem;
		left: 1rem;
		color: var(--color-muted);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.cursor {
		position: absolute;
		inset-block: 0;
		width: 2px;
		margin-left: -1px;
		background: var(--color-text);
		pointer-events: none;
	}
</style>
