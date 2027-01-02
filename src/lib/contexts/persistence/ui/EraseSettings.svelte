<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The panel of Settings that erases everything.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled } from '$lib/shared-kernel/types';
	import { eraseToken } from '../application/dto';
	import type { EraseAllData } from '../application/use-cases/EraseAllData';
	import { messages } from './messages';

	/** What the page gives this component. */
	let { eraseAllData }: { eraseAllData: ReturnType<typeof EraseAllData> } = $props();
	/** The active language's words; the layout re-mounts this panel on a switch. */
	const m = messages();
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
		status = m.erasing;
		error = '';
		const result = await settled(() => eraseAllData(confirmation));
		status = result.ok ? m.erased_status(result.value.records) : '';
		if (!result.ok) error = result.error;
		confirmation = '';
		busy = false;
	}
</script>

<section aria-labelledby="erase-heading">
	<h2 id="erase-heading">{m.erase_heading}</h2>
	<p id="erase-warning">{m.erase_warning}</p>
	<form onsubmit={erase}>
		<label>
			{m.type_to_confirm(eraseToken)}
			<input
				bind:value={confirmation}
				aria-describedby="erase-warning"
				autocomplete="off"
				spellcheck="false"
				disabled={busy}
			/>
		</label>
		<button type="submit" disabled={busy}>{m.erase}</button>
	</form>
	<p role="status">{status}</p>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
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
