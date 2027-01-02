<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate } from '$lib/shared-kernel/format';
	import { formatClock } from '$lib/shared-kernel/units';
	import type { SheetFocus } from './sheet-focus.svelte';
	import { show, type PaceOver, type SheetChannel } from './sheet-format';
	import type { SheetRow, SheetRows } from './sheet-rows';
	import { messages } from '../messages';

	/** Climbs, intervals or kilometres. A row selects its part everywhere on the page. */
	let {
		list,
		channel,
		channelLabel,
		pace,
		focus,
		climbHref
	}: {
		/** The rows with their headings. */
		list: SheetRows;
		/** The measurement in the third column. */
		channel: SheetChannel;
		/** The name of that measurement. */
		channelLabel: string;
		/** The metres a pace is written over; false when the speed is shown. */
		pace: PaceOver;
		/** What the reader looks at: a moment or a part. */
		focus: SheetFocus;
		/** The page of a climb row; the chosen climb offers it. */
		climbHref: (climbId: string) => string;
	} = $props();

	/** Whether there is no difference to judge. */
	const same = (row: SheetRow) => !row.delta || row.delta.better === null;

	/** The largest value in the list; bars are sized against it. */
	const max = $derived(Math.max(1, ...list.rows.map((row) => row.value ?? 0)));
	/** A row's bar width as a share of the largest, 0 to 1. */
	const share = (row: SheetRow) => (row.value === null ? 0 : row.value / max);
	const m = messages();
</script>

{#snippet cells(row: SheetRow)}
	{const [value, unit] = $derived(show(channel, row.value, pace))}
	<span class="name">
		<b>{row.name}</b>{#if row.sub}<small>{row.sub}</small>{/if}
	</span>
	<span class="bar" aria-hidden="true">
		<i class={channel} style:width={`${share(row) * 100}%`}></i>
	</span>
	<span>{formatClock(row.seconds)}</span>
	<span>
		{value}{#if unit}&nbsp;<small>{unit}</small>{/if}
	</span>
	{#if list.versus}
		<span
			class={{ good: !same(row) && row.delta?.better, bad: !same(row) && !row.delta?.better }}
			title={row.delta?.at ? formatDate(row.delta.at) : undefined}
		>
			{row.delta?.text ?? '--'}
		</span>
	{/if}
{/snippet}

<h2>{list.title}</h2>
<div
	class={['rows', { versus: list.versus, long: pace !== false && pace < 1000 }]}
	role="group"
	aria-label={list.title}
>
	<div class="row head" aria-hidden="true">
		<span></span>
		<span></span>
		<span>{m.stat_time}</span>
		<span>{channelLabel}</span>
		{#if list.versus}<span>{list.versus}</span>{/if}
	</div>
	{#each list.rows as row (row.id)}
		{#if row.span}
			<button
				type="button"
				class="row"
				aria-pressed={focus.picked?.id === row.id}
				onclick={() => focus.toggle(row)}
			>
				{@render cells(row)}
			</button>
			{#if row.kind === 'climb' && focus.picked?.id === row.id}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
				<a class="open" href={climbHref(row.id)}>{m.open_climb}</a>
			{/if}
		{:else}
			<div class="row">{@render cells(row)}</div>
		{/if}
	{/each}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 3rem 3.4rem 4.2rem;
		align-items: center;
		gap: 0.5rem;
		box-sizing: border-box;
		width: 100%;
		min-height: 56px;
		padding: 0.4rem 0.25rem;
		border: 0;
		border-radius: 10px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: right;
	}
	.versus .row {
		grid-template-columns: minmax(0, 1fr) 3rem 3.4rem 4.2rem 4.4rem;
	}
	/* "1:43 /100 m" is longer than any other value. */
	.long .row {
		grid-template-columns: minmax(0, 1fr) 2.5rem 3.4rem 5.6rem;
	}
	.head {
		min-height: 32px;
		color: var(--color-muted);
		font-size: 14px;
	}
	.name {
		text-align: left;
	}
	.bar {
		display: block;
		height: 8px;
		border-radius: 4px;
		background: var(--color-surface-sunken);
		overflow: hidden;
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: 4px;
		min-width: 2px;
	}
	.bar i.power {
		background: var(--color-sheet-power);
	}
	.bar i.hr {
		background: var(--color-sheet-hr);
	}
	.bar i.speed {
		background: var(--color-sheet-speed);
	}
	.bar i.cadence {
		background: var(--color-sheet-cadence);
	}
	.bar i.elevation {
		background: var(--color-sheet-elevation);
	}
	b {
		font-weight: 600;
	}
	small {
		color: var(--color-muted);
		font-size: 14px;
	}
	.name small {
		display: block;
	}
	.row > :last-child {
		white-space: nowrap;
	}
	.open {
		display: flex;
		align-items: center;
		min-height: 48px;
		padding: 0 0.25rem;
		font-weight: 600;
	}
	button:hover {
		background: var(--color-surface-sunken);
	}
	.good {
		color: var(--color-ok-strong);
	}
	.bad {
		color: var(--color-danger);
	}
	button[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	button[aria-pressed='true'] :is(small, .good, .bad) {
		color: inherit;
	}
	button[aria-pressed='true'] .bar {
		background: var(--color-surface);
	}
	@container sheet-page (max-width: 560px) {
		.row {
			grid-template-columns: minmax(0, 1fr) 2.5rem 3.4rem 4.2rem;
			gap: 0.3rem;
			font-size: 15px;
		}
		.versus .row {
			grid-template-columns: minmax(0, 1fr) 1.5rem 3rem 4.3rem 4.3rem;
		}
		.head {
			font-size: 14px;
		}
		small {
			font-size: 13px;
		}
	}
</style>
