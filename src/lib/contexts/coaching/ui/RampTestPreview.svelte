<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { PreviewRampTest } from '../application/use-cases/EstimateCapacity';

	type Preview = ReturnType<typeof PreviewRampTest>;
	let variant = $state<'ramp' | 'ramp-lite'>('ramp');
	let ftp = $state<number | null>();
	let ceiling = $state<number | null>();
	let preview = $state.raw<Preview>();
</script>

<details>
	<summary>Preview a cycling ramp test</summary>
	<p>
		See how targets would rise from your known FTP. This does not run the test or control your
		trainer.
	</p>
	<form
		oninput={() => (preview = undefined)}
		onsubmit={(event) => {
			event.preventDefault();
			if (ftp == null || ceiling == null) return;
			preview = PreviewRampTest({ variant, referenceFtpWatts: ftp, maxTargetWatts: ceiling });
		}}
	>
		<label>
			Test type
			<select bind:value={variant}>
				<option value="ramp">Ramp</option>
				<option value="ramp-lite">Ramp lite</option>
			</select>
		</label>
		<label>Known FTP (W) <input type="number" min="1" required bind:value={ftp} /></label>
		<label>Maximum target (W) <input type="number" min="1" required bind:value={ceiling} /></label>
		<button type="submit">Preview ramp steps</button>
	</form>
	{#if preview?.ok && preview.value}
		<p role="status">{preview.value.length} steps in the preview. No settings or plans changed.</p>
		<ol aria-label="Ramp steps">
			{#each preview.value as step (step)}
				<li>
					{step.kind === 'warm-up' ? 'Warm-up' : 'Effort'}: {step.seconds / 60} min at {step.targetWatts}
					W
				</li>
			{/each}
		</ol>
	{:else if preview && !preview.ok}
		<p role="alert">{preview.error}</p>
	{/if}
</details>

<style>
	details {
		margin-block: 2rem;
		max-width: 36rem;
	}
	summary {
		cursor: pointer;
		min-height: 2.75rem;
		font-weight: 650;
	}
	form {
		display: grid;
		gap: 0.75rem;
		max-width: 18rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
	}
	input,
	select,
	button {
		min-height: 2.75rem;
		font: inherit;
	}
</style>
