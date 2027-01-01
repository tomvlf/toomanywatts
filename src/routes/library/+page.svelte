<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import { selectedSport } from '$lib/composition';
	import { sliderMinutes, type LibraryPreset } from '$lib/contexts/workouts/application/dto';
	import LibraryPage from '$lib/contexts/workouts/ui/library/LibraryPage.svelte';
	import { sportId } from '$lib/shared-kernel/sports';

	/** What another page asked to open on, read once: later choices are the rider's own. */
	const preset = page.state.library;
	/** The question on the page: sport, feel and minutes. */
	let choice = $state({
		sport: preset?.sport ?? sportId(selectedSport.id),
		feel: preset?.feel ?? 'medium',
		minutes: preset ? sliderMinutes(preset.minutes) : 60
	});

	/** Back restores the last question; nothing about it is stored longer. */
	snapshot({
		id: 'library',
		capture: (): LibraryPreset => $state.snapshot(choice),
		restore: (before: LibraryPreset) => (choice = { ...before })
	});
</script>

<LibraryPage bind:choice />
