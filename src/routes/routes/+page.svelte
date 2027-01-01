<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Routes page: choose one of your own GPX routes, or a part of it, to ride indoors.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, snapshot } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import RoutesPage, { type Chosen } from '$lib/contexts/outdoor/ui/routes/RoutesPage.svelte';
	import { startRoad } from '../start-road';

	/** The chosen route and part; nothing is chosen on a first visit. */
	let chosen = $state.raw<Chosen>({ id: null, part: null });
	/** Back returns to the same route and part. Only its unique name is kept, never where it lies. */
	snapshot({
		id: 'routes',
		capture: (): Chosen => chosen,
		restore: (before: Chosen) => (chosen = before)
	});

	// The picture reaches every edge, as on the other pages with a picture.
	onMount(() => {
		setBleed(true);
		return () => setBleed(false);
	});
</script>

<RoutesPage
	bind:chosen
	onstart={startRoad}
	ongoal={(goalRoute) => goto(resolve('/coach'), { state: { goalRoute } })}
/>
