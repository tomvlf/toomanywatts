<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { selectedSport } from '$lib/composition';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import HeatmapPage from '$lib/contexts/analysis/ui/HeatmapPage.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';

	// The sport hand-off comes from the cockpit; the picker stays with the route so the
	// Analysis context never reaches into the app shell.
	let sport = $state(selectedSport.id);
	// The basemap is an app-shell setting; Analysis only receives the tiles to draw.
	const tiles = basemapTiles();
</script>

<div class="training-fields"><SportPicker bind:value={sport} /></div>
<HeatmapPage {sport} {tiles} />
