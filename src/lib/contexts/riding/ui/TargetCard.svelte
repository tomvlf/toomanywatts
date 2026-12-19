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
		less,
		more,
		children
	}: {
		label: string;
		/** The target as text, `--` when there is none yet. */
		value: string;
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
		<p class="value">{value}</p>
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
		gap: 0.5rem;
		padding: 0.25rem 0.5rem;
		border: 1px solid var(--color-control-border-soft);
		border-radius: 1.25rem;
		background: var(--color-surface-sunken);
	}
	.target-card.plain {
		grid-template-columns: minmax(0, 1fr);
	}
	.middle {
		min-width: 0;
		text-align: center;
	}
	.middle :global(p) {
		margin: 0;
	}
	.label {
		font-size: 1rem;
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--color-muted);
	}
	.value {
		font-family: var(--cockpit-figures);
		font-size: clamp(2rem, min(10vw, 5dvh), 4rem);
		font-style: italic;
		font-weight: 800;
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}
	.round {
		width: clamp(3rem, min(15vw, 7dvh), 5rem);
		height: clamp(3rem, min(15vw, 7dvh), 5rem);
		padding: 0;
		border-radius: 999px;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 2.25rem;
		font-weight: 500;
		line-height: 1;
	}
	.round:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
</style>
