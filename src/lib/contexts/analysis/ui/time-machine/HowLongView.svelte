<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// How long each of you holds an effort: today's zones as seven bands, and a hand you drag.
	import type { EffortScale, SportPast } from '../../application/queries/time-machine';
	import { keyStep, stepAt } from './slider';
	import { bandName, bandText, type Effort } from './words';

	let {
		scale,
		unit,
		effort,
		step,
		last,
		spoken,
		onStep
	}: {
		/** Null when today has no threshold to make bands from. */
		scale: EffortScale | null;
		unit: SportPast['unit'];
		effort: Effort | null;
		/** Where the hand is, from 0 to `last`. */
		step: number;
		last: number;
		/** What both of you can do at this effort, for the slider's value. */
		spoken: string;
		onStep: (step: number) => void;
	} = $props();

	let h = $state(0);
	/** The hand stays whole at both ends. */
	const y = $derived(Math.min(h - 36, Math.max(36, (step / last) * h)));
	const covered = (index: number) =>
		scale !== null && Math.abs(((index + 0.5) / scale.zones.length) * h - y) < 42;

	function move(event: PointerEvent & { currentTarget: HTMLElement }) {
		const box = event.currentTarget.getBoundingClientRect();
		onStep(stepAt(box.bottom - event.clientY, box.height, last));
	}
	function pointerdown(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		move(event);
	}
	function keydown(event: KeyboardEvent) {
		const next = keyStep(event.key, step, last);
		if (next === null) return;
		event.preventDefault();
		onStep(next);
	}
</script>

{#if scale && effort}
	<div
		class="scale"
		role="slider"
		tabindex="0"
		aria-label="Effort"
		aria-orientation="vertical"
		aria-valuemin={0}
		aria-valuemax={last}
		aria-valuenow={step}
		aria-valuetext={spoken}
		bind:clientHeight={h}
		onkeydown={keydown}
		onpointerdown={pointerdown}
		onpointermove={(event) => event.buttons & 1 && move(event)}
	>
		{#each scale.zones as zone, index (zone.id)}
			<div
				class="band"
				class:light={index > 4}
				class:covered={covered(index)}
				style:--band="var(--color-zone-{index + 1})"
			>
				<b>{bandName(index)}</b><span>{bandText(zone, unit)}</span>
			</div>
		{/each}
		<div class="hand" style:bottom="{y}px">
			<strong>{effort.text}</strong>
			<span>
				{bandName(effort.band)}
				<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
					<path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
				</svg>
			</span>
		</div>
	</div>
	<p>Estimate</p>
{/if}

<style>
	.scale {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column-reverse;
		cursor: ns-resize;
		touch-action: none;
		user-select: none;
	}
	.scale:focus-visible {
		outline-color: var(--time-band-ink);
		outline-offset: -4px;
	}
	.band {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-inline: var(--pad);
		background: var(--band);
		color: var(--time-band-ink);
		font-variant-numeric: tabular-nums;
	}
	.light {
		color: var(--time-band-on-hardest);
	}
	b {
		font-weight: 700;
	}
	.covered > * {
		visibility: hidden;
	}
	.hand {
		position: absolute;
		inset-inline: 0.6rem;
		translate: 0 50%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 60px;
		padding: 0 0.9rem 0 1rem;
		border-radius: 20px;
		background: var(--time-band-ink-light);
		color: var(--time-band-ink);
		box-shadow: 0 6px 22px color-mix(in srgb, var(--time-band-ink) 28%, transparent);
		font-weight: 650;
		pointer-events: none;
	}
	strong {
		white-space: nowrap;
		font-size: 2rem;
		font-weight: 800;
		letter-spacing: -0.03em;
	}
	.hand span {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	p {
		margin: 0;
		padding: 0.3rem var(--pad);
		color: var(--color-muted);
		font-size: 0.875rem;
	}
	@container time (min-width: 62rem) {
		.band {
			justify-content: start;
			font-size: 1.25rem;
		}
		b {
			width: 10rem;
		}
		.covered > * {
			visibility: visible;
		}
		.hand {
			inset-inline: auto 2rem;
			width: 24rem;
		}
	}
</style>
