<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	/**
	 * The app shell's own error page (DESIGN.md): when a lazy route cannot load, offline or
	 * on, the rider gets this page inside the shell — never the browser's default error.
	 */
	let offline = $state(false);
	onMount(() => {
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
	<title>{page.status} · Too Many Watts</title>
</svelte:head>

<section class="error-page">
	<h1>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
	<p>{page.error?.message ?? 'This page could not be loaded.'}</p>
	{#if offline}
		<p role="status">You appear to be offline. Reconnect to your network, then reload.</p>
	{:else}
		<p>The address may be wrong, or the app may need a reload.</p>
	{/if}
	<div class="actions">
		<a class="home" href={resolve('/')}>Home</a>
		<button type="button" onclick={() => window.location.reload()}>Reload</button>
	</div>
</section>

<style>
	.error-page {
		max-width: 32rem;
		margin: 2rem auto;
		padding: 1rem;
		color: var(--color-text);
	}

	.actions {
		display: flex;
		gap: 0.75rem;
		margin-top: 1rem;
	}

	.home {
		display: inline-flex;
		align-items: center;
		padding: 0.5rem 1rem;
		border-radius: 0.5rem;
		background: var(--action);
		color: var(--color-on-action);
		text-decoration: none;
	}
</style>
