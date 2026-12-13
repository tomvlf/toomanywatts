<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import MapPane from '$lib/contexts/app-shell/ui/MapPane.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { displayPath } from '$lib/contexts/outdoor/application/queries/display-path';
	import { outdoor } from '$lib/composition';
	import { getSport, sportId } from '$lib/shared-kernel/sports';
	import type { Route } from '$lib/contexts/outdoor/application/dto';

	/** Opt-in tiles from Settings, read once per visit; null keeps the offline grid. */
	const tiles = basemapTiles();

	let route = $state.raw<Route | null>(null);
	let missing = $state('');
	let disposed = false;

	function label(id: string) {
		const sport = getSport(sportId(id));
		return sport.ok ? sport.value.label : id;
	}

	onMount(() => {
		void (async () => {
			const result = await (await outdoor()).getRoute(page.params.id ?? '');
			if (disposed) return;
			if (result) route = result;
			else missing = 'This route is not on this device.';
		})();
		return () => {
			disposed = true;
		};
	});

	let path = $derived.by(() => {
		if (!route) return [];
		return displayPath(route.segments.flat());
	});
</script>

<h1>{route?.name ?? (route ? 'Unnamed route' : 'Route')}</h1>
{#if missing}
	<p role="alert">{missing}</p>
{:else if route}
	<p>
		{label(route.sport)} · {route.segments.reduce((count, segment) => count + segment.length, 0)}
		points
	</p>
	<MapPane {path} {tiles} label={'Map of ' + (route.name ?? 'the route')} />
{:else}
	<p role="status">Loading route...</p>
{/if}
