<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { messages } from '$lib/ui/messages';
	import { flowWires, type Box, type Side, type Wire } from './flow-wires';

	/**
	 * The Settings map: what comes in, what stays on this device and what goes out, with a line
	 * per card. A solid line means data may flow; a dashed one means it does not, and the card
	 * says the same in words, so the drawing itself is decorative.
	 */
	let { incoming, here, outgoing }: { incoming: Snippet; here: Snippet; outgoing: Snippet } =
		$props();
	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();

	/** The drawn blocks: the whole map, the two lists of cards and the middle. */
	let map: HTMLElement, inList: HTMLElement, hereBox: HTMLElement, outList: HTMLElement;
	/** The column of what goes out. */
	let outColumn: HTMLElement;
	/** The lines between the blocks. */
	let wires = $state.raw<Wire[]>([]);

	/** Measure the drawn boxes, so the lines stay attached at any width and text size. */
	function draw() {
		const origin = map.getBoundingClientRect();
		/** Where an element lies within the drawing. */
		const box = (element: Element): Box => {
			const { left, right, top, bottom } = element.getBoundingClientRect();
			return {
				left: left - origin.left,
				right: right - origin.left,
				top: top - origin.top,
				bottom: bottom - origin.top
			};
		};
		/** One side of the drawing with its cards. */
		const side = (column: Element, list: Element): Side => ({
			column: box(column),
			nodes: [...list.children].map((node) => ({
				box: box(node),
				on: (node as HTMLElement).dataset.wire === 'on'
			}))
		});
		wires = flowWires(box(hereBox), side(inList, inList), side(outColumn, outList));
	}

	onMount(() => {
		let frame = 0;
		/** Draw again before the next picture on screen, at most once. */
		const schedule = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(draw);
		};
		const sizes = new ResizeObserver(schedule);
		// The lines live outside both lists, so drawing them never triggers another round.
		const cards = new MutationObserver(schedule);
		for (const element of [map, inList, hereBox, outList]) sizes.observe(element);
		for (const list of [inList, outList])
			cards.observe(list, {
				childList: true,
				subtree: true,
				characterData: true,
				attributeFilter: ['data-wire']
			});
		return () => {
			cancelAnimationFrame(frame);
			sizes.disconnect();
			cards.disconnect();
		};
	});
</script>

<div class="fit">
	<div class="map" bind:this={map}>
		<svg class="wires" aria-hidden="true" focusable="false">
			{#each wires as wire, index (index)}
				<path d={wire.d} class={{ on: wire.on }} />
				<circle cx={wire.x} cy={wire.y} r="5" class={{ on: wire.on }} />
			{/each}
		</svg>
		<section class="side" aria-labelledby="flow-in">
			<h2 id="flow-in">{m.flow_comes_in}</h2>
			<ul bind:this={inList}>{@render incoming()}</ul>
		</section>
		<section class="here" aria-labelledby="flow-here" bind:this={hereBox}>
			<h2 id="flow-here">{m.flow_stays}</h2>
			{@render here()}
		</section>
		<section class="side" aria-labelledby="flow-out" bind:this={outColumn}>
			<h2 id="flow-out">{m.flow_goes_out}</h2>
			<ul bind:this={outList}>{@render outgoing()}</ul>
		</section>
	</div>
</div>

<style>
	.fit {
		container-type: inline-size;
	}
	.map {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2.75rem;
	}
	.wires {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
	}
	path {
		fill: none;
		stroke: var(--color-control-border);
		stroke-width: 2;
		stroke-dasharray: 3 7;
		stroke-linecap: round;
	}
	path.on {
		stroke: var(--action);
		stroke-width: 4;
		stroke-dasharray: none;
	}
	circle {
		fill: var(--color-bg);
		stroke: var(--color-control-border);
		stroke-width: 2;
	}
	circle.on {
		fill: var(--action);
		stroke: var(--action);
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
	}
	h2 {
		font-size: 1.3rem;
	}
	ul {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.here {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 1.1rem;
		min-width: 0;
		padding: 1.5rem;
		border-radius: 2rem;
		background: var(--color-surface);
		color: var(--color-text);
	}
	@container (min-width: 56rem) {
		.map {
			grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.15fr) minmax(0, 1.2fr);
			gap: 1rem clamp(2.75rem, 6cqi, 7rem);
		}
		ul {
			grid-template-columns: minmax(0, 1fr);
			align-content: space-around;
		}
	}
</style>
