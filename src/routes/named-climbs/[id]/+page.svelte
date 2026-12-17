<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application, bus } from '$lib/composition';
	import type {
		ClimbAttemptDto,
		NamedClimbDetailDto
	} from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import ClimbAttemptsTable from '$lib/contexts/analysis/ui/climbs/ClimbAttemptsTable.svelte';

	let detail = $state<Result<NamedClimbDetailDto | null> | null>(null);
	let id = $derived(page.params.id ?? '');

	async function load(activeId: string) {
		try {
			const app = await application();
			detail = await app.getNamedClimb(activeId);
		} catch (cause) {
			detail = { ok: false, error: `Cannot open the named climb: ${String(cause)}` };
		}
	}

	$effect(() => {
		void id;
		void load(id);
	});

	$effect(() =>
		bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load(id);
		})
	);

	function attempts(value: NamedClimbDetailDto): readonly ClimbAttemptDto[] {
		return value.attempts.map((attempt) => ({
			id: attempt.id,
			dateMs: attempt.dateMs,
			durationMs: attempt.elapsedMs,
			avgPowerW: null,
			maxPowerW: null,
			avgSpeedMps: null,
			avgHrBpm: null,
			vamMPerHour:
				attempt.elapsedMs != null && attempt.elapsedMs > 0 && attempt.riseM != null
					? attempt.riseM / (attempt.elapsedMs / 3_600_000)
					: null
		}));
	}
</script>

<div class="named-climb-detail">
	<a href={resolve('/named-climbs')}>Named climbs</a>
	{#if detail === null}
		<p role="status">Loading named climb...</p>
	{:else if !detail.ok}
		<p role="alert">{detail.error}</p>
	{:else if !detail.value}
		<p role="alert">This named climb is not in the local catalog.</p>
	{:else}
		<h1>{detail.value.catalog.name}</h1>
		{#if detail.value.catalog.own}
			<p>Named by you. Its path is the ascent you named it from.</p>
		{:else if detail.value.catalog.variant}<p>{detail.value.catalog.variant}</p>{/if}
		<dl>
			{#if detail.value.catalog.own}
				<div>
					<dt>Distance</dt>
					<dd>{(detail.value.catalog.lengthM / 1000).toFixed(1)} km</dd>
				</div>
			{:else}
				<div>
					<dt>Published distance</dt>
					<dd>{(detail.value.catalog.lengthM / 1000).toFixed(1)} km</dd>
				</div>
				<div>
					<dt>Published gain</dt>
					<dd>
						{detail.value.catalog.published?.gainM != null
							? `${detail.value.catalog.published.gainM} m`
							: '--'}
					</dd>
				</div>
				<div>
					<dt>Published average grade</dt>
					<dd>
						{detail.value.catalog.published?.avgGrade != null
							? `${detail.value.catalog.published.avgGrade}%`
							: '--'}
					</dd>
				</div>
			{/if}
			<div>
				<dt>Times ridden</dt>
				<dd>{detail.value.catalog.timesRidden}</dd>
			</div>
		</dl>
		<section aria-labelledby="named-attempts-heading">
			<h2 id="named-attempts-heading">Attempts</h2>
			{#if detail.value.attempts.length === 0}
				<p role="status">Not ridden yet</p>
			{:else}
				<ClimbAttemptsTable attempts={attempts(detail.value)} />
				{@const late = detail.value.attempts.filter((attempt) => attempt.joinedM > 0)}
				{#if late.length}
					<p role="note">
						{late.length === 1 ? '1 ascent' : `${late.length} ascents`} joined the climb above the foot
						({late.map((attempt) => `${Math.round(attempt.joinedM)} m`).join(', ')}). Their times
						cover only the part ridden and never count as the best time.
					</p>
				{/if}
			{/if}
		</section>
		{#if !detail.value.catalog.own}
			<p class="attribution">
				Climb data © OpenStreetMap contributors (ODbL); CycleTrip, CC BY 4.0.
			</p>
		{/if}
	{/if}
</div>
