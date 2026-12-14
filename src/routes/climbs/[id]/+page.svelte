<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { application, bus } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import type { ClimbAttemptDto, ClimbDetailDto } from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import ClimbProfile from '$lib/contexts/analysis/ui/climbs/ClimbProfile.svelte';
	import ClimbStatsStrip from '$lib/contexts/analysis/ui/climbs/ClimbStatsStrip.svelte';
	import ClimbSteepestWindows from '$lib/contexts/analysis/ui/climbs/ClimbSteepestWindows.svelte';
	import ClimbDetailMap from '$lib/contexts/analysis/ui/climbs/ClimbDetailMap.svelte';
	import ClimbAttemptsTable from '$lib/contexts/analysis/ui/climbs/ClimbAttemptsTable.svelte';
	import ClimbAttemptChart from '$lib/contexts/analysis/ui/climbs/ClimbAttemptChart.svelte';

	/**
	 * One climb detail page: exact stats lead, the grade-coloured elevation profile with
	 * the selected span bracket answers where it rises, fixed steepest windows provide the
	 * exact adjacent table, and a lazy map places it in surrounding local tracks.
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
	<div class="detail-hero">
	<h1>{detail.value.name}</h1>
	<ClimbStatsStrip detail={detail.value} />

	<section aria-labelledby="climb-profile-heading">
		<h2 id="climb-profile-heading">Elevation profile</h2>
		{#if detail.value.profile && detail.value.profile.runs.length}
			<ClimbProfile
				profile={detail.value.profile}
				selectedId={detail.value.climb.id}
				label="{detail.value.name} elevation profile"
				theme="dark"
			/>
		{:else}
			<p role="note">No measured altitude to draw a profile from. The climb has no elevation context.</p>
		{/if}
	</section>
	</div>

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
			<ClimbAttemptChart attempts={attempts.value} />
			<ClimbAttemptsTable attempts={attempts.value} />
		{/if}
	</section>
{/if}
</div>

<style>
	.detail-hero {
		margin: 1.25rem 0 1.5rem;
		padding: clamp(1rem, 3vw, 2rem);
		border-radius: 1rem;
		background: var(--color-hero-bg);
		color: var(--color-hero-text);
	}
	.detail-hero h1 {
		margin-bottom: 0.75rem;
		color: var(--color-hero-strong);
	}
	.detail-hero :global(.training-stats) {
		border-block-color: var(--color-hero-border);
		color: var(--color-hero-text);
	}
	.detail-hero :global(.training-stats dt) {
		color: var(--color-hero-muted);
	}
	.detail-hero :global(.training-stats dd) {
		color: var(--color-hero-strong);
	}
	.detail-hero section {
		margin-top: 1.25rem;
	}
	.detail-hero :global(.profile) {
		min-height: 300px;
	}
	.detail-hero :global(.canvas) {
		min-height: 300px;
	}
	.detail-hero :global(.hover),
	.detail-hero :global(.legend) {
		color: var(--color-hero-ink);
	}
	@media (max-width: 699px) {
		.detail-hero {
			border-radius: 0.75rem;
		}
		.detail-hero :global(.profile),
		.detail-hero :global(.canvas) {
			min-height: 220px;
		}
	}
</style>
