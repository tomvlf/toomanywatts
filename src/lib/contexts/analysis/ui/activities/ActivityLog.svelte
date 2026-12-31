<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import {
		itemAt,
		monthBoxes,
		offsetOf,
		type ActivityListItemDto,
		type CalendarDay,
		type PeriodItem,
		type Sizes
	} from '../../application/queries/activity-calendar';
	import ActivityRow from './ActivityRow.svelte';
	import { monthTitle } from './labels';
	import { messages } from '../messages';

	/**
	 * Everything ever done, newest first, by month. Each month keeps its heading and its exact
	 * height; its rows exist only near the screen, and at most one month is filled per frame.
	 * Places follow from known heights, so nothing is measured while scrolling.
	 */
	let {
		items,
		days,
		undated,
		sizes,
		lead,
		edge,
		today,
		before,
		onmove,
		onreader
	}: {
		/** The dated activities, newest first, and what `days` says of the same ones. */
		items: readonly ActivityListItemDto[];
		/** The same activities with their days. */
		days: readonly PeriodItem[];
		/** The activities without a date. */
		undated: readonly ActivityListItemDto[];
		/** The heights of a row and a heading. */
		sizes: Sizes;
		/** Where the first month starts, and where the uncovered part of the list starts. */
		lead: number;
		/** Where the list comes out from under the total, in pixels. */
		edge: number;
		/** Today. */
		today: CalendarDay;
		/** What scrolls along above the first month. */
		before: Snippet;
		/** After every movement: how far, and the first and last activity on screen. */
		onmove: (place: { top: number; first: number; last: number }) => void;
		/** The reader moves the list, not the page itself. */
		onreader: () => void;
	} = $props();
	const m = messages();

	/** Rows are filled this far outside the screen. */
	const REACH = 600;
	/** The part of the page that scrolls. */
	let scroller = $state<HTMLElement>();
	/** Its height, in pixels. */
	let height = $state(0);
	/** The months with their places. */
	const boxes = $derived(monthBoxes(days, sizes));
	/** The months on the page. */
	const sections: HTMLElement[] = $state([]);
	/** The months whose rows are there. */
	const filled = new SvelteSet<string>();
	/** Lets the oldest activity come to the top, and keeps the Today button off the last row. */
	const room = $derived(Math.max(96, height - edge - sizes.row - 24));
	/** The number of the step that is waiting; 0 when none is. */
	let frame = 0;

	/** Fill the nearest empty month near the screen, then the next one in the next frame. */
	function fill() {
		if (!scroller) return;
		const middle = scroller.scrollTop - lead + height / 2;
		const reach = height / 2 + REACH;
		let nearest: string | undefined;
		let best = reach;
		let waiting = 0;
		boxes.forEach((box, index) => {
			const away = Math.max(box.top - middle, middle - box.top - box.height, 0);
			if (away >= reach) {
				// Emptying the month that holds the focus would lose it.
				if (filled.has(box.month) && !sections[index]?.contains(document.activeElement))
					filled.delete(box.month);
			} else if (!filled.has(box.month)) {
				waiting++;
				if (away < best) [nearest, best] = [box.month, away];
			}
		});
		if (nearest) filled.add(nearest);
		if (waiting > 1) schedule();
	}
	/** Tells the page which activities are on screen. */
	function tell() {
		if (!scroller || !days.length) return;
		const top = scroller.scrollTop;
		/** The activity at a height. */
		const at = (y: number) => itemAt(boxes, sizes, y - lead);
		onmove({
			top,
			first: at(top + edge + sizes.row / 2),
			last: at(top + height - sizes.row / 2)
		});
	}
	/** Asks for one step, at most once per screen refresh. */
	function schedule() {
		frame ||= requestAnimationFrame(() => {
			frame = 0;
			tell();
			fill();
		});
	}

	/** Bring the newest activity on or before a day to the top. */
	export async function goTo(day: CalendarDay) {
		await tick();
		if (!scroller) return;
		const offset = offsetOf(boxes, sizes, days, day);
		scroller.scrollTop = offset ? lead + offset - edge : 0;
		schedule();
	}
	/** Where the list is, for coming back to it. */
	export const place = () => scroller?.scrollTop ?? 0;
	/** Goes back to an earlier place. */
	export async function restore(top: number) {
		await tick();
		if (scroller) scroller.scrollTop = top;
		schedule();
	}
	/** Keep the same activity in the same place when others appear above it. */
	export async function hold(change: () => void) {
		const top = place();
		const index = top < 8 ? -1 : itemAt(boxes, sizes, top + edge + sizes.row / 2 - lead);
		const id = days[index]?.id;
		const was = id ? topOf(index) : 0;
		change();
		await tick();
		const now = id ? days.findIndex((item) => item.id === id) : -1;
		if (scroller && now >= 0) scroller.scrollTop = top + topOf(now) - was;
		schedule();
	}
	/** Where an activity is in the list, in pixels. */
	function topOf(index: number) {
		const box = boxes.find(({ first, count }) => index < first + count)!;
		return box.top + sizes.heading + (index - box.first) * sizes.row;
	}

	$effect(() => {
		void [boxes, height, lead, edge];
		untrack(schedule);
	});
	onMount(() => () => cancelAnimationFrame(frame));
</script>

<!-- A wheel, a finger, a key or the scrollbar: from then on the list leads. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="scroller"
	role="region"
	aria-label={m.activities}
	style:--row="{sizes.row}px"
	style:--heading="{sizes.heading}px"
	style:scroll-padding-top="{edge}px"
	bind:this={scroller}
	bind:clientHeight={height}
	onscroll={schedule}
	onwheel={onreader}
	ontouchmove={onreader}
	onkeydown={onreader}
	onpointerdown={(event) => event.target === event.currentTarget && onreader()}
>
	{@render before()}
	{#each boxes as box, index (box.month)}
		<section
			style:height="{box.height}px"
			aria-labelledby="activities-{box.month}"
			bind:this={sections[index]}
		>
			<h2 id="activities-{box.month}">{monthTitle(box.month, today)}</h2>
			{#if filled.has(box.month)}
				<ul>
					{#each items.slice(box.first, box.first + box.count) as item, row (item.id)}
						<li><ActivityRow {item} day={days[box.first + row].day} /></li>
					{/each}
				</ul>
			{/if}
		</section>
	{:else}
		{#if !undated.length}<p class="none">{m.no_activities}</p>{/if}
	{/each}
	{#if undated.length}
		<section aria-labelledby="activities-undated">
			<h2 id="activities-undated">{m.no_date}</h2>
			<ul>
				{#each undated as item (item.id)}
					<li><ActivityRow {item} day={null} /></li>
				{/each}
			</ul>
		</section>
	{/if}
	<div style:height="{room}px"></div>
</div>

<style>
	.scroller {
		position: absolute;
		inset: 0;
		overflow: hidden auto;
		overscroll-behavior: contain;
		/* The page places the list itself; the browser must not correct it as well. */
		overflow-anchor: none;
	}
	section {
		contain: layout paint style;
		margin: 0 var(--rail) 0 var(--pad);
	}
	h2 {
		box-sizing: border-box;
		height: var(--heading);
		margin: 0;
		padding-top: 16px;
		color: var(--color-text-strong);
		font-size: 1.25rem;
		font-weight: 750;
		line-height: 1.2;
		letter-spacing: -0.02em;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.none {
		margin: 1.5rem var(--pad);
		color: var(--color-muted);
	}
</style>
