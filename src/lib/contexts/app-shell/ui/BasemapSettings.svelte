<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { BasemapChoice, BasemapDto } from '../application/dto';

	/**
	 * Opt-in map tiles. The disclosure is visible before the switch so the athlete knows
	 * what leaves the device before any tile is requested. The setting is off by default.
	 */
	let {
		readBasemap,
		chooseBasemap
	}: {
		readBasemap: () => Result<BasemapDto>;
		chooseBasemap: (choice: BasemapChoice) => Result<BasemapDto>;
	} = $props();

	// localStorage is synchronous, so the stored choice is read once while mounting.
	// svelte-ignore state_referenced_locally
	const found = readBasemap();
	let on = $state(found.ok && found.value.tiles !== null);
	let error = $state(found.ok ? '' : found.error);

	function toggle(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const chosen = chooseBasemap(input.checked ? 'openstreetmap' : 'none');
		// On failure the switch shows the stored state again, never an unsaved setting.
		if (chosen.ok) on = input.checked;
		else input.checked = on;
		error = chosen.ok ? '' : chosen.error;
	}
</script>

<section aria-labelledby="basemap-heading">
	<h2 id="basemap-heading">Map background</h2>
	<p id="basemap-disclosure">
		By default, maps draw your routes on a plain grid and make no network requests. If you turn this
		on, your browser downloads map images from <strong>tile.openstreetmap.org</strong>, run by the
		OpenStreetMap Foundation. Those requests show them the map area you are viewing, your IP address
		and this app's address, and they use mobile data. Your tracks and recordings are never sent.
		Tiles are not stored for offline use: without a connection, maps show the grid.
	</p>
	<label>
		<input
			type="checkbox"
			checked={on}
			disabled={!found.ok}
			aria-describedby="basemap-disclosure"
			onchange={toggle}
		/>
		Show OpenStreetMap tiles under maps
	</label>
	<p role="status">{on ? 'OpenStreetMap tiles are on.' : 'Maps use the offline grid.'}</p>
	<p role="alert">{error}</p>
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	label {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
	}
	input {
		width: 1.25rem;
		height: 1.25rem;
	}
</style>
