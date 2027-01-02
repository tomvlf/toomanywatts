<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The field for the weight of the bike in Settings.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { untrack } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import { messages } from './messages';

	/**
	 * The bike weight for virtual shifting and the simulator. It stays on this device, outside
	 * backups. The domain checks the range; this form only parses the number and shows the answer.
	 */
	let {
		read,
		choose
	}: {
		/** Reads the saved weight. */
		read: () => Result<number>;
		/** Saves a new weight. */
		choose: (kg: number) => Result<number>;
	} = $props();

	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();
	// Read once on mount; the field then belongs to the rider until they save.
	const initial = untrack(() => read());
	/** The typed weight. */
	let kg = $state(initial.ok ? String(initial.value) : '');
	/** What happened, in words. */
	let status = $state('');
	/** What went wrong, in words. */
	let error = $state(initial.ok ? '' : m.cannot_read_bike_weight(initial.error));

	/** Save the typed weight. */
	function save(event: SubmitEvent) {
		event.preventDefault();
		status = error = '';
		const text = kg.trim().replace(',', '.');
		const saved = choose(text === '' ? Number.NaN : Number(text));
		if (!saved.ok) {
			error = saved.error;
			return;
		}
		kg = String(saved.value);
		status = m.bike_weight_saved(saved.value);
	}
</script>

<form class="bike" onsubmit={save} novalidate>
	<label for="bike-weight">{m.bike_weight}</label>
	<input
		id="bike-weight"
		name="bike-weight"
		inputmode="decimal"
		autocomplete="off"
		bind:value={kg}
		aria-describedby="bike-weight-help"
		aria-invalid={error ? 'true' : undefined}
	/>
	<p id="bike-weight-help" class="help">3–30 kg</p>
	<button type="submit">{m.save}</button>
	<p role="status">{status}</p>
	<p role="alert">{phrase(error)}</p>
</form>

<style>
	.bike {
		display: grid;
		gap: 0.5rem;
		max-width: 28rem;
	}
	input {
		min-height: 44px;
		max-width: 10rem;
		font: inherit;
	}
	button {
		min-height: 44px;
		justify-self: start;
	}
	.help {
		margin: 0;
		color: var(--color-muted);
	}
</style>
