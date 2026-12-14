<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { application, selectedSport } from '$lib/composition';
	import { sportId } from '$lib/shared-kernel/sports';
	import ActivityMetrics from '$lib/contexts/app-shell/ui/ActivityMetrics.svelte';
	import { readSavedPowerEfforts } from '$lib/contexts/analysis/application/queries/saved-power-efforts';
	import SavedEffortFtpPreview from '$lib/contexts/coaching/ui/SavedEffortFtpPreview.svelte';
	import SessionEffortRating from '$lib/contexts/analysis/ui/SessionEffortRating.svelte';
	// The route carries the recording key only. Retrieve metrics locally, including on a direct visit.
	let id = $derived(page.params.id ?? '');
</script>

<h1>Activity</h1>
{#await application().then((app) => app.activity(id))}
	<p>Opening activity...</p>
{:then result}
	{#if result.ok}
		{@const efforts = readSavedPowerEfforts(result.value)}
		<!-- DESIGN.md rule 7: say where the activity lives, plainly, where it is shown. -->
		<p class="local">Saved on this device only. Nothing leaves it unless you choose an upload.</p>
		{#if !result.value.analysis}
			{#await application().then((app) => app.analysisJob('performance', id)) then job}
				{#if job.ok && job.value?.state === 'failed'}
					<p role="alert">
						Couldn’t analyze this activity: {job.value.lastError ?? 'no reason recorded'}. Retry it
						in <a href={resolve('/settings')}>Settings</a>.
					</p>
				{:else if job.ok && job.value?.state !== 'done'}
					<p role="status">
						Analysis pending. Metrics without a value show -- until the background analysis reaches
						this activity.
					</p>
				{/if}
			{/await}
		{/if}
		<ActivityMetrics record={result.value} />
		{#if !result.value.simulated}
			{#key result.value.id}
				<SessionEffortRating
					current={result.value.sessionRpe}
					save={(rpe) => application().then((app) => app.rateSessionEffort(result.value.id, rpe))}
				/>
			{/key}
		{/if}
		{#if efforts}
			{#key result.value.id}
				<SavedEffortFtpPreview {efforts} />
			{/key}
		{/if}
		{#if result.value.trackId}
			<a href={resolve('/tracks/[id]', { id: result.value.trackId })}>View GPS track</a>
		{/if}
		<a href={resolve('/progress')} onclick={() => (selectedSport.id = sportId(result.value.sport))}>
			View progress
		</a>
	{:else}<p role="alert">{result.error}</p>{/if}
{:catch error}<p role="alert">{String(error)}</p>{/await}

<style>
	.local {
		color: var(--color-muted);
		margin-top: 0;
	}
</style>
