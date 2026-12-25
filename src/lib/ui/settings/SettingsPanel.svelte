<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * One Settings panel: a modal dialog, a bottom sheet on phones and a side panel on wide
	 * screens. The page's address decides which panel is open, so Back closes it and a link can
	 * open it. The controls inside keep their own save, status and typed confirmation.
	 */
	let {
		id,
		title,
		current,
		onclose,
		keep = false,
		children
	}: {
		id: string;
		title: string;
		/** The id of the open panel, or an empty string. */
		current: string;
		/** Clears the panel from the address; the dialog closes when that is done. */
		onclose: () => void;
		/** Keep the controls alive after closing, for work that goes on without the panel. */
		keep?: boolean;
		children: Snippet;
	} = $props();

	let dialog: HTMLDialogElement;
	const open = $derived(current === id);
	let opened = $state(false);

	$effect(() => {
		if (open) {
			opened = true;
			if (!dialog.open) dialog.showModal();
		} else if (dialog.open) {
			dialog.close();
			// Back on the card that opened it, also after a link opened the panel directly.
			document.querySelector<HTMLElement>(`a[href="#${id}"]`)?.focus({ preventScroll: true });
		}
	});
</script>

<dialog
	class="panel"
	data-in-address
	aria-labelledby="{id}-panel-title"
	closedby="any"
	bind:this={dialog}
	oncancel={(event) => {
		// The address goes first; the page behind stays inert until the panel is really closed.
		event.preventDefault();
		onclose();
	}}
	onclose={() => {
		// This event arrives after the close; a panel opened again by then stays open.
		if (open && !dialog.open) onclose();
	}}
>
	<div class="head">
		<h2 id="{id}-panel-title">{title}</h2>
		<button type="button" aria-label="Close" onclick={onclose}>
			<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
				<path d="M6 6l12 12M18 6L6 18" />
			</svg>
		</button>
	</div>
	{#if open || (keep && opened)}<div class="body">{@render children()}</div>{/if}
</dialog>

<style>
	.panel {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		max-height: 88dvh;
		margin: auto 0 0;
		padding: 0 1.25rem calc(1.25rem + env(safe-area-inset-bottom));
		overflow-y: auto;
		overscroll-behavior: contain;
		border: 0;
		border-radius: 1.5rem 1.5rem 0 0;
		background: var(--color-surface);
		color: var(--color-text);
	}
	.panel[open] {
		animation: rise 0.2s ease-out;
	}
	.panel::backdrop {
		background: var(--color-shadow);
	}
	@keyframes rise {
		from {
			transform: translateY(2rem);
			opacity: 0;
		}
	}
	.head {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 1rem 0.75rem;
		background: var(--color-surface);
	}
	.head h2 {
		font-size: 1.5rem;
	}
	.head button {
		flex: none;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		padding: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}
	.head svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}
	.body {
		display: grid;
		/* Without minmax, a control's min-content (a file input) widens the panel past 360 px. */
		grid-template-columns: minmax(0, 1fr);
		gap: 1.5rem;
	}
	/* A control whose own first heading repeats the panel title keeps it for its region only. */
	.body > :global(section:first-child > h2:first-child) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	/* The focus ring must not cover the label above the field. */
	.body :global(form > label > input:not([type='checkbox'], [type='radio'])) {
		margin-block-start: 0.5rem;
	}
	@media (min-width: 700px) {
		.panel {
			width: min(32rem, 92vw);
			height: 100dvh;
			max-height: none;
			margin: 0 0 0 auto;
			padding-inline: 1.75rem;
			border-radius: 1.5rem 0 0 1.5rem;
		}
		@keyframes rise {
			from {
				transform: translateX(2rem);
				opacity: 0;
			}
		}
	}
</style>
