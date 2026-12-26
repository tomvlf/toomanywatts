<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Numbers: a road runs from top to bottom between a shaded side (the other day, left) and a
	// sunny side (today, right). Each row pushes it towards the loser; the pill with the row's name
	// follows it. The picture is hidden from screen readers; a real table says the same.
	// Ported from docs/prototypes/time-machine/1-sunny-side.html.
	import type { SportId } from '$lib/shared-kernel/sports';
	import Badge from './Badge.svelte';
	import { sunScene } from './sunny';
	import type { Row } from './words';

	let {
		low,
		rows,
		other,
		sport
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** The numbers of both days. */
		rows: readonly Row[];
		/** Who the other one is: "A year ago". */
		other: string;
		/** The chosen sport. */
		sport: SportId;
	} = $props();

	/** A unique name, so two pictures on one page do not mix. */
	const uid = $props.id();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height, in pixels. */
	let h = $state(0);
	/** The wide-screen unit of the prototype. */
	const u = $derived(w > 700 ? 1.7 : 1);
	/** The picture's own size: the view starts under the words. */
	const artH = $derived(low + h);
	/** The height at which the rows begin. */
	const from = $derived(low + 56 * u);
	/** The picture; null until the size is known. */
	const scene = $derived(
		w > 0 && h > 0 && rows.length
			? sunScene(
					w,
					artH,
					low,
					rows.map((row) => row.by),
					u
				)
			: null
	);
	/** The names stay near the middle: at most 15% of the width. */
	const near = (by: number) => Math.min(15, Math.max(-15, by));
</script>

<div class="numbers" bind:clientWidth={w} bind:clientHeight={h}>
	{#if scene}
		<svg viewBox="0 0 {w} {artH}" aria-hidden="true">
			<g transform="translate({w} 0) scale(-1 1)">
				<rect width={w} height={artH} fill="var(--time-sky)" />
				<circle cx={scene.sun.cx} cy={scene.sun.cy} r={scene.sun.r} fill="var(--time-sun)" />
				{#each scene.lit as dune, i (i)}
					<path d={dune.d} fill="var(--time-{dune.tone})" />
				{/each}
				<clipPath id={uid}><path d={scene.shade} /></clipPath>
				<g clip-path="url(#{uid})">
					<rect width={w} height={artH} fill="var(--time-shade)" />
					{#each scene.shaded as dune, i (i)}
						<path d={dune.d} fill="var(--time-{dune.tone})" />
					{/each}
				</g>
				<path d={scene.edge} fill="var(--time-edge)" />
				<path d={scene.road} fill="var(--time-road)" />
			</g>
		</svg>
		<div class="who" aria-hidden="true" style:top="{from - 34}px">
			<span class="then">
				{other}
				<svg viewBox="0 0 44 44" width="28" height="28">
					<Badge who="then" {sport} x={22} y={22} r={14} />
				</svg>
			</span>
			<span>
				<svg viewBox="0 0 44 44" width="28" height="28">
					<Badge who="now" {sport} x={22} y={22} r={14} />
				</svg>
				Today
			</span>
		</div>
		<ul class="pull" style:margin-top="{56 * u}px">
			{#each rows as row (row.name)}
				<li>
					<span class="then" class:won={row.won === 'then'}>{row.then}</span>
					<b style:--x="{near(-row.by)}%">{row.name}</b>
					<span class="now" class:won={row.won === 'now'}>{row.now}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<table class="visually-hidden">
		<caption>{other} and you today</caption>
		<thead>
			<tr>
				<th scope="col">{other}</th>
				<th scope="col">Number</th>
				<th scope="col">Today</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.name)}
				<tr>
					<td class:won={row.won === 'then'}>
						{row.then}{#if row.won === 'then'}<span class="visually-hidden">, better</span>{/if}
					</td>
					<th scope="row">{row.name}</th>
					<td class:won={row.won === 'now'}>
						{row.now}{#if row.won === 'now'}<span class="visually-hidden">, better</span>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.numbers {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
	}
	.numbers > svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.who {
		position: absolute;
		inset-inline: var(--pad);
		display: flex;
		justify-content: space-between;
		font-weight: 650;
		pointer-events: none;
	}
	.who span {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.who .then {
		color: var(--time-road);
	}
	/* In the flow, so the picture is never too low for its rows. */
	.pull {
		position: relative;
		flex: 1 0 auto;
		display: grid;
		grid-auto-rows: 1fr;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.pull li {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 var(--pad);
		font-size: 1.1875rem;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.pull .now {
		color: var(--time-ink);
	}
	.pull .then {
		color: var(--time-road);
	}
	.pull .won {
		font-size: 1.625rem;
		font-weight: 800;
		letter-spacing: -0.02em;
	}
	.pull b {
		position: absolute;
		left: calc(50% + var(--x));
		translate: -50%;
		padding: 0.1rem 0.7rem;
		border-radius: 99px;
		background: var(--poster-paper);
		color: var(--time-ink);
		font-size: 0.9375rem;
		font-weight: 650;
		white-space: nowrap;
	}
	@container time (min-width: 43.25rem) {
		.pull li {
			font-size: 1.75rem;
		}
		.pull .won {
			font-size: 2.5rem;
		}
		.pull b {
			font-size: 1.125rem;
		}
		.who {
			font-size: 1.25rem;
		}
	}
	@media (max-height: 700px) and (max-width: 999px) {
		.pull .won {
			font-size: 1.375rem;
		}
	}
</style>
