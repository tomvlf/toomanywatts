<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Step = {
		/** The accessible name and tooltip, e.g. "Harder" or "+5 W"; the face shows − or +. */
		label: string;
		keys: string;
		disabled: boolean;
		onclick: () => void;
	};

	/**
	 * The cockpit's target between two round minus and plus buttons (DESIGN.md rule 4: 48 px
	 * and larger, one tap per step). The buttons carry their words as name and tooltip.
	 */
	let {
		label,
		value,
		unit = '',
		less,
		more,
		children
	}: {
		label: string;
		/** The target as text, `--` when there is none yet. */
		value: string;
		/** Shown beside the number and read after it, e.g. "W" or "%". */
		unit?: string;
		/** Without steps the card only shows the target. */
		less?: Step;
		more?: Step;
		/** Lines under the value: share of FTP, intensity, a hint. */
		children?: Snippet;
	} = $props();
</script>

<div class="target-card" class:plain={!less || !more}>
	{#if less}<button
			class="round"
			aria-label={less.label}
			title={less.label}
			aria-keyshortcuts={less.keys}
			disabled={less.disabled}
			onclick={less.onclick}
		>
			<span aria-hidden="true">−</span>
		</button>{/if}
	<div class="middle">
		<p class="label">{label}</p>
		<p class="value">
			{value}{#if unit && value !== '--'}<span class="unit">{` ${unit}`}</span>{/if}
		</p>
		{@render children?.()}
	</div>
	{#if more}<button
			class="round"
			aria-label={more.label}
			title={more.label}
			aria-keyshortcuts={more.keys}
			disabled={more.disabled}
			onclick={more.onclick}
		>
			<span aria-hidden="true">+</span>
		</button>{/if}
</div>

<style>
	.target-card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.5rem;
	}
	.target-card.plain {
		grid-template-columns: minmax(0, 1fr);
	}
	.middle {
		min-width: 0;
		display: grid;
		gap: 0.125rem;
		text-align: center;
	}
	.middle :global(p) {
		margin: 0;
		max-width: none;
	}
	.label {
		font-size: 1rem;
		font-weight: 650;
		color: var(--color-muted);
	}
	.value {
		font-family: var(--cockpit-figures);
		font-size: clamp(2.25rem, min(10vw, 5dvh), 3.5rem);
		font-weight: 800;
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-strong);
		overflow-wrap: anywhere;
	}
	.unit {
		font-family: system-ui, sans-serif;
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-muted);
	}
	.round {
		width: clamp(3rem, min(15vw, 7dvh), 4.5rem);
		height: clamp(3rem, min(15vw, 7dvh), 4.5rem);
		padding: 0;
		border-radius: 999px;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.75rem;
		font-weight: 500;
		line-height: 1;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.round:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
</style>
