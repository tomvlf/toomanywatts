<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import {
		PreviewSavedEffortFtp,
		type SteadyFtpMethod
	} from '../application/use-cases/PreviewSavedEffortFtp';
	import { messages } from './messages';

	/**
	 * Estimates the FTP from a test the athlete has ridden. It only shows the number and saves
	 * nothing.
	 */
	let { efforts }: { efforts: Parameters<typeof PreviewSavedEffortFtp>[0] } = $props();
	/** The active locale's words; the layout re-mounts this on a language switch. */
	const m = messages();
	/** The chosen kind of test. */
	let method = $state<SteadyFtpMethod | ''>('');
	/** The estimate; empty before the button is pressed. */
	let estimate = $state.raw<ReturnType<typeof PreviewSavedEffortFtp>>();
</script>

<details>
	<summary>{m.estimate_ftp}</summary>
	<form
		class="training-fields"
		onsubmit={(event) => {
			event.preventDefault();
			if (method) estimate = PreviewSavedEffortFtp(efforts, method);
		}}
	>
		<label>
			{m.test}
			<select required bind:value={method} onchange={() => (estimate = undefined)}>
				<option value="" disabled>{m.choose}</option>
				<option value="eight-minute">{m.test_8min}</option>
				<option value="twenty-minute">{m.test_20min}</option>
			</select>
		</label>
		<button type="submit">{m.estimate}</button>
	</form>
	{#if estimate?.ok && estimate.value}
		<p role="status">
			{m.ftp_result(
				estimate.value.watts,
				estimate.value.factor * 100,
				Math.round(estimate.value.bestMeanWatts)
			)}
		</p>
	{:else if estimate?.ok}
		<p role="status">FTP --</p>
	{:else if estimate}
		<p role="alert">{phrase(estimate.error)}</p>
	{/if}
</details>

<style>
	details {
		margin-block: 1.5rem;
		max-width: 36rem;
	}
	summary {
		cursor: pointer;
		min-height: 2.75rem;
		font-weight: 650;
	}
</style>
