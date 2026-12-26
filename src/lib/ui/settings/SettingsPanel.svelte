<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Sheet from '../Sheet.svelte';

	/**
	 * One Settings panel. The page's address decides which panel is open, so Back closes it and a
	 * link can open it. The controls inside keep their own save, status and typed confirmation.
	 */
	let {
		id,
		title,
		current,
		onclose,
		keep = false,
		children
	}: {
		/** The panel's own name, as it stands in the address. */
		id: string;
		/** Its heading. */
		title: string;
		/** The id of the open panel, or an empty string. */
		current: string;
		/** Clears the panel from the address; the sheet closes when that is done. */
		onclose: () => void;
		/** Keep the controls alive after closing, for work that goes on without the panel. */
		keep?: boolean;
		/** What is in it. */
		children: Snippet;
	} = $props();

	/** Whether this is the open panel. */
	const open = $derived(current === id);
	/** Whether it was open before. */
	let opened = $state(false);

	$effect(() => {
		if (open) opened = true;
		// Back on the card that opened it, also after a link opened the panel directly.
		else if (opened)
			document.querySelector<HTMLElement>(`a[href="#${id}"]`)?.focus({ preventScroll: true });
	});
</script>

<Sheet {title} inAddress bind:open={() => open, (next) => !next && onclose()}>
	{#if open || (keep && opened)}<div class="body">{@render children()}</div>{/if}
</Sheet>

<style>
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
</style>
