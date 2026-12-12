<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import {
		PreviewSavedEffortFtp,
		type SteadyFtpMethod
	} from '../application/use-cases/PreviewSavedEffortFtp';

	let { efforts }: { efforts: Parameters<typeof PreviewSavedEffortFtp>[0] } = $props();
	let method = $state<SteadyFtpMethod | ''>('');
	let estimate = $state.raw<ReturnType<typeof PreviewSavedEffortFtp>>();
</script>

<details>
	<summary>Estimate FTP from this ride</summary>
	<p>
		Choose a test only if this ride included that all-out effort. The preview does not change your
		FTP or plan.
	</p>
	<form
		class="training-fields"
		onsubmit={(event) => {
			event.preventDefault();
			if (method) estimate = PreviewSavedEffortFtp(efforts, method);
		}}
	>
		<label>
			Test effort
			<select required bind:value={method} onchange={() => (estimate = undefined)}>
				<option value="" disabled>Choose the test you rode</option>
				<option value="eight-minute">8-minute test</option>
				<option value="twenty-minute">20-minute test</option>
			</select>
		</label>
		<button type="submit">Preview FTP estimate</button>
	</form>
	{#if estimate?.ok && estimate.value}
		<p role="status">
			Estimated FTP: <strong>{estimate.value.watts} W</strong>. Uses {estimate.value.factor * 100}%
			of the best continuous
			{estimate.value.seconds / 60}-minute average ({Math.round(estimate.value.bestMeanWatts)} W). This
			is an estimate, not a measured threshold.
		</p>
	{:else if estimate?.ok}
		<p role="status">
			FTP estimate: --. This ride has no usable saved power average for that test.
		</p>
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
