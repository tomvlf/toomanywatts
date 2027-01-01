<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		addDays,
		addMonths,
		railIndex,
		railMarks,
		type CalendarDay,
		type Span
	} from '../../application/queries/activity-calendar';
	import { monthTitle } from './labels';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * Every month since the first activity along the edge, newest on top: a tick as long as its
	 * time, years by name, the shown period dark. Drag it, or use the arrow keys, to go to a month.
	 */
	let {
		months,
		minutes,
		shown,
		day,
		pick
	}: {
		/** The first day of each month, newest first. */
		months: readonly CalendarDay[];
		/** The minutes of each month. */
		minutes: ReadonlyMap<CalendarDay, number>;
		/** The period that is shown. */
		shown: Span;
		/** The day the list stands at. */
		day: CalendarDay;
		/** Called to go to a month. */
		pick: (month: CalendarDay) => void;
	} = $props();

	/** The rail on the page. */
	let rail = $state<HTMLElement>();
	/** Its height, in pixels. */
	let height = $state(0);
	/** Where the finger is, while it drags. */
	let finger = $state<number | null>(null);
	/** The marks on the rail. */
	const marks = $derived(railMarks(months, minutes, height));
	/** The number of the month the list stands at. */
	const now = $derived(
		Math.max(
			0,
			months.findIndex((month) => month <= day)
		)
	);
	/** The month in words. */
	const name = (month: CalendarDay) => monthTitle(month, '');
	/** Some of the months a mark stands for are in the shown period. */
	const on = (mark: { start: number; count: number }) =>
		months
			.slice(mark.start, mark.start + mark.count)
			.some((month) => month <= shown.to && addDays(addMonths(month, 1), -1) >= shown.from);

	/** Goes to the month under the finger. */
	function drag(event: PointerEvent) {
		const box = rail!.getBoundingClientRect();
		finger = Math.max(20, Math.min(event.clientY - box.top, box.height - 20));
		const month = months[railIndex(event.clientY - box.top, box.height, months.length)];
		if (month !== months[now] || event.type === 'pointerdown') pick(month);
	}
	/** How many months each key moves. */
	const STEPS: Readonly<Record<string, number>> = {
		ArrowDown: 1,
		ArrowRight: 1,
		ArrowUp: -1,
		ArrowLeft: -1,
		PageDown: 12,
		PageUp: -12,
		Home: -Infinity,
		End: Infinity
	};
	/** Lets the keyboard choose a month. */
	function keydown(event: KeyboardEvent) {
		const step = STEPS[event.key];
		if (step === undefined) return;
		event.preventDefault();
		pick(months[Math.max(0, Math.min(months.length - 1, now + step))]);
	}
</script>

<div
	class="rail"
	role="slider"
	tabindex="0"
	aria-label={m.month}
	aria-orientation="vertical"
	aria-valuemin={0}
	aria-valuemax={months.length - 1}
	aria-valuenow={now}
	aria-valuetext={name(months[now])}
	bind:this={rail}
	bind:clientHeight={height}
	onpointerdown={(event) => {
		rail!.setPointerCapture(event.pointerId);
		drag(event);
	}}
	onpointermove={(event) => finger !== null && drag(event)}
	onpointerup={() => (finger = null)}
	onpointercancel={() => (finger = null)}
	onkeydown={keydown}
>
	{#each marks as mark (`${mark.year} ${mark.start}`)}
		{#if mark.year}
			<em class={{ on: on(mark) }} style:top="{mark.at * 100}%">{mark.year}</em>
		{:else}
			<i
				class={{ on: on(mark) }}
				style:top="{mark.at * 100}%"
				style:width="{6 + mark.length * 26}px"
			></i>
		{/if}
	{/each}
	{#if finger !== null}
		<span class="bubble" aria-hidden="true" style:top="{finger}px">{name(months[now])}</span>
	{/if}
</div>

<style>
	.rail {
		position: absolute;
		z-index: 2;
		top: var(--rail-top);
		right: 0;
		bottom: 10px;
		width: var(--rail);
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		cursor: ns-resize;
	}
	.rail:focus-visible {
		outline-offset: -3px;
	}
	i {
		position: absolute;
		right: 8px;
		height: 3px;
		border-radius: 2px;
		background: var(--color-border-strong);
		transform: translateY(-50%);
	}
	i.on {
		height: 5px;
		background: var(--color-text-strong);
	}
	em {
		position: absolute;
		right: 6px;
		padding: 0 3px;
		border-radius: 6px;
		background: var(--color-surface);
		color: var(--color-text-strong);
		font-size: 0.875rem;
		font-style: normal;
		font-weight: 700;
		line-height: 1.2;
		transform: translateY(-50%);
	}
	em.on,
	.bubble {
		background: var(--color-text-strong);
		color: var(--color-surface);
	}
	.bubble {
		position: absolute;
		right: calc(100% + 6px);
		padding: 0.5rem 1rem;
		border-radius: 99px;
		font-weight: 700;
		white-space: nowrap;
		transform: translateY(-50%);
		pointer-events: none;
	}
</style>
