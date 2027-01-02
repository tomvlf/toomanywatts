<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDateTime } from '$lib/shared-kernel/format';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import { messages } from './messages';

	/**
	 * The one line about the Intervals.icu copy on this device: when it was fetched, and a
	 * round Refresh button that fetches it again only when the athlete asks. The calendar
	 * never contacts Intervals.icu on its own; offline the button is off, and a failure
	 * shows as an alert. The button is a ghost in the current color, so it reads on the
	 * page and on the dark day card alike.
	 */
	let {
		fetchedAt,
		online,
		refresh
	}: {
		/** When the copy was fetched; null when this device has no copy yet. */
		fetchedAt: number | null;
		/** Whether there is a connection to the internet. */
		online: boolean;
		/** Fetches the planned workouts again. */
		refresh: () => Promise<Result<unknown>>;
	} = $props();

	/** The active language's words; the layout re-mounts this bar on a switch. */
	const m = messages();

	/** True while fetching. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');

	/** The age of the copy, in words. */
	const when = $derived(fetchedAt == null ? '--' : formatDateTime(fetchedAt, 'day'));

	/** Fetch again and show what went wrong, if anything. */
	async function run() {
		busy = true;
		error = '';
		const result = await settled(() => refresh());
		busy = false;
		if (!result.ok) error = result.error;
	}
</script>

<div class="line">
	<p>Intervals.icu, {when}</p>
	<button
		type="button"
		class="round"
		aria-label={m.refresh}
		onclick={run}
		disabled={busy || !online}
	>
		<svg
			width="20"
			height="20"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
			<path d="M20.5 4.5V10H15" />
		</svg>
	</button>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
</div>

<style>
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
	}
	.line p {
		margin: 0;
		max-width: none;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid color-mix(in srgb, currentColor 35%, transparent);
		border-radius: 50%;
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.round:disabled {
		opacity: 0.45;
		cursor: default;
	}
</style>
