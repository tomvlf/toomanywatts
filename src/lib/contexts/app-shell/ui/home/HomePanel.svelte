<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A plain tile on Home: a heading over its content. Without content it is a tile still being
	 * read, or `--` when the read failed.
	 */
	let {
		title = '',
		href,
		side = '',
		failed = false,
		children
	}: {
		/** The heading; empty for a tile without one. */
		title?: string;
		/** The page the heading leads to. */
		href?: string;
		/** A value at the heading's right. */
		side?: string;
		/** Whether reading its content failed. */
		failed?: boolean;
		/** The content. */
		children?: Snippet;
	} = $props();
</script>

<section class="panel" aria-label={title || undefined}>
	{#if title}
		<div class="head">
			<h2>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the route resolves it -->
				{#if href}<a {href}>{title}</a>{:else}{title}{/if}
			</h2>
			{#if side}<span>{side}</span>{/if}
		</div>
	{/if}
	<div class="body" class:titled={title}>
		{#if children}{@render children()}{:else if failed}<p>--</p>{/if}
	</div>
</section>

<style>
	.panel {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: var(--panel-gap, 0.6rem);
		min-height: 0;
		padding: var(--panel-pad, 0.75rem);
		border-radius: var(--tile-radius, 1.25rem);
		background: var(--color-surface);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		font-size: var(--tile-text, 1rem);
		font-variant-numeric: tabular-nums;
		line-height: 1.4;
	}
	h2 {
		margin: 0;
		font-size: var(--tile-title, 1.25rem);
		font-weight: 700;
		line-height: 1.05;
		letter-spacing: -0.03em;
	}
	a {
		position: relative;
		display: inline;
		color: inherit;
		font-weight: inherit;
		text-decoration: none;
	}
	/* A 44 px target around a heading that stays small. */
	a::after {
		content: '';
		position: absolute;
		inset: -0.75rem;
	}
	a:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.body {
		flex: 1;
		display: grid;
		min-height: 0;
	}
	/* The room its content takes later, so the tiles around it stay where they are. */
	.titled {
		min-height: var(--panel-room, 0);
	}
	p {
		margin: 0;
		font-size: var(--tile-title, 1.25rem);
		font-weight: 700;
	}
</style>
