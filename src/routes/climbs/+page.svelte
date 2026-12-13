<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import ClimbsPage from '$lib/contexts/analysis/ui/ClimbsPage.svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';

	// The basemap is an app-shell setting; Analysis only receives the tiles to draw.
	const tiles = basemapTiles();
</script>

<ClimbsPage {tiles} />
