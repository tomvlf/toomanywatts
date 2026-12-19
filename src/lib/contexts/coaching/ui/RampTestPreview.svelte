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
	<summary>Ramp test preview</summary>
	<form
		oninput={() => (preview = undefined)}
		onsubmit={(event) => {
			event.preventDefault();
			if (ftp == null || ceiling == null) return;
			preview = PreviewRampTest({ variant, referenceFtpWatts: ftp, maxTargetWatts: ceiling });
		}}
	>
		<label>
			Type
			<select bind:value={variant}>
				<option value="ramp">Ramp</option>
				<option value="ramp-lite">Ramp lite</option>
			</select>
		</label>
		<label>FTP (W) <input type="number" min="1" required bind:value={ftp} /></label>
		<label>Max (W) <input type="number" min="1" required bind:value={ceiling} /></label>
		<button type="submit">Preview</button>
	</form>
	{#if preview?.ok && preview.value}
		<p role="status">{preview.value.length} steps</p>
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
