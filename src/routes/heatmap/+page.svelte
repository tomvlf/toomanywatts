<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { basemapTiles } from '$lib/contexts/app-shell/module';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import HeatmapPage from '$lib/contexts/analysis/ui/HeatmapPage.svelte';

	/** The map pictures the athlete allowed in Settings; null when they are off. */
	const tiles = basemapTiles();

	onMount(() => {
		setBleed(true);
		return () => setBleed(false);
	});
</script>

<HeatmapPage {tiles} />
