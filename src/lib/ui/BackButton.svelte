<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { messages } from '$lib/ui/messages';

	/**
	 * The one way back on a page that is not in the navigation. It does what the browser's Back
	 * does, so the page before returns where it was; opened from outside the app, there is no
	 * such page and it goes to `href`, the page this one belongs to.
	 */
	let { href }: { href: string } = $props();
	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();

	/**
	 * Go back in the browser's history when there is something to go back to. A click that opens a
	 * new tab is left alone.
	 */
	function back(event: MouseEvent) {
		if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		// Not in every browser; without it the link does its work.
		if (!window.navigation?.canGoBack) return;
		event.preventDefault();
		history.back();
	}
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve (resolved by the page) -->
<a {href} class="back" aria-label={m.back} onclick={back}>
	<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
		<path d="M19 12H5M11 6l-6 6 6 6" />
	</svg>
</a>

<style>
	.back {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin-bottom: 0.75rem;
		border-radius: 50%;
		background: var(--color-surface);
		color: var(--color-text);
		box-shadow: 0 2px 12px var(--color-lift-soft);
	}
	.back:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
