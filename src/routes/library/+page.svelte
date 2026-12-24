<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import LibraryPage, {
		type LibraryChoice
	} from '$lib/contexts/workouts/ui/library/LibraryPage.svelte';

	let choice = $state<LibraryChoice>({ sport: 'ride', feel: 'medium', minutes: 60 });

	/** Back restores the last question; nothing about it is stored longer. */
	export const snapshot = {
		capture: (): LibraryChoice => $state.snapshot(choice),
		restore: (before: LibraryChoice) => (choice = before)
	};
</script>

<LibraryPage bind:choice />
