<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { application, bus, selectedSport } from '$lib/composition';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import type { TimeMachine } from '$lib/contexts/analysis/application/queries/time-machine';
	import TimeMachinePage from '$lib/contexts/analysis/ui/time-machine/TimeMachinePage.svelte';
	import { defaultSport, getSport, SPORTS, type SportId } from '$lib/shared-kernel/sports';
	import { err, type Result } from '$lib/shared-kernel/types';

	/** It starts on the sport chosen last, if this app knows it. */
	let sport = $state<SportId>(getSport(selectedSport.id).ok ? selectedSport.id : defaultSport);
	let result = $state.raw<Result<TimeMachine> | null>(null);
	let ticket = 0;
	/** Read a year of summaries; what shows now stays until the new year is in. */
	async function load() {
		const mine = ++ticket;
		let next: Result<TimeMachine>;
		try {
			next = await (await application()).timeMachine();
		} catch (error) {
			next = err(String(error));
		}
		if (mine === ticket) result = next;
	}

	onMount(() => {
		setBleed(true);
		void load();
		const utcDay = () => Math.floor(Date.now() / 86_400_000);
		let today = utcDay();
		/** An installed app stays open overnight: "Today" follows the date when it returns. */
		const onVisible = () => {
			if (document.hidden || utcDay() === today) return;
			today = utcDay();
			void load();
		};
		document.addEventListener('visibilitychange', onVisible);
		const stop = [
			bus.on('ThresholdsChanged', () => void load()),
			bus.on('PastWeightsRecorded', () => void load()),
			// Imports and changed thresholds are scored in the background; follow the result.
			bus.on('AnalysisQueueDrained', ({ recordings }) => {
				if (recordings) void load();
			})
		];
		return () => {
			setBleed(false);
			document.removeEventListener('visibilitychange', onVisible);
			for (const off of stop) off();
		};
	});
</script>

<TimeMachinePage
	{result}
	sports={Object.values(SPORTS)}
	{sport}
	onSport={(id) => (sport = selectedSport.id = id)}
/>
