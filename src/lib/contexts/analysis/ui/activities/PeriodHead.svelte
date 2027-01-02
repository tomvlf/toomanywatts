<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ViewUnit } from '../../application/queries/activity-calendar';
	import type { SummaryPart } from './labels';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/** The view switch, the current chart period, and the tools around the activity list. */
	let {
		unit,
		totals,
		title,
		summary,
		earlier,
		later,
		show,
		step,
		search,
		typeSwim = null,
		numbers
	}: {
		/** Which screen is shown. */
		unit: ViewUnit;
		/** One switch button per screen, with its useful count or time. */
		totals: readonly { unit: ViewUnit; name: string; time: SummaryPart }[];
		/** The current month or year, shown above a chart. */
		title: string;
		/** What the shown chart period holds. */
		summary: readonly SummaryPart[];
		/** Whether there is anything before or after the shown period. */
		earlier: boolean;
		/** Whether there is anything after it. */
		later: boolean;
		/** Shows List, Month or Year. */
		show: (unit: ViewUnit) => void;
		/** Goes one chart period back or forward. */
		step: (by: -1 | 1) => void;
		/** Opens the search. */
		search: () => void;
		/** Opens the panel to type a swim in; null for somebody who never swims. */
		typeSwim?: (() => void) | null;
		/** Opens all numbers. */
		numbers: () => void;
	} = $props();
</script>

{#snippet said(part: SummaryPart)}
	{#if part.label === part.text}{part.text}{:else}
		<span aria-hidden="true">{part.text}</span><span class="visually-hidden">{part.label}</span>
	{/if}
{/snippet}

<h1 class="visually-hidden">{m.activities}</h1>
{#if unit !== 'list'}
	<header>
		<div class="tools">
			<button
				type="button"
				aria-label={m.earlier_unit(unit === 'year' ? m.year : m.month)}
				disabled={!earlier}
				onclick={() => step(-1)}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
			</button>
			<button
				type="button"
				aria-label={m.later_unit(unit === 'year' ? m.year : m.month)}
				disabled={!later}
				onclick={() => step(1)}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
			</button>
		</div>
	</header>
{/if}
<div class="totals-row">
	<div class="totals" role="group" aria-label={m.activities_view}>
		{#each totals as total (total.unit)}
			<button type="button" aria-pressed={total.unit === unit} onclick={() => show(total.unit)}>
				<span class="name">{total.name}</span>
				<b>{@render said(total.time)}</b>
			</button>
		{/each}
	</div>
	{#if typeSwim}
		<button
			type="button"
			class="search"
			aria-label={m.add_typed_swim}
			aria-haspopup="dialog"
			onclick={typeSwim}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
		</button>
	{/if}
	<button
		type="button"
		class="search"
		aria-label={m.search}
		aria-haspopup="dialog"
		onclick={search}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M4 11a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM16 16l5 5" />
		</svg>
	</button>
</div>
{#if unit !== 'list'}
	<div class="period-line">
		<span class="period-title">{title}</span>
		<button type="button" class="sum" aria-haspopup="dialog" onclick={numbers}>
			<span class="visually-hidden">{m.numbers}</span>
			{#each summary as part (part.text)}<span>{@render said(part)}</span>{/each}
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
		</button>
	</div>
{/if}

<style>
	button {
		border: 0;
		color: var(--color-text-strong);
	}
	svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	header {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: flex-end;
		padding: 0.35rem var(--pad) 0;
	}
	.tools {
		display: flex;
		flex: none;
		gap: 0.5rem;
	}
	.tools button,
	.search {
		display: grid;
		place-items: center;
		flex: none;
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
	}
	.tools button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.totals-row {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;
		margin: 0.35rem var(--pad) 0;
	}
	.totals {
		display: grid;
		flex: 1;
		/* Each total gets the room its words need first, so a long year is not cut off. */
		grid-template-columns: repeat(3, auto);
		gap: 4px;
		min-width: 0;
	}
	.totals button {
		box-sizing: border-box;
		min-height: 52px;
		padding: 0.3rem 0.5rem;
		overflow: hidden;
		border-radius: 14px;
		background: none;
		font-weight: 400;
		text-align: left;
		white-space: nowrap;
	}
	.totals button:hover {
		background: var(--color-surface-sunken);
	}
	.name {
		display: block;
		overflow: hidden;
		color: var(--color-muted);
		font-size: 0.9375rem;
		line-height: 1.25;
		text-overflow: ellipsis;
	}
	.totals b {
		display: block;
		overflow: hidden;
		/* Keep the three totals compact so the list has more room. */
		font-size: 1.1875rem;
		font-weight: 750;
		line-height: 1.15;
		letter-spacing: -0.03em;
		text-overflow: ellipsis;
	}
	.totals [aria-pressed='true'],
	.totals [aria-pressed='true'] .name {
		background: var(--color-text-strong);
		color: var(--color-surface);
	}
	.period-line {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		min-height: 36px;
		padding: 0 var(--pad);
	}
	.period-title {
		color: var(--color-text-strong);
		font-size: 1rem;
		font-weight: 700;
	}
	.sum {
		display: flex;
		flex: none;
		align-items: center;
		gap: 1.1rem;
		height: 36px;
		margin-left: auto;
		padding: 0;
		background: none;
		color: var(--color-muted);
		font-size: 0.9375rem;
		font-weight: 550;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.sum:hover {
		color: var(--color-text-strong);
	}
	.sum svg {
		width: 16px;
		height: 16px;
		margin-left: -0.7rem;
	}
	.sum:focus-visible {
		outline-offset: -3px;
	}
	@container activities (min-width: 900px) {
		header {
			padding-top: 0.75rem;
		}
		.totals-row {
			margin-top: 0.75rem;
		}
		.totals button {
			padding: 0.4rem 0.7rem;
		}
		.totals b {
			font-size: 1.25rem;
		}
		.period-line {
			min-height: 48px;
		}
		.sum {
			height: 48px;
			font-size: 1rem;
		}
	}
	/* Narrow phones: the line keeps to one row where it can. */
	@container activities (max-width: 359px) {
		.period-title {
			font-size: 0.9375rem;
		}
		.sum {
			gap: 0.7rem;
			font-size: 0.875rem;
		}
	}
</style>
