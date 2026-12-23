<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SheetFocus } from './sheet-focus.svelte';
	import type { EffortRow } from './sheet-numbers';

	/** Best efforts beside the best of the weeks before; each selects where it happened. */
	let { efforts, focus }: { efforts: readonly EffortRow[]; focus: SheetFocus } = $props();
</script>

<section aria-label="Best efforts">
	<h2>Best efforts</h2>
	<div role="group" aria-label="Beside the six weeks before">
		{#each efforts as effort (effort.id)}
			<button
				type="button"
				disabled={!effort.span}
				aria-pressed={focus.picked?.id === effort.id}
				onclick={() =>
					focus.toggle({ id: effort.id, name: `Best ${effort.label}`, span: effort.span })}
			>
				<span>{effort.label}</span>
				<i>
					{#if effort.share !== null}
						<b class:best={effort.best} style:width={`${effort.share * 100}%`}></b>
					{/if}
				</i>
				<strong>{effort.watts}</strong>
				<small>{effort.note}</small>
			</button>
		{/each}
	</div>
</section>

<style>
	button {
		display: grid;
		grid-template-columns: 3.4rem minmax(0, 1fr) 3.6rem 5.6rem;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		min-height: 44px;
		padding: 0 0.5rem;
		border: 0;
		border-radius: 8px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
	}
	button:disabled {
		cursor: default;
	}
	button:not(:disabled):hover {
		background: var(--color-sheet-soft);
	}
	i {
		height: 8px;
		border-radius: 4px;
		background: var(--color-sheet-track);
	}
	b {
		display: block;
		height: 100%;
		border-radius: 4px;
		background: var(--color-sheet-ghost);
	}
	.best {
		background: var(--color-sheet-ink);
	}
	strong {
		font-weight: 600;
		text-align: right;
	}
	small {
		color: var(--color-sheet-muted);
		font-size: 14px;
	}
	button[aria-pressed='true'] {
		background: var(--color-sheet-ink);
		color: var(--color-sheet-surface);
	}
	button[aria-pressed='true'] small {
		color: inherit;
	}
</style>
