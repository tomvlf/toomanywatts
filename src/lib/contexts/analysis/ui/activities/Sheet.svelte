<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';

	/**
	 * A dialog that is open for as long as it exists. Its close button, Escape and a tap beside it
	 * only ask to close: the page goes one step back in the history, which takes the dialog away.
	 */
	let {
		title,
		large = false,
		close,
		scrolled,
		children
	}: {
		title: string;
		large?: boolean;
		close: () => void;
		/** Tells how far the content was scrolled. */
		scrolled?: (top: number) => void;
		children: Snippet;
	} = $props();

	const id = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let body = $state<HTMLElement>();
	let asked = false;
	function ask() {
		if (!asked) close();
		asked = true;
	}
	/** Scroll the content, to come back to where it was. */
	export function scrollTo(top: number) {
		if (body) body.scrollTop = top;
	}
	onMount(() => {
		const opener = document.activeElement;
		dialog?.showModal();
		return () => {
			// The dialog leaves with the page's state, so the browser does not return the focus.
			setTimeout(() => {
				if (opener instanceof HTMLElement && document.activeElement === document.body)
					opener.focus({ preventScroll: true });
			});
		};
	});
</script>

<dialog
	class:large
	aria-labelledby="{id}-title"
	closedby="any"
	bind:this={dialog}
	oncancel={(event) => {
		if (event.target !== dialog) return;
		event.preventDefault();
		ask();
	}}
	onclose={ask}
>
	<div class="head">
		<h2 id="{id}-title">{title}</h2>
		<button type="button" class="close" aria-label="Close" onclick={ask}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		</button>
	</div>
	<div class="body" bind:this={body} onscroll={() => scrolled?.(body!.scrollTop)}>
		{@render children()}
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
		background: var(--color-surface);
		color: var(--color-text-strong);
		font-family: 'Figtree Variable', system-ui, sans-serif;
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
	}
	dialog::backdrop {
		background: var(--color-shadow);
	}
	.large {
		width: min(76rem, 100vw - 2.5rem);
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
	h2 {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 750;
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
		background: var(--color-surface-sunken);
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
		padding: 0.25rem 1.25rem 1.5rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	@media (max-width: 899px) {
		.large {
			width: 100vw;
			height: 100dvh;
			margin: 0;
			border-radius: 0;
		}
	}
</style>
