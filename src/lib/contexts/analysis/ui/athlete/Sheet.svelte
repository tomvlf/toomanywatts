<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// One sheet for the Athlete page's second level: a real <dialog> with showModal(), a bottom
	// sheet on phones and a side panel from 900 px. Title focused on opening, Escape and a tap
	// beside it close it, focus returns to where it came from (DESIGN.md rule 2 pattern).
	import { onMount, type Snippet } from 'svelte';

	let {
		title,
		open = $bindable(false),
		onclose,
		children
	}: {
		title: string;
		open?: boolean;
		onclose?: () => void;
		children: Snippet;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let previousFocus: Element | null = null;

	$effect(() => {
		if (open && dialog && !dialog.open) {
			previousFocus = document.activeElement;
			dialog.showModal();
			(dialog.querySelector('h2') as HTMLElement | null)?.focus();
		}
		if (!open && dialog?.open) dialog.close();
	});

	function handleClose() {
		open = false;
		onclose?.();
		(previousFocus as HTMLElement | null)?.focus?.();
	}

	function onClick(event: MouseEvent) {
		if (event.target === dialog) handleClose();
	}

	onMount(() => () => {
		if (dialog?.open) dialog.close();
	});
</script>

<dialog bind:this={dialog} class="sheet" aria-label={title} onclick={onClick} onclose={handleClose}>
	<div class="sheet-top">
		<h2 tabindex="-1">{title}</h2>
		<button type="button" class="round" aria-label="Close" onclick={handleClose}>
			<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
		</button>
	</div>
	<div class="body">
		{@render children()}
	</div>
</dialog>

<style>
	.sheet {
		box-sizing: border-box;
		width: 100%;
		max-width: 100%;
		max-height: 92dvh;
		margin: auto 0 0;
		padding: 1rem 1.25rem max(1.25rem, env(safe-area-inset-bottom));
		border: 0;
		border-radius: 24px 24px 0 0;
		background: var(--color-surface);
		color: var(--color-text);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.sheet::backdrop {
		background: var(--color-veil);
	}
	.sheet-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.sheet-top h2 {
		margin: 0;
		font-size: 1.75rem;
		font-weight: 700;
	}
	.sheet-top h2:focus-visible {
		outline: none;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		cursor: pointer;
	}
	.round:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	@media (min-width: 900px) {
		.sheet {
			width: 30rem;
			height: 100dvh;
			max-height: none;
			margin: 0 0 0 auto;
			border-radius: 24px 0 0 24px;
			padding: 1.5rem;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.sheet[open] {
			animation: rise 0.24s cubic-bezier(0.2, 0.8, 0.2, 1);
		}
		@keyframes rise {
			from {
				translate: 0 40px;
				opacity: 0;
			}
		}
	}
</style>
