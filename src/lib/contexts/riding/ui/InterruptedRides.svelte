<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Offers rides that were cut off, to save or to throw away.
-->
<script lang="ts">
	import { formatDateTime } from '$lib/shared-kernel/format';
	import { elapsed } from './cockpit';
	import { messages } from './messages';

	/** A ride whose tab closed while recording, as `readInterruptedRides` offers it to save. */
	export type RecoverableRide = Readonly<{
		/** The unique name of the ride. */
		id: string;
		/** The sport's display label. */
		label: string;
		/** The start, in Unix milliseconds. */
		started: number;
		/** Recorded seconds kept in the recovery copy. */
		seconds: number;
		/** Whether it came from the simulator. */
		simulated: boolean;
	}>;

	let {
		rides,
		busy,
		onsave,
		ondiscard
	}: {
		/** The rides that were cut off. */
		rides: readonly RecoverableRide[];
		/** True while one is being saved; the buttons are then off. */
		busy: boolean;
		/** The athlete saves a ride. */
		onsave: (id: string) => void;
		/** The athlete throws a ride away. */
		ondiscard: (id: string) => void;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** Discarding drops a ride for good, so it takes a second, deliberate tap. */
	let confirming = $state<string | null>(null);
	/** The day and time in words. */
	const when = (at: number) => formatDateTime(at, 'weekdayDay');
</script>

{#if rides.length}
	<section class="recover" aria-labelledby="recover-title">
		<h2 id="recover-title">{m.unsaved_rides(rides.length)}</h2>
		<ul>
			{#each rides as ride (ride.id)}
				<li>
					<p>
						<strong>{ride.label}</strong>{m.ride_detail(when(ride.started), elapsed(ride.seconds), ride.simulated)}
					</p>
					{#if confirming === ride.id}
						<div class="actions" role="group" aria-label={m.confirm_discard}>
							<p>{m.discard_for_good}</p>
							<button
								class="danger"
								disabled={busy}
								onclick={() => {
									confirming = null;
									ondiscard(ride.id);
								}}
							>
								{m.yes_discard}
							</button>
							<button class="secondary" onclick={() => (confirming = null)}>{m.keep_it}</button>
						</div>
					{:else}
						<div class="actions">
							<button disabled={busy} onclick={() => onsave(ride.id)}>{m.save_this_ride}</button>
							<button class="secondary" disabled={busy} onclick={() => (confirming = ride.id)}>
								{m.discard}
							</button>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.recover {
		margin: 1rem 0;
		padding: 0.8rem 1rem;
		border: 1px solid var(--color-warn-border);
		border-radius: 0.5rem;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
	}
	h2 {
		margin: 0 0 0.5rem;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--color-warn-border);
		margin-top: 0.75rem;
		padding-top: 0.75rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
	}
	.actions p {
		flex-basis: 100%;
		margin: 0;
	}
	button {
		min-height: 3rem;
	}
	button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.secondary {
		background: var(--color-surface);
		color: var(--action);
		border-color: var(--action);
	}
	.danger {
		background: var(--color-surface);
		color: var(--color-danger);
		border: 2px solid var(--color-danger);
	}
</style>
