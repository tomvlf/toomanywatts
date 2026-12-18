<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { Result } from '$lib/shared-kernel/types';

	/**
	 * The bike weight for virtual shifting and the simulator. It stays on this device, outside
	 * backups. The domain checks the range; this form only parses the number and shows the answer.
	 */
	let {
		read,
		choose
	}: {
		read: () => Result<number>;
		choose: (kg: number) => Result<number>;
	} = $props();

	// Read once on mount; the field then belongs to the rider until they save.
	const initial = untrack(() => read());
	let kg = $state(initial.ok ? String(initial.value) : '');
	let status = $state('');
	let error = $state(initial.ok ? '' : `Cannot read the bike weight: ${initial.error}`);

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
		status = `Bike weight ${saved.value} kg saved on this device.`;
	}
</script>

<form class="bike" onsubmit={save} novalidate>
	<label for="bike-weight">Bike weight (kg)</label>
	<input
		id="bike-weight"
		name="bike-weight"
		inputmode="decimal"
		autocomplete="off"
		bind:value={kg}
		aria-describedby="bike-weight-help"
		aria-invalid={error ? 'true' : undefined}
	/>
	<p id="bike-weight-help" class="help">
		From 3 to 30 kg; 9 kg until you set it. Virtual shifting adds it to your body weight from
		Athlete.
	</p>
	<button type="submit">Save bike weight</button>
	<p role="status">{status}</p>
	<p role="alert">{error}</p>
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
