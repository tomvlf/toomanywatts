<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { bus } from '$lib/composition';
	import { register } from '$lib/contexts/app-shell/infrastructure/pwa/register';
	import './base.css';
	let { children } = $props();
	const links = [
		['/', 'Home'],
		['/library', 'Library'],
		['/player', 'Train'],
		['/coach', 'Coach'],
		['/settings', 'Settings']
	] as const;
	let supported = $state(true),
		error = $state(''),
		update = $state<ServiceWorker>(),
		install = $state<Event & { prompt: () => Promise<void> }>();
	function offer(event: Event) {
		if ('prompt' in event && typeof event.prompt === 'function') {
			event.preventDefault();
			install = event as typeof install;
		}
	}
	onMount(() => {
		supported =
			isSecureContext &&
			/Chrom(e|ium)/.test(navigator.userAgent) &&
			!/iPhone|iPad|iPod/.test(navigator.userAgent);
		const stop = bus.on('pwa:error', (message) => (error = message));
		if (supported) void register(bus, (worker) => (update = worker));
		return stop;
	});
	function applyUpdate() {
		if (!update || page.url.pathname.startsWith('/player')) return;
		navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
			once: true
		});
		update.postMessage({ type: 'SKIP_WAITING' });
	}
	async function promptInstall() {
		const event = install;
		install = undefined;
		try {
			await event?.prompt();
		} catch (reason) {
			error = String(reason);
		}
	}
</script>

<svelte:window onbeforeinstallprompt={offer} />
<svelte:head><title>Too Many Watts</title></svelte:head>
<header>
	<div class="wrap">
		<a class="brand" href={resolve('/')}>
			<img src="/icons/192.png" alt="" width="38" height="38" />Too Many Watts
		</a>
		<nav>
			{#each links as link (link[0])}<a
					aria-current={page.url.pathname === link[0] ? 'page' : undefined}
					href={resolve(link[0])}
				>
					{link[1]}
				</a>{/each}
		</nav>
	</div>
</header>
<main class="wrap">
	{#if !supported}<p role="alert">
			Unsupported platform. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS. iOS,
			Safari and Firefox trainer connections are not supported.
		</p>
	{:else}
		{#if error}<p role="alert">Offline support unavailable: {error}</p>{/if}
		{#if install}<button onclick={promptInstall}>Install app</button>{/if}
		{#if update && !page.url.pathname.startsWith('/player')}<button onclick={applyUpdate}>
				Apply update
			</button>{/if}
		{@render children()}
	{/if}
</main>
<footer class="wrap">
	<a href={resolve('/routes')}>Routes</a> <a href={resolve('/progress')}>Progress</a>
	<a href={resolve('/calendar')}>Calendar</a> <a href={resolve('/privacy')}>Privacy</a>
</footer>
