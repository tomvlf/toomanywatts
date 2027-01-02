<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import BackButton from '$lib/ui/BackButton.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { application, bus } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import {
		ATHLETE_CLIMB_NAME_MAX,
		type ClimbAttemptDto,
		type ClimbDetailDto
	} from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import { startRoad } from '../../start-road';
	import ClimbBandProfile from '$lib/contexts/analysis/ui/climbs/ClimbBandProfile.svelte';
	import ClimbStatsStrip from '$lib/contexts/analysis/ui/climbs/ClimbStatsStrip.svelte';
	import ClimbSteepestWindows from '$lib/contexts/analysis/ui/climbs/ClimbSteepestWindows.svelte';
	import ClimbDetailMap from '$lib/contexts/analysis/ui/climbs/ClimbDetailMap.svelte';
	import ClimbAttemptsTable from '$lib/contexts/analysis/ui/climbs/ClimbAttemptsTable.svelte';
	import ClimbNameForm from '$lib/contexts/analysis/ui/climbs/ClimbNameForm.svelte';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	/**
	 * One climb detail page: a lazy map of the climb leads, exact stats follow, the climb's
	 * profile in fixed grade bands with a table of the same stretches answers where it rises,
	 * fixed steepest windows provide the exact adjacent table, and a table lists every attempt.
	 */
	const tiles = basemapTiles();
	const m = messages();
	/** The climb; null while it is read. */
	let detail = $state<Result<ClimbDetailDto | null> | null>(null);
	/** The times on this climb; null while they are read. */
	let attempts = $state<Result<readonly ClimbAttemptDto[]> | null>(null);
	/** The unique name of the climb, from the address. */
	let id = $derived(page.params.id ?? '');

	/**
	 * Reload both detail projections after a route change, or quietly (keeping the page and
	 * any form on screen) after background analysis completes. The climb shows at once; its
	 * attempts read whole rides, so they follow. An answer for a climb left behind is dropped.
	 */
	async function loadDetail(activeId: string, quiet = false) {
		if (!quiet) {
			detail = null;
			attempts = null;
		}
		try {
			const app = await application();
			const found = await app.getClimb(activeId);
			if (activeId !== id) return;
			detail = found;
			const history = await app.getClimbAttempts(activeId);
			if (activeId === id) attempts = history;
		} catch (cause) {
			if (activeId === id) detail = { ok: false, error: m.cannot_open_climb(String(cause)) };
		}
	}

	$effect(() => {
		void loadDetail(id);
	});

	/** Show the new name in place, keeping the form and its confirmation on screen. */
	async function refreshName() {
		const app = await application();
		const found = await app.getClimb(id);
		if (found.ok) detail = found;
	}

	/** Name or rename this climb's group, then show the new name; matching reruns in the background. */
	async function saveName(name: string) {
		const app = await application();
		const saved = await app.nameClimb(id, name);
		// Also after a failure: the name may be saved while the matching could not start.
		await refreshName();
		return saved;
	}

	/** Takes the athlete's own name away. */
	async function removeName() {
		const app = await application();
		const removed = await app.removeClimbName(id);
		await refreshName();
		return removed;
	}

	onMount(() =>
		bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void loadDetail(id, true);
		})
	);
</script>

<div class="climbs-detail-page">
	<BackButton href={resolve('/climbs')} />
	{#if detail === null}
		<p role="status">{m.opening_climb}</p>
	{:else if !detail.ok}
		<p role="alert">{phrase(m.couldnt_open_climb(detail.error))}</p>
	{:else if !detail.value}
		<p role="alert">{m.not_found}</p>
	{:else}
		<h1>{detail.value.name}</h1>
		{#if detail.value.namedVariant}<p>{detail.value.namedVariant}</p>{/if}
		{#if detail.value.profile}
			{const course = $derived({ kind: 'climb' as const, id: detail.value.climb.id })}
			<button class="go start" onclick={() => startRoad(course)}>{m.start}</button>
		{/if}
		<ClimbDetailMap detail={detail.value} {tiles} />
		<ClimbStatsStrip detail={detail.value} />

		<section aria-labelledby="climb-profile-heading">
			<h2 id="climb-profile-heading">{m.how_steep_each_stretch}</h2>
			{#if detail.value.profile}
				<ClimbBandProfile profile={detail.value.profile} label={detail.value.name} />
			{:else}
				<p role="note">{m.no_elevation_data}</p>
			{/if}
		</section>

		<ClimbSteepestWindows climb={detail.value.climb} />
		<section aria-labelledby="attempts-heading">
			<h2 id="attempts-heading">{m.attempts}</h2>
			{#if attempts === null}
				<p role="status">{m.loading_attempt_history}</p>
			{:else if !attempts.ok}
				<p role="alert">{phrase(m.couldnt_load_attempts(attempts.error))}</p>
			{:else if attempts.value.length === 0}
				<p role="status">{m.no_attempts}</p>
			{:else}
				<ClimbAttemptsTable attempts={attempts.value} />
			{/if}
		</section>
		<ClimbNameForm
			name={detail.value.name}
			nameSource={detail.value.nameSource}
			maxLength={ATHLETE_CLIMB_NAME_MAX}
			save={saveName}
			remove={removeName}
		/>
	{/if}
</div>

<style>
	h1 {
		margin: 1.25rem 0 0.75rem;
	}
	.start {
		margin-bottom: 1.25rem;
	}
	section {
		margin-top: 1.25rem;
	}
</style>
