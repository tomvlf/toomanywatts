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
		chooseBasemap: (choice: BasemapChoice) => Promise<Result<BasemapDto>>;
	} = $props();

	// localStorage is synchronous, so the stored choice is read once while mounting.
	// svelte-ignore state_referenced_locally
	const found = readBasemap();
	let on = $state(found.ok && found.value.tiles !== null);
	let error = $state(found.ok ? '' : found.error);
	let saving = $state(false);

	async function toggle(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		saving = true;
		const chosen = await chooseBasemap(input.checked ? 'openstreetmap' : 'none');
		// Show what is actually stored: a failure may come after the choice was saved.
		const stored = readBasemap();
		on = stored.ok ? stored.value.tiles !== null : on;
		input.checked = on;
		error = chosen.ok ? '' : chosen.error;
		saving = false;
	}
</script>

<section aria-labelledby="basemap-heading">
	<h2 id="basemap-heading">Map background</h2>
	<p id="basemap-disclosure">
		By default, maps draw your routes on a plain grid and make no network requests. If you turn this
		on, your browser downloads map images from <strong>tile.openstreetmap.org</strong>, run by the
		OpenStreetMap Foundation. Those requests show them the map area you are viewing, your IP address
		and this app's address, and they use mobile data. Your tracks and recordings are never sent.
		Tiles you view are kept on this device (up to 1,000) so maps also work offline; areas you have
		not viewed show the grid. Turning this off or erasing local data deletes them.
	</p>
	<label>
		<input
			type="checkbox"
			checked={on}
			disabled={!found.ok || saving}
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
