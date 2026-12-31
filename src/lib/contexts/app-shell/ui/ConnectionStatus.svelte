<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { messages } from './messages';

	/** The active language's words; the layout re-mounts the shell on a switch. */
	const m = messages();

	/**
	 * Offline honesty for the whole shell (DESIGN.md rule 3): when the browser reports no
	 * connection, say so in text with an icon, and say what still works. Nothing shows while
	 * online; the app is local-first, so being online is not news. A polite live region rather
	 * than role="status", so pages keep their own single status message.
	 */
	let online = $state(true);

	onMount(() => {
		online = navigator.onLine;
		/** Ask the browser again whether there is a connection. */
		const update = () => (online = navigator.onLine);
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		return () => {
			window.removeEventListener('online', update);
			window.removeEventListener('offline', update);
		};
	});
</script>

<div aria-live="polite" class="net">
	{#if !online}
		<p>
			<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
				<path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0" />
				<path d="M3 3l18 18" />
				<circle cx="12" cy="19" r="1.4" />
			</svg>
			<strong>{m.offline}</strong>
		</p>
	{/if}
</div>

<style>
	p {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0 0 1rem;
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--color-warn-border);
		border-radius: 0.5rem;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
	}
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		flex: none;
	}
	circle {
		fill: currentColor;
		stroke: none;
	}
</style>
