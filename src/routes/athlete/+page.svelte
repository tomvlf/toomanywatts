<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import ThresholdHistory from '$lib/contexts/analysis/ui/ThresholdHistory.svelte';
	import TrainingZones from '$lib/contexts/analysis/ui/TrainingZones.svelte';
	import type {
		EstimatedPaceInput,
		ThresholdEntryInput
	} from '$lib/contexts/analysis/application/dto';
	import type { ID } from '$lib/shared-kernel/types';

	/** Thresholds are dated here only; the cockpit's per-session values never edit them. */
	const thresholds = {
		today: new Date().toISOString().slice(0, 10),
		history: async (sport: string) => (await application()).readThresholdHistory(sport),
		record: async (input: ThresholdEntryInput) => (await application()).recordThresholdEntry(input),
		remove: async (id: ID) => (await application()).removeThresholdEntry(id),
		estimatePace: async (sport: string) => (await application()).readPaceEstimates(sport),
		recordPace: async (input: EstimatedPaceInput) =>
			(await application()).recordEstimatedPace(input)
	};
</script>

<h1>Athlete</h1>
<p>
	Your dated FTP, threshold heart rate and threshold pace, and the training zones they give.
	Progress and the coach work from the load they produce.
</p>
<TrainingZones zones={async (sport) => (await application()).readCurrentZones(sport)} />
<ThresholdHistory {...thresholds} />
<p class="links">
	<a href={resolve('/progress')}>See your load on Progress</a>
	<a href={resolve('/coach')}>Open Coach</a>
</p>

<style>
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
	}
	.links a {
		min-height: 48px;
	}
</style>
