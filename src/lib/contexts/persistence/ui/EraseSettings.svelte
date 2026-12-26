<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The panel of Settings that erases everything.
-->
<script lang="ts">
	import { eraseToken } from '../application/dto';
	import type { EraseAllData } from '../application/use-cases/EraseAllData';

	/** What the page gives this component. */
	let { eraseAllData }: { eraseAllData: ReturnType<typeof EraseAllData> } = $props();
	/** The word the athlete typed. */
	let confirmation = $state('');
	/** True while it is erasing. */
	let busy = $state(false);
	/** What happened, in words. */
	let status = $state('');
	/** What went wrong, in words. */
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
	<p id="erase-warning">Deletes everything on this device.</p>
	<form onsubmit={erase}>
		<label>
			Type {eraseToken} to confirm
			<input
				bind:value={confirmation}
				aria-describedby="erase-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>Erase</button>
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
