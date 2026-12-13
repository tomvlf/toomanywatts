<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import WorkoutDetailPage from '$lib/contexts/workouts/ui/WorkoutDetailPage.svelte';
	let id = $derived(page.params.id ?? '');
</script>

<WorkoutDetailPage {id} backHref="/library" backLabel="Workout library" />
