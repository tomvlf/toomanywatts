<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { EMPTY } from '$lib/ui/art/empty.js';

	/**
	 * The app shell's own error page (DESIGN.md): when a lazy route cannot load, offline or
	 * on, the rider gets this page inside the shell — never the browser's default error.
	 * Behind the words stands the dead end of EMPTY.deadEnd, fixed under the whole content
	 * area, from the sidebar to the tab bar.
	 */
	let offline = $state(false);
	/** The size of the content area, for the picture behind the words. */
	let width = $state(0);
	let height = $state(0);
	onMount(() => {
		/** Notes whether there is an internet connection. */
		const update = () => (offline = !navigator.onLine);
		update();
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		return () => {
			window.removeEventListener('online', update);
			window.removeEventListener('offline', update);
		};
	});
</script>

<svelte:head>
	<title>{page.status}</title>
</svelte:head>

<div class="deadend" bind:clientWidth={width} bind:clientHeight={height}>
	{#if width > 0 && height > 0}
		<Drawing
			art={EMPTY.deadEnd(width, height, width > 700)}
			box={[0, 0, width, height]}
			class="fill"
		/>
	{/if}
</div>

<section class="error-page">
	<h1>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
	<p>{page.error?.message ?? 'This page could not be loaded.'}</p>
	{#if offline}
		<p role="status">You appear to be offline. Reconnect to your network, then reload.</p>
	{:else}
		<p>The address may be wrong, or the app may need a reload.</p>
	{/if}
	<div class="actions">
		<a class="go" href={resolve('/')}>Home</a>
		<button type="button" class="go quiet" onclick={() => window.location.reload()}>Reload</button>
	</div>
</section>

<style>
	/* Under the whole content area: from the sidebar (the rail on a small computer) to the tab
	 * bar on a phone, and from the top of the window. */
	.deadend {
		position: fixed;
		inset: 0 0 calc(3.5rem + env(safe-area-inset-bottom)) 0;
		z-index: 0;
		pointer-events: none;
	}
	.deadend > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	@media (min-width: 700px) {
		.deadend {
			inset: 0 0 0 var(--sidebar-width);
		}
	}
	.error-page {
		position: relative;
		z-index: 1;
		max-width: 32rem;
		margin: 2rem auto;
		padding: 1rem;
		/* On the fixed-color picture the words and buttons keep its ink, in every scheme. */
		color: var(--empty-ink);
	}
	.error-page .go {
		background: var(--empty-ink);
		color: var(--poster-paper);
	}
	.error-page .go.quiet {
		background: color-mix(in srgb, var(--empty-ink) 10%, var(--poster-paper));
		color: var(--empty-ink);
	}
	.error-page :focus-visible {
		outline-color: var(--empty-ink);
	}

	.actions {
		display: flex;
		gap: 0.75rem;
		margin-top: 1rem;
	}
</style>
