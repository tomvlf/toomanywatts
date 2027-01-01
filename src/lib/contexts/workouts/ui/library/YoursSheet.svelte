<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The panel with the athlete's own workouts: recent, saved and made by themselves.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { LibraryWorkoutDto } from '../../application/dto';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { messages } from '../messages';
	import LibraryIcon from './LibraryIcon.svelte';
	import { uniqueBy } from '$lib/shared-kernel/arrays';
	import { readRecent, type RecentWorkout } from './recent';
	import WorkoutRow from './WorkoutRow.svelte';

	/** What the page gives this component. */
	let {
		local,
		allWorkouts,
		savedIds,
		copies,
		sport
	}: {
		/** The workouts on this device. */
		local: readonly LibraryWorkoutDto[];
		/** The workouts of the library. */
		allWorkouts: readonly LibraryWorkoutDto[];
		/** The workouts that were saved for later. */
		savedIds: readonly string[];
		/** For each copy, the workout it was copied from. */
		copies: ReadonlyMap<string, string>;
		/** The chosen sport. */
		sport: SportId;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** Whether the panel is open. */
	let shown = $state(false);
	/** The workouts ridden lately. */
	let recent = $state.raw<readonly RecentWorkout[]>([]);

	/** All workouts together. */
	const all = $derived([...allWorkouts, ...local]);
	/** The workouts on this device for the chosen sport. */
	const here = $derived(local.filter((item) => item.sport === sport));
	/** The groups in the panel, in order. */
	const groups = $derived([
		{ title: m.recent, rows: recent.map(({ item, when }) => ({ item, note: when })) },
		{
			title: m.saved,
			rows: rows(uniqueBy(savedIds.flatMap(stored), (item) => item.id))
		},
		{ title: m.made_by_you, rows: rows(here.filter((item) => item.source === 'own')) },
		{ title: m.basics, rows: rows(here.filter((item) => item.source === 'basic')) }
	]);
	/** The workout of a saved name; a calendar copy is the workout it came from. */
	function stored(id: string) {
		const names = [id, `library:${id}`].flatMap((name) => [name, copies.get(name)]);
		const item = all.find((candidate) => names.includes(candidate.id));
		return item?.sport === sport ? [item] : [];
	}
	/** The rows of one group, without a remark. */
	function rows(items: readonly LibraryWorkoutDto[]) {
		return items.map((item) => ({ item, note: undefined }));
	}

	/** Open the panel. */
	export function open() {
		recent = [];
		shown = true;
		// Read when the sheet opens, not with the page.
		void readRecent(all, copies, sport).then((found) => (recent = found));
	}
</script>

<Sheet title={m.yours} bind:open={shown}>
	{#each groups as { title, rows } (title)}
		{#if rows.length}
			<h3>{title}</h3>
			<ul class="rows">
				{#each rows as { item, note } (item.id)}<WorkoutRow {item} {note} />{/each}
			</ul>
		{/if}
	{/each}
	<a class="go quiet" href={resolve('/editor')}><LibraryIcon name="plus" />{m.create_workout}</a>
</Sheet>
