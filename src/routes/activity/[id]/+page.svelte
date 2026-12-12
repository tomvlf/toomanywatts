<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application, selectedSport } from '$lib/composition';
	import { sportId } from '$lib/shared-kernel/sports';
	import ActivityMetrics from '$lib/contexts/app-shell/ui/ActivityMetrics.svelte';
	// The route carries the recording key only. Retrieve metrics locally, including on a direct visit.
	let id = $derived(page.params.id ?? '');
</script>

<h1>Activity</h1>
{#await application().then((app) => app.activity(id))}
	<p>Opening activity...</p>
{:then result}
	{#if result.ok}
		<ActivityMetrics record={result.value} />
		<a href={resolve('/progress')} onclick={() => (selectedSport.id = sportId(result.value.sport))}>
			View progress
		</a>
	{:else}<p role="alert">{result.error}</p>{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}
