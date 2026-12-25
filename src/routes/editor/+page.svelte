<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import BackButton from '$lib/ui/BackButton.svelte';
	import { resolve } from '$app/paths';
	import WorkoutEditor from '$lib/contexts/workouts/ui/WorkoutEditor.svelte';
</script>

<BackButton href={resolve('/library')} />
<h1 class="visually-hidden">Workout editor</h1>
<WorkoutEditor />
