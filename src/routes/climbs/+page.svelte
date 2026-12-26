<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import ClimbsMapPage from '$lib/contexts/analysis/ui/climbs/map/ClimbsMapPage.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { startRoad } from '../start-road';

	// The basemap is an app-shell setting; Analysis only receives the tiles to draw.
	const tiles = basemapTiles();
</script>

<!-- Riding owns the start, so the page passes it in instead of Analysis reaching for it. -->
<ClimbsMapPage {tiles} onstart={startRoad} />
