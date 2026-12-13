<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
	import { readTrackTotals } from '$lib/contexts/outdoor/application/queries/track-totals';
	import { outdoor } from '$lib/composition';
	import { reading } from '$lib/shared-kernel/units';
	import type { Track } from '$lib/contexts/outdoor/application/dto';

	/** Opt-in tiles from Settings, read once per visit; null keeps the offline grid. */
	const tiles = basemapTiles();

	let track = $state.raw<Track | null>(null);
	let missing = $state('');
	let error = $state('');
	let planning = $state(false);
	let disposed = false;

	onMount(() => {
		void (async () => {
			const result = await (await outdoor()).getTrack(page.params.id ?? '');
			if (disposed) return;
			if (result) track = result;
			else missing = 'This track is not on this device.';
		})();
		return () => {
			disposed = true;
		};
	});

	let path = $derived.by(() => {
		if (!track) return [];
		return displayPath(track.segments.flatMap((segment) => segment.points));
	});
	let totals = $derived(track ? readTrackTotals(track) : null);

	/** Turn the measured path into a reusable route and open it. */
	async function plan() {
		if (!track || planning) return;
		planning = true;
		error = '';
		try {
			const result = await (
				await outdoor()
			).planRoute({
				id: crypto.randomUUID(),
				trackId: track.id
			});
			if (!result.ok) error = result.error;
			else await goto(resolve('/routes/[id]', { id: result.value.id }));
		} catch (cause) {
			error = `Cannot plan this route: ${String(cause)}`;
		} finally {
			if (!disposed) planning = false;
		}
	}
</script>

<h1>Track</h1>
{#if missing}
	<p role="alert">{missing}</p>
{:else if track}
	<p>
		Recorded on this device{track.startedAt
			? `, ${new Date(track.startedAt).toLocaleString()}`
			: ''}.
	</p>
	{#if totals}
		<dl class="training-stats">
			<div>
				<dt>Distance</dt>
				<dd>{reading(totals.distance / 1000, 'km')}</dd>
			</div>
			<div>
				<dt>Elevation gain</dt>
				<dd>{reading(totals.elevationGain, 'm')}</dd>
			</div>
			<div>
				<dt>Moving time</dt>
				<dd>{reading(totals.movingTime / 60, 'min')}</dd>
			</div>
		</dl>
	{/if}
	<MapPane {path} {tiles} label="Map of the track" />
	<div class="training-fields">
		<button onclick={plan} disabled={planning}>Save as route</button>
	</div>
	<p>Save as route plans a reusable route from this recorded path.</p>
{:else}
	<p role="status">Loading track...</p>
{/if}
{#if error}<p role="alert">{error}</p>{/if}
