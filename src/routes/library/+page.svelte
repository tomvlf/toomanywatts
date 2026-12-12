<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import WorkoutList from '$lib/contexts/workouts/ui/WorkoutList.svelte';
</script>

<h1>Workout library</h1>
<a href={resolve('/editor')}>Create workout</a>
<WorkoutList />
