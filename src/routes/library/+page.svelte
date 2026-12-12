<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import WorkoutCatalog from '$lib/contexts/workouts/ui/WorkoutCatalog.svelte';
	import WorkoutList from '$lib/contexts/workouts/ui/WorkoutList.svelte';
</script>

<h1>Workout library</h1>
<a href={resolve('/editor')}>Create workout</a>
<h2>On this device</h2>
<WorkoutList />
<WorkoutCatalog />
