<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import WorkoutEditor from '$lib/contexts/workouts/ui/WorkoutEditor.svelte';

	onMount(() => {
		setBleed(true);
		return () => setBleed(false);
	});
</script>

<WorkoutEditor />
