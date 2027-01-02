<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SheetChannel, Shown } from './sheet-format';
	import { messages } from '../messages';

	/** The live line above the chart: a moment, the selected span, or the whole activity. */
	let {
		scope,
		values,
		onclear
	}: {
		/** What the numbers are about, in words. */
		scope: string;
		/** The numbers with their names. */
		values: readonly Readonly<{ channel: SheetChannel; name: string; shown: Shown }>[];
		/** Present while something is selected. */
		onclear: (() => void) | null;
	} = $props();
	const m = messages();
</script>

<div class="readout" role="group" aria-label={m.readings}>
	<span class="scope">
		<b>{scope}</b>
		{#if onclear}<button type="button" onclick={onclear}>{m.clear}</button>{/if}
	</span>
	{#each values as { channel, name, shown } (channel)}
		<span class="value">
			<i class={`mark ${channel}`}></i>
			<b>
				{shown[0]}{#if shown[1]}&nbsp;<span class="unit">{shown[1]}</span>{/if}
			</b>
			<small>{name}</small>
		</span>
	{/each}
</div>

<style>
	.readout {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 1.1rem;
		min-height: 44px;
		font-size: 15px;
	}
	.scope {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 9.5rem;
	}
	button {
		min-height: 32px;
		padding: 0 0.75rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: inherit;
		font-size: 14px;
		font-weight: 400;
	}
	.value {
		display: flex;
		align-items: baseline;
		gap: 0.35rem;
	}
	.mark {
		align-self: center;
		width: 10px;
		height: 3px;
		border-radius: 2px;
	}
	.unit {
		font-weight: 400;
	}
	small {
		color: var(--color-muted);
		font-size: 14px;
	}
	.power {
		background: var(--color-sheet-power);
	}
	.hr {
		background: var(--color-sheet-hr);
	}
	.speed {
		background: var(--color-sheet-speed);
	}
	.cadence {
		background: var(--color-sheet-cadence);
	}
	.elevation {
		background: var(--color-sheet-elevation);
	}
	@container sheet-page (max-width: 560px) {
		.readout {
			align-items: start;
			gap: 0.15rem 0.9rem;
			padding-bottom: 0.5rem;
		}
		.scope {
			flex: 1 0 100%;
			min-height: 32px;
		}
		.value {
			display: grid;
			grid-template-columns: auto 1fr;
			/* The same width for every moment, so nothing moves while the finger slides. */
			min-width: 4.4rem;
			gap: 0 0.35rem;
			line-height: 1.25;
		}
		small {
			grid-column: 1 / -1;
			font-size: 13px;
			white-space: nowrap;
		}
	}
</style>
