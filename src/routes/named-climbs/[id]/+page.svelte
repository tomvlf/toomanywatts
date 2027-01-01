<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatNumber } from '$lib/shared-kernel/format';
	import BackButton from '$lib/ui/BackButton.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application, bus } from '$lib/composition';
	import type {
		ClimbAttemptDto,
		NamedClimbDetailDto
	} from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';
	import ClimbAttemptsTable from '$lib/contexts/analysis/ui/climbs/ClimbAttemptsTable.svelte';
	import { messages } from '$lib/contexts/analysis/ui/messages';

	/** The climb; null while it is read. */
	let detail = $state<Result<NamedClimbDetailDto | null> | null>(null);
	/** The unique name of the climb, from the address. */
	let id = $derived(page.params.id ?? '');
	const m = messages();

	/** Reads the climb. */
	async function load(activeId: string) {
		try {
			const app = await application();
			const found = await app.getNamedClimb(activeId);
			// The address may name another climb by now.
			if (activeId === id) detail = found;
		} catch (cause) {
			if (activeId !== id) return;
			detail = { ok: false, error: m.cannot_open_named_climb(String(cause)) };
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

	/** The times on this climb, ready for the table. */
	function attempts(value: NamedClimbDetailDto): readonly ClimbAttemptDto[] {
		return value.attempts.map((attempt) => ({
			id: attempt.id,
			activityId: attempt.activityId,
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
	<BackButton href={resolve('/climbs')} />
	{#if detail === null}
		<p role="status">{m.loading_named_climb}</p>
	{:else if !detail.ok}
		<p role="alert">{detail.error}</p>
	{:else if !detail.value}
		<p role="alert">{m.not_found}</p>
	{:else}
		<h1>{detail.value.catalog.name}</h1>
		{#if detail.value.catalog.own}
			<p>{m.named_by_you}</p>
		{:else if detail.value.catalog.variant}<p>{detail.value.catalog.variant}</p>{/if}
		<dl>
			{#if detail.value.catalog.own}
				<div>
					<dt>{m.stat_distance}</dt>
					<dd>{formatNumber(detail.value.catalog.lengthM / 1000, 1, true)} km</dd>
				</div>
			{:else}
				<div>
					<dt>{m.published_distance}</dt>
					<dd>{formatNumber(detail.value.catalog.lengthM / 1000, 1, true)} km</dd>
				</div>
				<div>
					<dt>{m.published_gain}</dt>
					<dd>
						{detail.value.catalog.published?.gainM != null
							? `${detail.value.catalog.published.gainM} m`
							: '--'}
					</dd>
				</div>
				<div>
					<dt>{m.published_average_grade}</dt>
					<dd>
						{detail.value.catalog.published?.avgGrade != null
							? `${detail.value.catalog.published.avgGrade}%`
							: '--'}
					</dd>
				</div>
			{/if}
			<div>
				<dt>{m.stat_times_ridden}</dt>
				<dd>{detail.value.catalog.timesRidden}</dd>
			</div>
		</dl>
		<section aria-labelledby="named-attempts-heading">
			<h2 id="named-attempts-heading">{m.attempts}</h2>
			{#if detail.value.attempts.length === 0}
				<p role="status">{m.not_ridden_yet}</p>
			{:else}
				<ClimbAttemptsTable attempts={attempts(detail.value)} />
				{const late = $derived(detail.value.attempts.filter((attempt) => attempt.joinedM > 0))}
				{#if late.length}
					<p role="note">
						{m.partial_ascents(late.length)}
						{m.not_ranked}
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
