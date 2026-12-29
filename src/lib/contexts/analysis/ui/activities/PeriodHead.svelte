<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ViewUnit } from '../../application/queries/activity-calendar';
	import type { SummaryPart } from './labels';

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
		/** Opens all numbers. */
		numbers: () => void;
	} = $props();
</script>

{#snippet said(part: SummaryPart)}
	{#if part.label === part.text}{part.text}{:else}
		<span aria-hidden="true">{part.text}</span><span class="visually-hidden">{part.label}</span>
	{/if}
{/snippet}

<header>
	<h1>Activities</h1>
	<div class="tools">
		{#if unit !== 'list'}
			<button
				type="button"
				aria-label="Earlier {unit}"
				disabled={!earlier}
				onclick={() => step(-1)}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
			</button>
			<button type="button" aria-label="Later {unit}" disabled={!later} onclick={() => step(1)}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
			</button>
		{/if}
		<button type="button" aria-label="Search" aria-haspopup="dialog" onclick={search}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M4 11a7 7 0 1 0 14 0 7 7 0 1 0-14 0zM16 16l5 5" />
			</svg>
		</button>
	</div>
</header>
<div class="totals" role="group" aria-label="Activities view">
	{#each totals as total (total.unit)}
		<button type="button" aria-pressed={total.unit === unit} onclick={() => show(total.unit)}>
			<span class="name">{total.name}</span>
			<b>{@render said(total.time)}</b>
		</button>
	{/each}
</div>
{#if unit !== 'list'}
	<div class="period-line">
		<span class="period-title">{title}</span>
		<button type="button" class="sum" aria-haspopup="dialog" onclick={numbers}>
			<span class="visually-hidden">Numbers:</span>
			{#each summary as part (part.text)}<span>{@render said(part)}</span>{/each}
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
		</button>
	</div>
{/if}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		flex: none;
		align-items: center;
		justify-content: space-between;
		padding: 0.35rem var(--pad) 0;
	}
	h1 {
		margin: 0;
		font-size: 1.75rem;
		font-weight: 750;
		letter-spacing: -0.03em;
	}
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
	.tools {
		display: flex;
		gap: 0.5rem;
	}
	.tools button {
		display: grid;
		place-items: center;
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
	.totals {
		display: grid;
		flex: none;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
		margin: 0.35rem calc(var(--pad) - 0.5rem) 0;
	}
	.totals button {
		box-sizing: border-box;
		min-height: 64px;
		padding: 0.45rem 0.6rem;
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
		/* Three totals share the width, so large text grows only until one would be cut off. */
		font-size: min(1.375rem, max(22px, 6.4vw));
		font-weight: 750;
		line-height: 1.2;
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
			padding-top: 1.25rem;
		}
		.totals {
			margin-top: 1rem;
		}
		.totals button {
			padding: 0.7rem 0.9rem;
		}
		.totals b {
			font-size: 1.75rem;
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
