<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Numbers: a road runs from top to bottom between a shaded side (the other day, left) and a
	// sunny side (today, right). Each row pushes it towards the loser; the pill with the row's name
	// follows it. The landscape is TIME.numbers of src/lib/ui/art; the rows and their words stay
	// the page's own. The picture is hidden from screen readers; a real table says the same.
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { observeHeight } from '$lib/ui/height';
	import { TIME } from '$lib/ui/art/time.js';
	import type { WATERTIME } from '$lib/ui/art/water-time.js';
	import { waterDrawing, waterSport } from '$lib/ui/art/water-load';
	import type { SportId } from '$lib/shared-kernel/sports';
	import Badge from './Badge.svelte';
	import { roadCenter, roadWide } from './sunny';
	import type { Row } from './words';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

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

	/** The picture's box; the drawing covers it from under the words down. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height below the words, in pixels. */
	let h = $state(0);
	/** The wide-screen unit of the prototype. */
	const u = $derived(w > 700 ? 1.7 : 1);
	/** The picture's own size: the view starts under the words. */
	const artH = $derived(low + h);
	/** The room between the words and the rows; on a phone the small rider needs more of it. */
	const head = $derived(u > 1 ? 56 * u : 74);
	/** The height at which the rows begin. */
	const from = $derived(low + head);
	/** The list of rows, measured for the drawing. */
	let list = $state<HTMLElement>();
	/** The rows as the drawing needs them: the middle of each name pill and the edges beside it. */
	let measured = $state.raw<readonly { y: number; left: number; right: number; then: number }[]>(
		[]
	);

	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});

	// The rows are HTML; the drawing needs their places in the picture, measured on the page.
	$effect(() => {
		if (!root || !list || !w || !h || !rows.length) return;
		const base = root.getBoundingClientRect();
		measured = [...list.children].map((li) => {
			const pill = li.querySelector('b')!.getBoundingClientRect();
			const now = li.querySelector('.now')!.getBoundingClientRect();
			const then = li.querySelector('.then')!.getBoundingClientRect();
			return {
				y: pill.top - base.top + pill.height / 2 + low,
				left: pill.right - base.left,
				right: now.left - base.left,
				then: then.right - base.left
			};
		});
	});

	/** The crest of the road, mirrored as the prototype reads it, with half its width. */
	const crest = $derived(
		w > 0 && rows.length
			? roadCenter(
					w,
					from,
					artH,
					rows.map((row) => row.by),
					u
				).map(([x, y]) => ({
					x: w - x,
					y,
					w: roadWide(y, from, artH, u) / 2
				}))
			: []
	);
	/** The water drawing, loaded only for a sport on the water. */
	let waterArt = $state<typeof WATERTIME | null>(null);
	const water = $derived(waterSport(sport) ? sport : null);
	$effect(() => {
		let active = true;
		waterArt = null;
		if (water)
			void waterDrawing(water, 'time').then((art) => {
				if (active) waterArt = art;
			});
		return () => {
			active = false;
		};
	});
	/** The landscape; null until the size and the rows are known. */
	const art = $derived.by(() => {
		if (!(w > 0 && h > 0 && rows.length && measured.length)) return null;
		const room = { w, h: artH, road: crest, rows: measured, run: sport === 'run' };
		if (waterSport(sport)) return waterArt?.numbers(sport, room) ?? null;
		return TIME.numbers(room);
	});
	/** The names stay near the middle: at most 15% of the width. */
	const near = (by: number) => Math.min(15, Math.max(-15, by));
</script>

<div class="numbers" bind:this={root} bind:clientWidth={w}>
	{#if w > 0 && h > 0 && rows.length}
		{#if art}
			<Drawing {art} box={[0, 0, w, artH]} class="fill" />
		{/if}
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
				{m.today}
			</span>
		</div>
		<ul class="pull" style:margin-top="{head}px" bind:this={list}>
			{#each rows as row (row.name)}
				<li>
					<span class={['then', { won: row.won === 'then' }]}>{row.then}</span>
					<b style:--x="{near(-row.by)}%">{row.name}</b>
					<span class={['now', { won: row.won === 'now' }]}>{row.now}</span>
				</li>
			{/each}
		</ul>
	{/if}
	<table class="visually-hidden">
		<caption>{m.other_and_today(other)}</caption>
		<thead>
			<tr>
				<th scope="col">{other}</th>
				<th scope="col">{m.stat_number}</th>
				<th scope="col">{m.today}</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.name)}
				<tr>
					<td class={{ won: row.won === 'then' }}>
						{row.then}{#if row.won === 'then'}<span class="visually-hidden">
								{m.better_suffix}
							</span>{/if}
					</td>
					<th scope="row">{row.name}</th>
					<td class={{ won: row.won === 'now' }}>
						{row.now}{#if row.won === 'now'}<span class="visually-hidden">
								{m.better_suffix}
							</span>{/if}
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
	/* The drawing covers the whole picture, words included, as the old svg did. */
	.numbers > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: auto;
		bottom: auto;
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
	@container time (max-height: 44rem) and (max-width: 999px) {
		.pull li {
			font-size: 1rem;
			line-height: 1.2;
		}
		.who {
			font-size: 1rem;
		}
		.pull b {
			padding-block: 0;
			font-size: 0.9375rem;
			line-height: 1.25;
		}
		.pull .won {
			font-size: 1.1875rem;
			line-height: 1;
		}
	}
</style>
