<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { application, bus, selectedSport, showUsedSports, shownSports } from '$lib/composition';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import type { TimeMachine } from '$lib/contexts/analysis/application/queries/time-machine';
	import TimeMachinePage from '$lib/contexts/analysis/ui/time-machine/TimeMachinePage.svelte';
	import { defaultSport, getSport, type SportId } from '$lib/shared-kernel/sports';
	import { err, type Result } from '$lib/shared-kernel/types';
	import { onNewDay } from '../new-day';

	/** It starts on the sport chosen last, if this app knows it. */
	let sport = $state<SportId>(getSport(selectedSport.id).ok ? selectedSport.id : defaultSport);
	/** The last year; null while it is read. */
	let result = $state.raw<Result<TimeMachine> | null>(null);
	/** Man or woman, as chosen on the Athlete page. */
	let who = $state<'man' | 'woman'>('man');
	/** The number of the newest reading; older answers are ignored. */
	let ticket = 0;
	/** Read a year of summaries; what shows now stays until the new year is in. */
	async function load() {
		const mine = ++ticket;
		let next: Result<TimeMachine>;
		try {
			const app = await application();
			const body = app.bodyChoice.read();
			if (body.ok && body.value) who = body.value;
			next = await app.timeMachine();
		} catch (error) {
			next = err(String(error));
		}
		if (mine === ticket) result = next;
	}

	onMount(() => {
		setBleed(true);
		void load();
		void showUsedSports();
		const stop = [
			onNewDay(() => void load()),
			bus.on('ThresholdsChanged', () => void load()),
			bus.on('WeightsChanged', () => void load()),
			// Imports and changed thresholds are scored in the background; follow the result.
			bus.on('AnalysisQueueDrained', ({ recordings }) => {
				if (recordings) void load();
			})
		];
		return () => {
			setBleed(false);
			for (const off of stop) off();
		};
	});
</script>

<TimeMachinePage
	{result}
	sports={shownSports.list}
	{sport}
	{who}
	onSport={(id) => (sport = selectedSport.id = id)}
/>
