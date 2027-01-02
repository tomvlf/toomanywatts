<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { WeekBars } from '../../application/queries/week-bars';
	import { formatDate, hours, shortHours } from '$lib/shared-kernel/format';
	import { messages } from '../messages';

	/**
	 * WeekBars: a week as seven bars, one height for one length of time. It only shows; the day
	 * buttons are WeekStrip's. A dashed outline is a day a workout would leave.
	 */
	let {
		week,
		top,
		label
	}: {
		/** The week to show. */
		week: WeekBars;
		/** Minutes of the highest bar, shared by the weeks that stand beside each other. */
		top: number;
		/** The name of the week. */
		label: string;
	} = $props();

	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The whole week in words, for people who hear the page. */
	const said = $derived(
		week.days
			.flatMap((day) => {
				const name = formatDate(day.date, 'weekday');
				return [
					...day.bars.map((bar) => m.bar_said(name, bar.kind, hours(bar.minutes), bar.done)),
					...(day.left !== null && !day.bars.length ? [m.said_free(name)] : []),
					...(day.goal ? [m.said_goal(name)] : [])
				];
			})
			.join('; ')
	);
	/** The height of a bar as a part of the highest one. */
	const height = (minutes: number | null) => (minutes ?? 0) / top;
</script>

<div class="strip" role="img" aria-label={m.bars_aria(label, said)}>
	{#each week.days as day (day.date)}
		<div class={['day', { now: day.today }]}>
			<span class="col">
				{#if day.left !== null && !day.bars.length}
					<i class="ghost" style:--h={height(day.left)}></i>
				{/if}
				{#each day.bars as bar (bar.id)}
					<i class={{ done: bar.done }} data-kind={bar.kind} style:--h={height(bar.minutes)}></i>
				{/each}
			</span>
			<b>{formatDate(day.date, 'weekdayShort')}</b>
			<small>
				{#if day.bars.length}{shortHours(day.minutes)}{:else if day.goal}{m.goal}{/if}
			</small>
		</div>
	{/each}
</div>

<style>
	.strip {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: var(--bars-gap, 6px);
		text-align: center;
	}
	.day {
		/* The words shrink with a narrow day, so two days never touch. */
		container-type: inline-size;
		display: grid;
		grid-template: 1fr auto auto / minmax(0, 1fr);
		gap: 2px;
	}
	.col {
		position: relative;
		display: flex;
		align-items: flex-end;
		gap: 2px;
		height: var(--bars-height, 92px);
	}
	i {
		flex: 1 1 100%;
		min-width: 0;
		height: max(14px, calc(var(--h) * 100%));
		border-radius: var(--bars-radius, 8px);
		background: var(--color-effort-other);
	}
	i[data-kind='easy'] {
		background: var(--color-effort-easy);
	}
	i[data-kind='long'] {
		background: var(--color-effort-long);
	}
	i[data-kind='hard'] {
		background: var(--color-effort-hard);
	}
	.done {
		opacity: 0.45;
	}
	.ghost {
		box-sizing: border-box;
		border: 2px dashed var(--color-muted);
		background: none;
	}
	b {
		font-size: min(var(--bars-text, 0.875rem), 46cqi);
		font-weight: 600;
		line-height: 1.35;
	}
	.now b {
		font-weight: 800;
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 4px;
	}
	small {
		min-height: 1.35em;
		font-size: min(var(--bars-text, 0.875rem), 46cqi);
		line-height: 1.35;
	}
</style>
