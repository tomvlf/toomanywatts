<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import HeatmapPage from '$lib/contexts/analysis/ui/HeatmapPage.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { ALL_SPORTS } from '$lib/contexts/analysis/application/dto';

	// Every sport's routes by default: where you go does not depend on the sport. The picker
	// narrows to one, sits below the map, and stays with the route so the Analysis context never reaches into the
	// app shell.
	let sport = $state(ALL_SPORTS);
	// The basemap is an app-shell setting; Analysis only receives the tiles to draw.
	const tiles = basemapTiles();
</script>

<HeatmapPage {sport} {tiles} />
<div class="training-fields"><SportPicker bind:value={sport} all={ALL_SPORTS} /></div>
