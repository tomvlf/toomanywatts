<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { bus } from '$lib/composition';
	import { colorScheme, registerServiceWorker } from '$lib/contexts/app-shell/module';
	import { ensurePersistentStorage } from '$lib/contexts/persistence/module';
	import AppNav from '$lib/contexts/app-shell/ui/AppNav.svelte';
	import { rideFocus } from '$lib/contexts/app-shell/ui/ride-focus.svelte';
	import Backdrop from '$lib/contexts/app-shell/ui/Backdrop.svelte';
	import ConnectionStatus from '$lib/contexts/app-shell/ui/ConnectionStatus.svelte';
	import BackgroundFailures from '$lib/contexts/app-shell/ui/BackgroundFailures.svelte';
	import { addBackgroundFailure } from '$lib/contexts/app-shell/ui/background-failures';
	import {
		applyColorScheme,
		onDeviceSchemeChange
	} from '$lib/contexts/app-shell/ui/color-scheme-dom';
	import './base.css';
	import './schemes.css';
	let { children } = $props();
	/** Apply the saved scheme before the first render; unreadable storage follows the device. */
	function applySavedScheme() {
		const saved = colorScheme()();
		applyColorScheme(saved.ok ? saved.value.choice : 'system');
	}
	if (typeof document !== 'undefined') applySavedScheme();
	let supported = $state(true),
		error = $state(''),
		update = $state<ServiceWorker>(),
		install = $state<Event & { prompt: () => Promise<void> }>(),
		failures = $state<string[]>([]);
	/** Hold the browser's one-use install prompt until the user explicitly requests installation. */
	function offer(event: Event) {
		if ('prompt' in event && typeof event.prompt === 'function') {
			event.preventDefault();
			install = event as typeof install;
		}
	}
	/** Check the host platform once for the whole SPA before registering offline support. */
	onMount(() => {
		supported =
			isSecureContext &&
			/Chrom(e|ium)/.test(navigator.userAgent) &&
			!/iPhone|iPad|iPod/.test(navigator.userAgent);
		const stop = bus.on('pwa:error', (message) => (error = message));
		const stopFailures = bus.on('BackgroundTaskFailed', ({ message }) => {
			failures = addBackgroundFailure(failures, message);
		});
		const stopScheme = onDeviceSchemeChange(applySavedScheme);
		if (supported) void registerServiceWorker(bus, (worker) => (update = worker));
		// Chromium grants or refuses silently; Settings shows the outcome and a retry.
		if (supported) void ensurePersistentStorage();
		return () => {
			stop();
			stopFailures();
			stopScheme();
		};
	});
	/**
	 * Recheck the cockpit guard at click time. Wait for the new controller before reloading
	 * so the current shell cannot be restarted under the previous worker.
	 */
	function applyUpdate() {
		if (!update || page.url.pathname.startsWith('/player')) return;
		navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
			once: true
		});
		update.postMessage({ type: 'SKIP_WAITING' });
	}
	/** Consume the deferred prompt before awaiting it to prevent duplicate install attempts. */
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
<a class="skip-link" href="#main-content">Skip to content</a>
<Backdrop hidden={page.url.pathname.startsWith('/player')} />
{#if !rideFocus.on}<AppNav pathname={page.url.pathname} />{/if}
<main id="main-content" class="wrap" tabindex="-1">
	{#if !supported}<p role="alert">
			Unsupported platform. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS. iOS,
			Safari and Firefox trainer connections are not supported.
		</p>
	{:else}
		<ConnectionStatus />
		{#if error}<p role="alert">Offline support unavailable: {error}</p>{/if}
		<!-- Kept until after the ride: the cockpit shows only the ride (DESIGN.md rule 4). -->
		{#if !page.url.pathname.startsWith('/player')}
			<BackgroundFailures messages={failures} ondismiss={() => (failures = [])} />
		{/if}
		{#if install}<button onclick={promptInstall}>Install app</button>{/if}
		{#if update && !page.url.pathname.startsWith('/player')}<button onclick={applyUpdate}>
				Apply update
			</button>{/if}
		{@render children()}
	{/if}
</main>
