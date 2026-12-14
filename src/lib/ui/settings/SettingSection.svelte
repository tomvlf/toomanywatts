<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One Settings card: a labelled region with a jump-list anchor. It owns no state; the
	 * controls inside keep their own save and confirmation, so there is no global Save.
	 */
	let {
		id,
		title,
		description,
		tone = 'default',
		children
	}: {
		/** Fragment id for the jump list; the heading id derives from it. */
		id: string;
		title: string;
		description?: string;
		/** `danger` adds the red border; the heading text carries the meaning, not the color. */
		tone?: 'default' | 'danger';
		children: Snippet;
	} = $props();
	// Namespaced: embeds already use ids such as `devices-title` and `erase-heading`.
	const heading = $derived(`settings-${id}-heading`);
</script>

<section {id} class="card" class:danger={tone === 'danger'} aria-labelledby={heading}>
	<h2 id={heading} class="card-title">{title}</h2>
	{#if description}<p class="card-description">{description}</p>{/if}
	<div class="card-body">{@render children()}</div>
</section>

<style>
	.card {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: clamp(1rem, 4vw, 1.5rem);
		margin-block: 0 1.5rem;
		/* Clear the sticky jump list when a fragment link scrolls the card into view. */
		scroll-margin-top: 5rem;
		min-width: 0;
	}
	.card-title {
		font-size: 1.15rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--color-muted);
		margin-block-end: 0.5rem;
	}
	.card-description {
		margin-block: 0 1rem;
	}
	.card-body {
		display: grid;
		/* Without minmax, an embed's min-content (a file input) widens the card past 360 px. */
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem;
		min-width: 0;
	}
	.danger {
		border: 2px solid var(--color-danger);
		margin-block-start: 3rem;
	}
	.danger .card-title {
		color: var(--color-danger);
	}
</style>
