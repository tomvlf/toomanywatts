<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import BackButton from '$lib/ui/BackButton.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import type { ActivityDetailDto } from '$lib/contexts/analysis/application/queries/activity-detail';
	import type { Result } from '$lib/shared-kernel/types';
	import ActivityView from './ActivityView.svelte';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	// The route carries the recording key only. Retrieve metrics locally, including on a direct visit.
	const id = $derived(page.params.id ?? '');
	const m = messages();
	/** Kept while Older or Newer loads, so walking through activities never blanks the page. */
	let found = $state.raw<Result<ActivityDetailDto> | null>(null);

	$effect(() => {
		const current = id;
		let live = true;
		application()
			.then((app) => app.activityDetail(current))
			.catch((error: unknown) => ({ ok: false as const, error: String(error) }))
			.then((result) => {
				if (live) found = result;
			});
		return () => {
			live = false;
		};
	});
</script>

{#if found?.ok}
	{#key found.value.recording.id}
		<ActivityView detail={found.value} />
	{/key}
{:else}
	<div class="message">
		<BackButton href={resolve('/activities')} />
		<h1 class="visually-hidden">{m.activity}</h1>
		{#if found}<p role="alert">{phrase(found.error)}</p>{:else}<p role="status">{m.loading}</p>{/if}
	</div>
{/if}

<style>
	.message {
		padding-block: 2rem;
	}
</style>
