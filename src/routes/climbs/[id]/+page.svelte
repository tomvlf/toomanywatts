<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import type { ClimbDetailDto } from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import ClimbProfile from '$lib/contexts/analysis/ui/climbs/ClimbProfile.svelte';
	import ClimbStatsStrip from '$lib/contexts/analysis/ui/climbs/ClimbStatsStrip.svelte';
	import ClimbSteepestWindows from '$lib/contexts/analysis/ui/climbs/ClimbSteepestWindows.svelte';
	import ClimbDetailMap from '$lib/contexts/analysis/ui/climbs/ClimbDetailMap.svelte';

	/**
	 * One climb detail page: exact stats lead, the grade-coloured elevation profile with
	 * the selected span bracket answers where it rises, fixed steepest windows provide the
	 * exact adjacent table, and a lazy map places it in surrounding local tracks.
	 */
	const tiles = basemapTiles();
	let detail = $state<Result<ClimbDetailDto | null> | null>(null);
	let id = $derived(page.params.id ?? '');

	$effect(() => {
		void id;
		let active = true;
		detail = null;
		void (async () => {
			const app = await application();
			const found = await app.getClimb(id);
			if (active) detail = found;
		})();
		return () => {
			active = false;
		};
	});
</script>

<a href={resolve('/climbs')}>Climbs</a>
{#if detail === null}
	<p role="status">Opening climb...</p>
{:else if !detail.ok}
	<p role="alert">Couldn't open the climb. {detail.error}</p>
{:else if !detail.value}
	<p role="alert">This climb is not on this device.</p>
{:else}
	<h1>{detail.value.name}</h1>
	<ClimbStatsStrip detail={detail.value} />

	<section aria-labelledby="climb-profile-heading">
		<h2 id="climb-profile-heading">Elevation profile</h2>
		{#if detail.value.profile && detail.value.profile.runs.length}
			<ClimbProfile
				profile={detail.value.profile}
				selectedId={detail.value.climb.id}
				label="{detail.value.name} elevation profile"
			/>
		{:else}
			<p role="note">No measured altitude to draw a profile from. The climb has no elevation context.</p>
		{/if}
	</section>

	<ClimbSteepestWindows climb={detail.value.climb} />
	<ClimbDetailMap detail={detail.value} {tiles} />
{/if}
