<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import WorkoutEditor from '$lib/contexts/workouts/ui/WorkoutEditor.svelte';
</script>

<a href={resolve('/library')}>Workout library</a>
<h1>Workout editor</h1>
<WorkoutEditor />
