<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application, bus } from '$lib/composition';
	import type { NamedClimbSummaryDto } from '$lib/contexts/analysis/application/dto';
	import type { Result } from '$lib/shared-kernel/types';

	let result = $state<Result<readonly NamedClimbSummaryDto[]> | null>(null);

	async function load() {
		try {
			const app = await application();
			result = await app.getNamedClimbs();
		} catch (cause) {
			result = { ok: false, error: `Cannot open the named-climb catalog: ${String(cause)}` };
		}
	}

	$effect(() => {
		void load();
	});

	$effect(() =>
		bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		})
	);

	function clock(ms: number | null) {
		if (ms == null) return '--';
		const seconds = Math.round(ms / 1000);
		return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
	}
</script>

<div class="named-climbs-page">
	<a href={resolve('/climbs')}>All climbs</a>
	<h1>Named climbs</h1>
	<p>Catalog climbs matched locally from saved rides. No ride data is uploaded.</p>
	{#if result === null}
		<p role="status">Loading named climbs...</p>
	{:else if !result.ok}
		<p role="alert">{result.error}</p>
		{#if result.error.toLowerCase().includes('offline') || result.error.toLowerCase().includes('unavailable')}
			<p role="status">Catalog unavailable offline. Connect once, then load this page again.</p>
		{/if}
	{:else}
		<ul>
			{#each result.value as climb (climb.id)}
				<li>
					<a href={resolve('/named-climbs/[id]', { id: climb.id })}>
						<strong>{climb.name}</strong>
						{#if climb.own}<span>Named by you</span>{:else if climb.variant}<span
								>{climb.variant}</span
							>{/if}
					</a>
					<dl>
						<div><dt>Ridden</dt><dd>{climb.timesRidden}</dd></div>
						<div><dt>Best</dt><dd>{clock(climb.bestTimeMs)}</dd></div>
						<div>
							<dt>{climb.own ? 'Distance' : 'Published distance'}</dt>
							<dd>{(climb.lengthM / 1000).toFixed(1)} km</dd>
						</div>
					</dl>
					{#if climb.timesRidden === 0}<p role="status">Not ridden yet</p>{/if}
				</li>
			{/each}
		</ul>
		<p class="attribution">Climb data © OpenStreetMap contributors (ODbL); CycleTrip, CC BY 4.0.</p>
	{/if}
</div>
