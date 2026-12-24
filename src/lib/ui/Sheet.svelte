<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// One sheet for a page's second level (DESIGN.md rule 2): a real <dialog> with showModal(), a
	// bottom sheet on phones and a side panel from 900 px. Title focused on opening, Escape and a
	// tap beside it close it, and the browser returns focus to where it came from.
	import type { Snippet } from 'svelte';

	let {
		title,
		open = $bindable(false),
		children
	}: {
		title: string;
		open?: boolean;
		children: Snippet;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let heading = $state<HTMLElement>();

	$effect(() => {
		if (!dialog || dialog.open === open) return;
		if (open) {
			dialog.showModal();
			heading?.focus();
		} else dialog.close();
	});

	/** Whether a pointer event fell on the backdrop: the dialog's own padding is not beside it. */
	function beside(event: MouseEvent) {
		if (event.target !== dialog) return false;
		const { left, right, top, bottom } = dialog!.getBoundingClientRect();
		const { clientX: x, clientY: y } = event;
		return x < left || x > right || y < top || y > bottom;
	}
	/** A drag that starts inside, such as selecting a value, never closes the sheet. */
	let pressedBeside = false;
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	aria-label={title}
	onpointerdown={(event) => (pressedBeside = beside(event))}
	onclick={(event) => {
		if (pressedBeside && beside(event)) open = false;
	}}
	onclose={() => (open = false)}
>
	<div class="sheet-top">
		<h2 bind:this={heading} tabindex="-1">{title}</h2>
		<button type="button" class="round" aria-label="Close" onclick={() => (open = false)}>
			<svg
				viewBox="0 0 24 24"
				width="22"
				height="22"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				stroke-linecap="round"
				aria-hidden="true"
			>
				<path d="M6 6l12 12M18 6 6 18" />
			</svg>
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
	/* In from its own edge and back out: up on phones, sideways as a side panel. */
	@media (prefers-reduced-motion: no-preference) {
		.sheet {
			--away: 0 100%;
			translate: var(--away);
			transition:
				translate 0.26s cubic-bezier(0.2, 0.8, 0.2, 1),
				overlay 0.26s allow-discrete,
				display 0.26s allow-discrete;
		}
		.sheet::backdrop {
			opacity: 0;
			transition:
				opacity 0.26s,
				overlay 0.26s allow-discrete,
				display 0.26s allow-discrete;
		}
		.sheet[open] {
			translate: 0 0;
		}
		.sheet[open]::backdrop {
			opacity: 1;
		}
		@starting-style {
			.sheet[open] {
				translate: var(--away);
			}
			.sheet[open]::backdrop {
				opacity: 0;
			}
		}
	}
	@media (prefers-reduced-motion: no-preference) and (min-width: 900px) {
		.sheet {
			--away: 100% 0;
		}
	}
</style>
