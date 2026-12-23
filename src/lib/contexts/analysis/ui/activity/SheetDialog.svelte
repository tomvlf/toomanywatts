<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A pill that opens more about the activity over the page. The content is made on the first
	 * opening and kept, so tables and charts cost nothing until someone asks for them.
	 */
	let {
		label,
		title = label,
		large = false,
		children
	}: { label: string; title?: string; large?: boolean; children: Snippet } = $props();

	const id = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let opened = $state(false);

	function open() {
		opened = true;
		dialog?.showModal();
	}
</script>

<button type="button" class="pill" aria-haspopup="dialog" onclick={open}>{label}</button>
<dialog class:large aria-labelledby={`${id}-title`} closedby="any" bind:this={dialog}>
	<div class="head">
		<h2 id={`${id}-title`}>{title}</h2>
		<button type="button" class="close" aria-label="Close" onclick={() => dialog?.close()}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		</button>
	</div>
	<div class="body">
		{#if opened}{@render children()}{/if}
	</div>
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		width: min(34rem, 100vw - 2rem);
		max-width: none;
		max-height: min(46rem, 100dvh - 2rem);
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 18px;
		background: var(--color-sheet-surface);
		color: var(--color-sheet-ink);
		box-shadow: 0 6px 32px var(--color-sheet-shadow);
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
	}
	dialog::backdrop {
		background: var(--color-shadow);
	}
	.large {
		width: min(75rem, 100vw - 2.5rem);
		height: calc(100dvh - 2.5rem);
		max-height: none;
	}
	.head {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		padding: 0.75rem 0.75rem 0.25rem 1.25rem;
	}
	.head h2 {
		margin: 0;
		font-size: 1.25rem;
	}
	.close {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		color: inherit;
	}
	.close:hover {
		background: var(--color-sheet-soft);
	}
	.close svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}
	.body {
		flex: 1;
		min-height: 0;
		padding: 0 1.25rem 1.5rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	@media (max-width: 699px) {
		.large {
			width: 100vw;
			height: 100dvh;
			max-height: none;
			margin: 0;
			border-radius: 0;
		}
	}
</style>
