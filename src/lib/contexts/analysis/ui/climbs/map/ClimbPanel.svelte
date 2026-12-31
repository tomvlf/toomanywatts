<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The list next to the climbs map. On a phone it can be dragged to three heights.
-->
<script lang="ts" module>
	/** How much of a phone the list takes. */
	export type PanelSize = 'low' | 'half' | 'tall';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { messages } from '../../messages';

	/** The panel's words. */
	const m = messages();

	/**
	 * The list over the map: from below on a narrow page, where its header drags it or a button
	 * does the same, and a column on the left of a wide one.
	 */
	let {
		title,
		line,
		wide,
		size = $bindable(),
		height = $bindable(0),
		children
	}: {
		/** The title of the list. */
		title: string;
		/** The words under the title. */
		line: string;
		/** Whether the list stands beside the map. */
		wide: boolean;
		/** How much of the screen the list takes. */
		size: PanelSize;
		/** Its height in pixels, for the map to stay clear of. */
		height?: number;
		/** The list itself. */
		children: Snippet;
	} = $props();

	/** The three sizes, from small to large. */
	const STEPS: readonly PanelSize[] = ['low', 'half', 'tall'];
	/** Dragged less than this, it goes back to where it was. */
	const DRAG_PX = 30;
	/** The list on the page. */
	let panel: HTMLElement;
	/** Where a pull began; null when there is none. */
	let grip: { y: number; height: number } | null = null;
	/** The height under the finger, in pixels; null when nobody pulls. */
	let dragged = $state<number | null>(null);

	/** Lets the list follow the finger. */
	function drag(event: PointerEvent) {
		if (!grip) return;
		dragged = Math.max(84, grip.height + grip.y - event.clientY);
	}
	/** Goes one size up or down when the finger lets go. */
	function drop(event: PointerEvent) {
		if (!grip) return;
		const by = grip.y - event.clientY;
		grip = null;
		dragged = null;
		if (event.type === 'pointercancel' || Math.abs(by) < DRAG_PX) return;
		const next = STEPS.indexOf(size) + (by > 0 ? 1 : -1);
		size = STEPS[Math.min(2, Math.max(0, next))];
	}
</script>

<section
	class="panel {size}"
	class:wide
	class:dragging={dragged !== null}
	style:height={dragged === null || wide ? null : `${dragged}px`}
	aria-label={m.climbs_on_the_map}
	bind:this={panel}
	bind:clientHeight={height}
>
	<!-- The button does what dragging does. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<header
		onpointerdown={(event) => {
			if (wide || (event.target as Element).closest('button')) return;
			event.currentTarget.setPointerCapture(event.pointerId);
			grip = { y: event.clientY, height: panel.offsetHeight };
		}}
		onpointermove={drag}
		onpointerup={drop}
		onpointercancel={drop}
	>
		<div>
			<h2 aria-live="polite">{title}</h2>
			<p>{line}</p>
		</div>
		{#if !wide}
			<button
				type="button"
				aria-label={size === 'tall' ? m.smaller_list : m.bigger_list}
				onclick={() => (size = size === 'half' ? 'tall' : 'half')}
			>
				<svg
					viewBox="0 0 24 24"
					width="20"
					height="20"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d={size === 'tall' ? 'm5 9 7 7 7-7' : 'm5 15 7-7 7 7'} />
				</svg>
			</button>
		{/if}
	</header>
	<div class="list">{@render children()}</div>
</section>

<style>
	.panel {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		flex-direction: column;
		height: 46%;
		border-radius: 24px 24px 0 0;
		background: var(--color-surface);
		color: var(--color-text);
	}
	.tall {
		height: 88%;
	}
	.low {
		height: 84px;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.75rem 1.25rem 0.5rem;
		touch-action: none;
	}
	.panel:not(.wide) header {
		cursor: grab;
	}
	h2 {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.02em;
	}
	p {
		margin: 0;
		color: var(--color-muted);
	}
	button {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}
	.list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0 1.25rem 1rem;
	}
	.wide {
		inset: 1rem auto 1rem 1rem;
		width: var(--panel, 23rem);
		height: auto;
		border-radius: 24px;
	}
	@media (prefers-reduced-motion: no-preference) {
		.panel:not(.dragging) {
			transition: height 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
		}
	}
</style>
