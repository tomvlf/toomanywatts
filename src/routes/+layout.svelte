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
	let error = $state(''),
		update = $state<() => void>(),
		refusal = $state(''),
		install = $state<Event & { prompt: () => Promise<void> }>(),
		failures = $state<string[]>([]);
	/** Hold the browser's one-use install prompt until the user explicitly requests installation. */
	function offer(event: Event) {
		if ('prompt' in event && typeof event.prompt === 'function') {
			event.preventDefault();
			install = event as typeof install;
		}
	}
	/**
	 * Register capability-based shell support without replacing routes or hiding the app on
	 * browsers that lack Bluetooth or Geolocation. Those features report their own limitations
	 * only when the athlete tries to use them.
	 */
	onMount(() => {
		const stop = bus.on('pwa:error', (message) => (error = message));
		const stopFailures = bus.on('BackgroundTaskFailed', ({ message }) => {
			failures = addBackgroundFailure(failures, message);
		});
		const stopScheme = onDeviceSchemeChange(applySavedScheme);
		if (isSecureContext && 'serviceWorker' in navigator)
			void registerServiceWorker(bus, {
				waiting: (apply) => (update = apply),
				refused: () =>
					(refusal = 'A ride cockpit is open in another tab. Close the ride cockpit to update.')
			});
		// Chromium grants or refuses silently; Settings shows the outcome and a retry.
		void ensurePersistentStorage();
		return () => {
			stop();
			stopFailures();
			stopScheme();
		};
	});
	/**
	 * Recheck the cockpit guard at click time. The service worker checks the other tabs
	 * itself and refuses while one holds the cockpit; the page reloads once the update
	 * controls it.
	 */
	function applyUpdate() {
		if (!update || page.url.pathname.startsWith('/player')) return;
		refusal = '';
		update();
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
	{#if refusal && !page.url.pathname.startsWith('/player')}<p role="status">{refusal}</p>{/if}
	{@render children()}
</main>
