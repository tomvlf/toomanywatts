<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import HeatmapPage from '$lib/contexts/analysis/ui/HeatmapPage.svelte';

	onMount(() => {
		setBleed(true);
		return () => setBleed(false);
	});
</script>

<HeatmapPage />
