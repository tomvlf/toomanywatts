<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { SegmentSummary } from '../../application/dto';
	import { clock, km } from './palette';

	/**
	 * Recurring segments with their local history: times ridden, the fastest completions
	 * kept, and one detail list per segment on demand. Clicking a segment loads its rides.
	 */
	let {
		segments,
		history
	}: {
		segments: SegmentSummary[];
		/** Detail loader: the full ride ledger of one segment. */
		history: (
			id: string
		) => Promise<{ ok: true; rides: SegmentSummary['bestEfforts'] } | { ok: false; error: string }>;
	} = $props();

	let selected = $state('');
	let error = $state('');
	let rides = $state<SegmentSummary['bestEfforts']>([]);
	let loading = $state(false);

	/** Show one segment's rides; a second click on the same segment hides them. */
	async function toggle(id: string) {
		error = '';
		if (selected === id) {
			selected = '';
			return;
		}
		loading = true;
		const result = await history(id);
		loading = false;
		if (!result.ok) {
			error = result.error;
			return;
		}
		selected = id;
		rides = result.rides;
	}
</script>

<h2>Segments</h2>
{#if segments.length === 0}
	<p>No recurring segments yet. Ride the same road twice to see it recognized.</p>
{:else}
	<ul class="segments">
		{#each segments as segment (segment.id)}
			<li>
				<button
					class="segment"
					aria-expanded={selected === segment.id}
					onclick={() => toggle(segment.id)}
				>
					<span>
						{segment.lengthM >= 1000 ? km(segment.lengthM) : `${Math.round(segment.lengthM)} m`}
					</span>
					<span>
						Ridden {segment.timesRidden}
						{segment.timesRidden === 1 ? 'time' : 'times'}
					</span>
					{#if segment.bestEfforts[0]}
						<span>Best {clock(segment.bestEfforts[0].elapsedMs ?? 0)}</span>
					{/if}
				</button>
				{#if selected === segment.id}
					<dl class="rides">
						<dt>Best times</dt>
						{#each rides
							.filter((ride) => ride.elapsedMs != null)
							.slice(0, 3) as ride (ride.trackId)}
							<dd>
								{clock(ride.elapsedMs ?? 0)} on {new Date(ride.startedAt).toLocaleDateString()}
							</dd>
						{:else}
							<dd>No timed completions yet.</dd>
						{/each}
					</dl>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if loading}<p role="status">Loading segment history...</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
	.segments {
		list-style: none;
		padding: 0;
		display: grid;
		gap: 0.4rem;
	}
	.segment {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		font: inherit;
		text-align: left;
		min-height: 16px;
	}
	.rides {
		margin: 0.2rem 0 0.6rem 0;
	}
	.rides dd {
		margin: 0;
	}
</style>
