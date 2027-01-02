<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// Numbers: a road runs from top to bottom between the dusk (the other day, left) and the sun (today,
	// right), and you stand on both sides of it. The names of the rows lie on the road. The picture is
	// hidden from screen readers; a real table says the same.
	import type { Person } from '$lib/ui/art/figure-files';
	import { observeHeight } from '$lib/ui/height';
	import { TIME } from '$lib/ui/art/time.js';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { sharpness, type Draw, type Shelf } from './shelf';
	import TimeCanvas from './TimeCanvas.svelte';
	import type { Row } from './words';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		low,
		reach,
		rows,
		other,
		sport,
		who,
		shelf
	}: {
		/** The height under the words on the picture. */
		low: number;
		/** How far to the right the last line of those words goes. */
		reach: number;
		/** The numbers of both days. */
		rows: readonly Row[];
		/** Who the other one is: "A year ago". */
		other: string;
		/** The chosen sport. */
		sport: SportId;
		/** Man or woman, as chosen on the Athlete page. */
		who: Person;
		/** The landscapes and pictures of the page. */
		shelf: Shelf;
	} = $props();

	/** The picture's box below the words; the land also lies behind them. */
	let root = $state<HTMLElement>();
	/** The width, in pixels. */
	let w = $state(0);
	/** The height below the words, in pixels. */
	let h = $state(0);
	$effect(() => {
		if (!root) return;
		return observeHeight(root, (height) => (h = height));
	});

	/** The least height of a row, in lines of text. */
	const LINES = 1.5;
	/** The measured picture; null until the sizes are known. */
	const stage = $derived(
		w && h && low && rows.length
			? TIME.numbers({
					sport,
					w,
					h: Math.round(low + h),
					q: sharpness(),
					low: Math.round(low),
					n: rows.length,
					least: parseFloat(getComputedStyle(document.documentElement).fontSize) * LINES,
					reach
				})
			: null
	);
	/** Paints both of you on the land. */
	const draw = $derived.by((): Draw => {
		const now = stage;
		return (ctx, { layers, still }) =>
			now &&
			TIME.paintNumbers(ctx, now, {
				layers,
				then: still(now.then.figure),
				now: still(now.now.figure)
			});
	});

	/** The list of rows, measured to keep the names off the numbers. */
	let list = $state<HTMLElement>();
	/** Where the middle of each name is, from the left. */
	let middles = $state.raw<readonly number[]>([]);
	$effect(() => {
		if (!stage || !list || !rows.length) return;
		const { first, row, road } = stage;
		middles = [...list.children].map((li, i) => {
			const [then, name, now] = [...li.children].map((part) => (part as HTMLElement).offsetWidth);
			const pad = parseFloat(getComputedStyle(li).paddingLeft);
			const half = name! / 2 + 6;
			const middle = road(first + (i + 0.56) * row);
			return Math.max(pad + then! + half, Math.min(w - pad - now! - half, middle));
		});
	});
</script>

<div class="numbers" bind:this={root} bind:clientWidth={w}>
	{#if stage}
		<div
			class="sides"
			aria-hidden="true"
			style:top="{stage.top}px"
			style:--then={stage.floor}
			style:--now={stage.light}
		></div>
		<TimeCanvas
			scene={stage.scene}
			poses={[stage.then.figure, stage.now.figure]}
			{who}
			{shelf}
			height={low + h}
			{draw}
		/>
	{/if}
	<ul
		class="pull"
		aria-hidden="true"
		bind:this={list}
		style:margin-top={stage && `${stage.first - low + stage.row * 0.06}px`}
		style:margin-bottom={stage && `${stage.row * 0.06}px`}
	>
		{#each rows as row, i (row.name)}
			<li>
				<span class={['then', { won: row.won === 'then' }]}>{row.then}</span>
				<b class="pin" style:left={middles[i] === undefined ? '42%' : `${middles[i]}px`}>
					{row.name}
				</b>
				<span class={['now', { won: row.won === 'now' }]}>{row.now}</span>
			</li>
		{/each}
	</ul>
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
	/* Both sides in plain colors, until the land is painted. */
	.sides {
		position: absolute;
		inset: 0;
		background: linear-gradient(90deg, var(--then) 42%, var(--now) 42%);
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
		font-weight: 550;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}
	.pull .then {
		color: var(--poster-paper);
	}
	.pull .won {
		font-size: 1.625rem;
		font-weight: 800;
		letter-spacing: -0.02em;
	}
	.pull li .pin {
		translate: -50%;
	}
	@container time (min-width: 43.25rem) {
		.pull li {
			font-size: 1.5rem;
		}
		.pull .won {
			font-size: 2.25rem;
		}
		.pull li .pin {
			font-size: 1.0625rem;
		}
	}
	@container time (max-height: 44rem) and (max-width: 999px) {
		.pull li {
			font-size: 1rem;
		}
		/* The rows are low here, and a name never touches the next one. */
		.pull li .pin {
			line-height: 1.35;
		}
		.pull .won {
			font-size: 1.1875rem;
		}
	}
</style>
