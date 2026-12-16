<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { application, bus } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import type { ClimbAttemptDto, ClimbDetailDto } from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import ClimbBandProfile from '$lib/contexts/analysis/ui/climbs/ClimbBandProfile.svelte';
	import ClimbStatsStrip from '$lib/contexts/analysis/ui/climbs/ClimbStatsStrip.svelte';
	import ClimbSteepestWindows from '$lib/contexts/analysis/ui/climbs/ClimbSteepestWindows.svelte';
	import ClimbDetailMap from '$lib/contexts/analysis/ui/climbs/ClimbDetailMap.svelte';
	import ClimbAttemptsTable from '$lib/contexts/analysis/ui/climbs/ClimbAttemptsTable.svelte';

	/**
	 * One climb detail page: exact stats lead, the climb's profile in fixed grade bands with
	 * a table of the same stretches answers where it rises, fixed steepest windows provide the
	 * exact adjacent table, a lazy map shows the climb, and a table lists every attempt.
	 */
	const tiles = basemapTiles();
	let detail = $state<Result<ClimbDetailDto | null> | null>(null);
	let attempts = $state<Result<readonly ClimbAttemptDto[]> | null>(null);
	let id = $derived(page.params.id ?? '');

	/** Reload both detail projections after a route change or a terrain job completes. */
	async function loadDetail(activeId: string) {
		detail = null;
		attempts = null;
		try {
			const app = await application();
			const [found, history] = await Promise.all([
				app.getClimb(activeId),
				app.getClimbAttempts(activeId)
			]);
			detail = found;
			attempts = history;
		} catch (cause) {
			detail = { ok: false, error: `Cannot open the climb: ${String(cause)}` };
		}
	}

	$effect(() => {
		void id;
		void loadDetail(id);
		return () => {
			// The async application calls are detached; bus completion will reload a live route.
		};
	});

	onMount(() =>
		bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void loadDetail(id);
		})
	);
</script>

<div class="climbs-detail-page">
	<a href={resolve('/climbs')}>Climbs</a>
	{#if detail === null}
		<p role="status">Opening climb...</p>
	{:else if !detail.ok}
		<p role="alert">Couldn't open the climb. {detail.error}</p>
	{:else if !detail.value}
		<p role="alert">This climb is not on this device.</p>
	{:else}
		<h1>{detail.value.name}</h1>
		{#if detail.value.namedVariant}<p>{detail.value.namedVariant}</p>{/if}
		<ClimbStatsStrip detail={detail.value} />

		<section aria-labelledby="climb-profile-heading">
			<h2 id="climb-profile-heading">How steep each stretch is</h2>
			{#if detail.value.profile}
				<ClimbBandProfile profile={detail.value.profile} label={detail.value.name} />
			{:else}
				<p role="note">
					No measured altitude to draw a profile from. The climb has no elevation context.
				</p>
			{/if}
		</section>

		<ClimbSteepestWindows climb={detail.value.climb} />
		<ClimbDetailMap detail={detail.value} {tiles} />
		<section aria-labelledby="attempts-heading">
			<h2 id="attempts-heading">Attempts</h2>
			{#if attempts === null}
				<p role="status">Loading attempt history...</p>
			{:else if !attempts.ok}
				<p role="alert">Couldn't load attempt history. {attempts.error}</p>
			{:else if attempts.value.length <= 1}
				<p role="status">Seen once — ride it again to build history.</p>
			{:else}
				<ClimbAttemptsTable attempts={attempts.value} />
			{/if}
		</section>
	{/if}
</div>

<style>
	h1 {
		margin: 1.25rem 0 0.75rem;
	}
	section {
		margin-top: 1.25rem;
	}
</style>
