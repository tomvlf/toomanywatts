<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The frame around every page: the navigation, messages about updates and being offline, and what
Back does.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		bus,
		keepChosenFigures,
		selectedSport,
		phoneCopyWaits,
		startIntervalsSync,
		startPhoneBackup
	} from '$lib/composition';
	import { getSport, sportName, SPORTS } from '$lib/shared-kernel/sports';
	import {
		colorScheme,
		isNative,
		language,
		registerServiceWorker
	} from '$lib/contexts/app-shell/module';
	import { ensurePersistentStorage } from '$lib/contexts/persistence/module';
	import AppNav from '$lib/contexts/app-shell/ui/AppNav.svelte';
	import { rideFocus } from '$lib/contexts/app-shell/ui/ride-focus.svelte';
	import { bleed as coachBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import { scrollWhenHighEnough } from '$lib/contexts/app-shell/ui/late-scroll';
	import { PAGE_TITLES } from '$lib/contexts/app-shell/ui/page-titles';
	import { catalogs } from '$lib/contexts/app-shell/ui/messages';
	import { applyLanguageChoice } from '$lib/contexts/app-shell/ui/language-dom';
	import { locale } from '$lib/ui/i18n.svelte';
	import { closeSheetOnBack } from '$lib/ui/back';
	import Backdrop from '$lib/contexts/app-shell/ui/Backdrop.svelte';
	import ConnectionStatus from '$lib/contexts/app-shell/ui/ConnectionStatus.svelte';
	import BackgroundFailures from '$lib/contexts/app-shell/ui/BackgroundFailures.svelte';
	import { addBackgroundFailure } from '$lib/contexts/app-shell/ui/background-failures';
	import {
		applyColorScheme,
		onDeviceSchemeChange
	} from '$lib/contexts/app-shell/ui/color-scheme-dom';
	import { readToday } from './player/read-today';
	import '@fontsource-variable/figtree';
	import './base.css';
	import './schemes.css';
	/** The page that is open. */
	let { children } = $props();
	/** Apply the saved scheme before the first render; unreadable storage follows the device. */
	function applySavedScheme() {
		const saved = colorScheme()();
		applyColorScheme(saved.ok ? saved.value.choice : 'system');
	}
	if (typeof document !== 'undefined') applySavedScheme();
	/** Speak the saved language before the first render; unreadable storage follows the browser. */
	function applySavedLanguage() {
		const saved = language()();
		applyLanguageChoice(saved.ok ? saved.value.choice : 'system');
	}
	if (typeof document !== 'undefined') applySavedLanguage();
	/** The active language's words, reactive: the layout itself is not re-mounted on a switch. */
	const m = $derived(catalogs[locale.active]);
	/** Why the app cannot work offline, in words. */
	let error = $state(''),
		update = $state<() => void>(),
		refusal = $state(false),
		/** Another tab applied an update; this tab still runs the previous version. */
		older = $state(false),
		/** The browser's offer to install the app; empty when there is none. */
		install = $state<Event & { prompt: () => Promise<void> }>(),
		failures = $state<string[]>([]),
		/** A copy of the data came along from another phone and waits for an answer. */
		phoneCopy = $state(false);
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
		// A saved Intervals.icu key consents to background sync (AGENTS.md rule 3): start the
		// triggers on every page at app start, so an unfinished history import resumes by
		// itself instead of waiting for a page that composes the whole application.
		startIntervalsSync();
		startPhoneBackup();
		const stop = bus.on('pwa:error', (message) => (error = message));
		const stopFailures = bus.on('BackgroundTaskFailed', ({ message }) => {
			failures = addBackgroundFailure(failures, message);
		});
		const stopScheme = onDeviceSchemeChange(applySavedScheme);
		// A native shell bundles the app with the app itself: updates ship with it, never
		// mid-ride, so there is no service worker to register or to refuse.
		if (isSecureContext && 'serviceWorker' in navigator && !isNative())
			void registerServiceWorker(bus, {
				waiting: (apply) => (update = apply),
				refused: () => (refusal = true),
				replaced: () => {
					older = true;
					update = undefined;
					refusal = false;
				}
			});
		keepChosenFigures();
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
		refusal = false;
		update();
	}
	/**
	 * A tab left on the previous version may lack the code of a page it has not opened yet,
	 * and offline it cannot fetch it. Load the next page whole instead: the same navigation,
	 * from the new version. The cockpit is left to its own leave guard; an update never
	 * takes over while a cockpit is open.
	 */
	beforeNavigate(({ to, cancel, willUnload }) => {
		if (!older || willUnload || !to || page.url.pathname.startsWith('/player')) return;
		cancel();
		location.assign(to.url);
	});
	/** Where the page that Back returns to was scrolled; null on every other navigation. */
	let returnTo: number | null = null;
	/** Stops the scrolling that is still going on. */
	let stopScroll: (() => void) | undefined;
	beforeNavigate((navigation) => {
		if (closeSheetOnBack(navigation)) return;
		returnTo = navigation.type === 'popstate' ? (navigation.to?.scroll?.y ?? null) : null;
	});
	afterNavigate(() => {
		void phoneCopyWaits().then((waits) => (phoneCopy = waits));
		stopScroll?.();
		stopScroll = undefined;
		const main = document.getElementById('main-content');
		if (main && returnTo && Math.abs(scrollY - returnTo) > 1)
			stopScroll = scrollWhenHighEnough(returnTo, main);
		returnTo = null;
	});
	/** A ride without a session, in the sport last looked at. */
	function freeRide() {
		const sport = getSport(selectedSport.id);
		// A phone cannot record in the water.
		const { id, label } = sport.ok && sport.value.records ? sport.value : SPORTS.ride!;
		return { label: m.free_sport(sportName(id, label)), sport: id };
	}
	/** Pages that draw to every edge of the space beside the navigation (base.css, main.bleed). */
	const bleed = $derived(
		page.route.id === '/' ||
			page.route.id === '/activity/[id]' ||
			page.route.id === '/activities' ||
			page.route.id === '/climbs' ||
			page.route.id === '/player' ||
			page.route.id === '/library' ||
			page.route.id === '/pool/[id]' ||
			coachBleed.on
	);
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

{#snippet shellNotices()}
	<ConnectionStatus />
	{#if error}<p role="alert">{phrase(m.offline_unavailable(error))}</p>{/if}
	<!-- Kept until after the ride: the cockpit shows only the ride (DESIGN.md rule 4). -->
	{#if !page.url.pathname.startsWith('/player')}
		<BackgroundFailures messages={failures} ondismiss={() => (failures = [])} />
	{/if}
	{#if phoneCopy && !['/player', '/settings'].some((path) => page.url.pathname.startsWith(path))}
		<p role="status">
			{m.phone_copy_found} <a href={resolve('/settings#backups')}>{m.phone_copy_open}</a>
		</p>
	{/if}
	{#if install}<button onclick={promptInstall}>{m.install_app}</button>{/if}
	{#if update && !page.url.pathname.startsWith('/player')}<button onclick={applyUpdate}>
			{m.apply_update}
		</button>{/if}
	{#if refusal && !page.url.pathname.startsWith('/player')}<p role="status">
			{m.update_refusal}
		</p>{/if}
	{#if older && !page.url.pathname.startsWith('/player')}
		<p role="status">
			{m.updated_other_tab}
			<button onclick={() => location.reload()}>{m.reload}</button>
		</p>
	{/if}
{/snippet}

<svelte:head>
	<!-- An unknown address has no route; the error page names itself. -->
	{#if page.route.id}<title>{m[PAGE_TITLES[page.route.id]]}</title>{/if}
</svelte:head>
<svelte:window onbeforeinstallprompt={offer} />
<a class="skip-link" href="#main-content">{m.skip_to_content}</a>
<Backdrop hidden={bleed || page.url.pathname.startsWith('/player')} />
<!-- A language switch re-mounts the navigation and the page, so every component reads its
     words and every date and number formats itself in the new locale. -->
{#key locale.active}
	{#if !rideFocus.on}<AppNav pathname={page.url.pathname} {freeRide} {readToday} />{/if}
	<main id="main-content" class={['wrap', { bleed }]} tabindex="-1">
		<div class="shell-notices">{@render shellNotices()}</div>
		{@render children()}
	</main>
{/key}
