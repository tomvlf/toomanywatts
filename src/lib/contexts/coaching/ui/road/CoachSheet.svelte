<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts" module>
	let nextSheetId = 1;
	/** Unique per sheet: stacked sheets must not share the labelledby id. */
	export function nextTitleId(): string {
		const id = nextSheetId;
		nextSheetId += 1;
		return `sheet-title-${id}`;
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import CoachIcon from './CoachIcon.svelte';

	/**
	 * A real <dialog> with showModal(), inside .coach so colours and the container query reach it.
	 * Title focused on opening, close button, Escape and a tap beside it close it, focus returns.
	 * Narrow: from below, at most 88dvh. Wide: from the right, 27rem.
	 */
	let {
		title,
		open = $bindable(false),
		onclose,
		children
	}: {
		title: string;
		open?: boolean;
		onclose?: () => void;
		children: import('svelte').Snippet;
	} = $props();

	let dialog: HTMLDialogElement;
	let previousFocus: Element | null = null;
	const titleId = nextTitleId();

	$effect(() => {
		if (open && dialog && !dialog.open) {
			previousFocus = document.activeElement;
			dialog.showModal();
			const heading = dialog.querySelector('h2') as HTMLElement;
			heading?.focus();
		}
		if (!open && dialog?.open) {
			dialog.close();
		}
	});

	function handleClose() {
		open = false;
		onclose?.();
		(previousFocus as HTMLElement)?.focus?.();
	}

	function onClick(event: MouseEvent) {
		if (event.target === dialog) handleClose();
	}

	onMount(() => {
		return () => {
			if (dialog?.open) dialog.close();
		};
	});
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	aria-labelledby={titleId}
	onclick={onClick}
	onclose={handleClose}
>
	<div class="sheet-top">
		<h2 id={titleId} tabindex="-1">{title}</h2>
		<button class="round" aria-label="Close" onclick={handleClose}>
			<CoachIcon name="close" />
		</button>
	</div>
	{@render children()}
</dialog>

<style>
	.sheet {
		border: 0;
		box-sizing: border-box;
		color: var(--color-text);
		width: 100%;
		max-width: 100%;
		max-height: 88dvh;
		margin: auto 0 0;
		padding: 0.75rem var(--pad, 1.25rem) max(1.25rem, env(safe-area-inset-bottom));
		border-radius: 24px 24px 0 0;
		background: var(--color-surface);
		overflow-y: auto;
		animation: rise 0.42s cubic-bezier(0.2, 0.85, 0.25, 1);
	}
	.sheet::backdrop {
		background: var(--color-veil);
		animation: fade 0.3s;
	}
	.sheet-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.5rem;
	}
	.sheet-top h2 {
		font-size: 1.5rem;
		margin: 0;
	}
	.sheet-top h2:focus {
		outline: none;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		border: 0;
		cursor: pointer;
	}
	@keyframes rise {
		from {
			translate: 0 100%;
		}
	}
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@media (min-width: 900px) {
		.sheet {
			width: 27rem;
			height: 100%;
			max-height: none;
			margin: 0 0 0 auto;
			padding: 1.5rem;
			border-radius: 24px 0 0 24px;
		}
		@keyframes rise {
			from {
				translate: 100% 0;
			}
		}
	}
</style>
