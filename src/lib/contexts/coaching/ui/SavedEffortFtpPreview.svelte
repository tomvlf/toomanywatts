<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		PreviewSavedEffortFtp,
		type SteadyFtpMethod
	} from '../application/use-cases/PreviewSavedEffortFtp';

	/**
	 * Estimates the FTP from a test the athlete has ridden. It only shows the number and saves
	 * nothing.
	 */
	let { efforts }: { efforts: Parameters<typeof PreviewSavedEffortFtp>[0] } = $props();
	/** The chosen kind of test. */
	let method = $state<SteadyFtpMethod | ''>('');
	/** The estimate; empty before the button is pressed. */
	let estimate = $state.raw<ReturnType<typeof PreviewSavedEffortFtp>>();
</script>

<details>
	<summary>Estimate FTP</summary>
	<form
		class="training-fields"
		onsubmit={(event) => {
			event.preventDefault();
			if (method) estimate = PreviewSavedEffortFtp(efforts, method);
		}}
	>
		<label>
			Test
			<select required bind:value={method} onchange={() => (estimate = undefined)}>
				<option value="" disabled>Choose</option>
				<option value="eight-minute">8-minute test</option>
				<option value="twenty-minute">20-minute test</option>
			</select>
		</label>
		<button type="submit">Estimate</button>
	</form>
	{#if estimate?.ok && estimate.value}
		<p role="status">
			FTP <strong>{estimate.value.watts} W</strong> · {estimate.value.factor * 100}% of
			{Math.round(estimate.value.bestMeanWatts)} W
		</p>
	{:else if estimate?.ok}
		<p role="status">FTP --</p>
	{:else if estimate}
		<p role="alert">{estimate.error}</p>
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
