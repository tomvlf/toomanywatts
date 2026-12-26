<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import WorkoutDetailPage from '$lib/contexts/workouts/ui/WorkoutDetailPage.svelte';
	/** The unique name of the workout, from the address. */
	let id = $derived(page.params.id ?? '');

	onMount(() => {
		setBleed(true);
		return () => setBleed(false);
	});
</script>

<WorkoutDetailPage {id} />
