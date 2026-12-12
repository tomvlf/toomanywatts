<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { eraseToken } from '../application/dto';
	import type { EraseAllData } from '../application/use-cases/EraseAllData';

	let { eraseAllData }: { eraseAllData: ReturnType<typeof EraseAllData> } = $props();
	let confirmation = $state('');
	let busy = $state(false);
	let status = $state('');
	let error = $state('');

	/**
	 * Submit the exact typed value and clear it after every attempt. Keep partial
	 * cleanup failures visible; the browser adapter handles reloading on success.
	 */
	async function erase(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		status = 'Erasing local data...';
		error = '';
		const result = await eraseAllData(confirmation);
		status = result.ok ? `Erased ${result.value.records} local records. Reloading Settings...` : '';
		if (!result.ok) error = result.error;
		confirmation = '';
		busy = false;
	}
</script>

<section aria-labelledby="erase-heading">
	<h2 id="erase-heading">Erase local data</h2>
	<p id="erase-warning">
		Permanently remove local training data, settings, API keys, and recovery snapshots. Save a
		backup first if you want to keep a copy.
	</p>
	<form onsubmit={erase}>
		<label>
			Type {eraseToken} to erase all local data
			<input
				bind:value={confirmation}
				aria-describedby="erase-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>Erase all local data</button>
	</form>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
	section {
		margin-block-end: 1rem;
	}
	form {
		display: grid;
		gap: 0.5rem;
		justify-items: start;
	}
	input {
		display: block;
	}
	button,
	input {
		min-height: 44px;
	}
	button:disabled {
		opacity: 0.75;
		cursor: wait;
	}
</style>
