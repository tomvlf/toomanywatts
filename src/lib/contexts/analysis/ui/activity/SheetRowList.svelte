<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatClock } from '$lib/shared-kernel/units';
	import { formatDay } from './when';
	import type { SheetFocus } from './sheet-focus.svelte';
	import { show, type SheetChannel } from './sheet-format';
	import type { SheetRow, SheetRows } from './sheet-rows';

	/** Climbs, intervals or kilometres. A row selects its part everywhere on the page. */
	let {
		list,
		channel,
		channelLabel,
		pace,
		focus
	}: {
		list: SheetRows;
		channel: SheetChannel;
		channelLabel: string;
		pace: boolean;
		focus: SheetFocus;
	} = $props();

	const same = (row: SheetRow) => !row.delta || row.delta.better === null;
</script>

{#snippet cells(row: SheetRow)}
	{@const [value, unit] = show(channel, row.value, pace)}
	<span class="name">
		<b>{row.name}</b>{#if row.sub}<small>{row.sub}</small>{/if}
	</span>
	<span>{formatClock(row.seconds)}</span>
	<span>
		{value}{#if unit}&nbsp;<small>{unit}</small>{/if}
	</span>
	{#if list.versus}
		<span
			class:good={!same(row) && row.delta?.better}
			class:bad={!same(row) && !row.delta?.better}
			title={row.delta?.at ? formatDay(row.delta.at) : undefined}
		>
			{row.delta?.text ?? '--'}
		</span>
	{/if}
{/snippet}

<h2>{list.title}</h2>
<div class="rows" class:versus={list.versus} role="group" aria-label={list.title}>
	<div class="row head" aria-hidden="true">
		<span></span>
		<span>Time</span>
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
		{:else}
			<div class="row">{@render cells(row)}</div>
		{/if}
	{/each}
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 3.4rem 4.2rem;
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
		grid-template-columns: minmax(0, 1fr) 3.4rem 4.2rem 4rem;
	}
	.head {
		min-height: 32px;
		color: var(--color-sheet-muted);
		font-size: 14px;
	}
	.name {
		text-align: left;
	}
	b {
		font-weight: 600;
	}
	small {
		color: var(--color-sheet-muted);
		font-size: 14px;
	}
	.name small {
		display: block;
	}
	.row > :last-child {
		white-space: nowrap;
	}
	button:hover {
		background: var(--color-sheet-soft);
	}
	.good {
		color: var(--color-sheet-good);
	}
	.bad {
		color: var(--color-sheet-bad);
	}
	button[aria-pressed='true'] {
		background: var(--color-sheet-ink);
		color: var(--color-sheet-surface);
	}
	button[aria-pressed='true'] :is(small, .good, .bad) {
		color: inherit;
	}
	@container sheet-page (max-width: 560px) {
		.row {
			gap: 0.3rem;
			font-size: 15px;
		}
		.head {
			font-size: 14px;
		}
		small {
			font-size: 13px;
		}
	}
</style>
