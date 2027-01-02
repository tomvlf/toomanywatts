<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The OAuth callback route: Intervals.icu sends the athlete back here with ?code&state.
The query string is stripped from the address bar immediately on mount, before anything
is read or awaited, so the single-use code never sits in the URL, the history or a
referrer. The flow itself runs in CompleteOAuthConnect; this page only shows its outcome.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { integrations } from '$lib/composition/integrations';
	import type { IntervalsConnection } from '$lib/contexts/integrations/application/dto';
	import { messages } from '$lib/contexts/app-shell/ui/messages';

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** What the page says while the flow runs. */
	let status = $state(m.callback_finishing);
	/** What went wrong, in words. */
	let error = $state('');
	/** The connected account once the flow succeeded. */
	let connection = $state<IntervalsConnection | null>(null);

	onMount(() => {
		// Read the answer, then strip it from the address bar at once — before any await,
		// so the code never remains in the URL, the history entry or a referrer header.
		const params = new URLSearchParams(window.location.search);
		const code = params.get('code') ?? '';
		const state = params.get('state') ?? '';
		const denied = params.get('error');
		// Not SvelteKit's goto: that waits before it changes the address.
		window.history.replaceState(null, '', window.location.pathname);

		if (denied) {
			status = '';
			error = m.callback_cancelled;
			return;
		}
		void (async () => {
			const result = await (await integrations()).completeOAuth({ code, state });
			if (result.ok) {
				connection = result.value;
				status = m.callback_connected(result.value.athleteName ?? result.value.athleteId);
			} else {
				status = '';
				error = result.error;
			}
		})();
	});
</script>

<div class="callback">
	<h1>{m.title_intervals_callback}</h1>
	{#if connection}
		<p role="status">{status}</p>
		<p><a href={resolve('/settings')}>{m.callback_back}</a></p>
	{:else if error}
		<p role="alert">{phrase(error)}</p>
		<p><a href={resolve('/settings')}>{m.callback_back}</a> {m.callback_try_again}</p>
	{:else}
		<p role="status">{status}</p>
	{/if}
</div>

<style>
	.callback {
		max-width: 28rem;
		margin-block: 2rem;
	}
</style>
