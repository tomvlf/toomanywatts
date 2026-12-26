<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One labelled status row: what it is, its state in words, then what to do about it.
	 * The state is always text, never a color or icon alone, and a missing value reads `--`.
	 */
	let {
		label,
		value,
		detail,
		action
	}: {
		/** What the row is about. */
		label: string;
		/** Current state in words; null when not known yet. */
		value: string | null;
		/** The next step or the consequence, in a plain sentence. */
		detail?: string;
		/** A button or link at the end. */
		action?: Snippet;
	} = $props();
</script>

<dl class="row">
	<dt>{label}</dt>
	<dd class="value">{value ?? '--'}</dd>
	{#if detail}<dd class="detail">{detail}</dd>{/if}
	{#if action}<dd class="action">{@render action()}</dd>{/if}
</dl>

<style>
	.row {
		display: grid;
		gap: 0.15rem;
		margin: 0;
		padding-block: 0.75rem;
		border-block-end: 1px solid var(--color-border);
		min-height: 48px;
	}
	dt {
		font-weight: 700;
	}
	dd {
		margin: 0;
		max-width: 65ch;
	}
	.value {
		font-weight: 600;
	}
	.detail {
		color: var(--color-muted);
	}
	.action {
		margin-block-start: 0.4rem;
	}
</style>
