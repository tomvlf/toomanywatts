<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import type { BasemapChoice, BasemapDto } from '../application/dto';
	import { messages } from './messages';

	/**
	 * Opt-in map tiles. The disclosure is visible before the switch so the athlete knows
	 * what leaves the device before any tile is requested. The setting is off by default.
	 */
	let {
		readBasemap,
		chooseBasemap
	}: {
		/** Reads the choice made earlier. */
		readBasemap: () => Result<BasemapDto>;
		/** Saves a new choice. */
		chooseBasemap: (choice: BasemapChoice) => Promise<Result<BasemapDto>>;
	} = $props();

	/** The active language's words; the layout re-mounts the panel on a switch. */
	const m = messages();

	// localStorage is synchronous, so the stored choice is read once while mounting.
	// svelte-ignore state_referenced_locally
	const found = readBasemap();
	/** Whether map pictures are on. */
	let on = $state(found.ok && found.value.tiles !== null);
	/** What went wrong, in words; empty when nothing did. */
	let error = $state(found.ok ? '' : found.error);
	/** True while the choice is being saved. */
	let saving = $state(false);

	/** Save the switch's new position, then show what was really saved. */
	async function toggle(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		saving = true;
		const chosen = await settled(() => chooseBasemap(input.checked ? 'openstreetmap' : 'none'));
		// Show what is actually stored: a failure may come after the choice was saved.
		const stored = readBasemap();
		on = stored.ok ? stored.value.tiles !== null : on;
		input.checked = on;
		error = chosen.ok ? '' : chosen.error;
		saving = false;
	}
</script>

<section aria-labelledby="basemap-heading">
	<h2 id="basemap-heading">{m.basemap_title}</h2>
	<p id="basemap-disclosure">
		{m.basemap_disclosure_a}<strong>tile.openstreetmap.org</strong>{m.basemap_disclosure_b}
	</p>
	<label>
		<input
			type="checkbox"
			checked={on}
			disabled={!found.ok || saving}
			aria-describedby="basemap-disclosure"
			onchange={toggle}
		/>
		{m.basemap_toggle}
	</label>
	<p role="status">{on ? m.basemap_on : m.basemap_off}</p>
	<p role="alert">{phrase(error)}</p>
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
		width: 1.5rem;
		height: 1.5rem;
	}
</style>
