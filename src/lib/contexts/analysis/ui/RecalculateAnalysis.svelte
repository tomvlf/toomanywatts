<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Result } from '$lib/shared-kernel/types';
	import type { RecalculationChoice, RecalculationOutcome } from '../application/dto';

	let {
		recalculate
	}: {
		recalculate: (choice: RecalculationChoice) => Promise<Result<RecalculationOutcome>>;
	} = $props();

	let ftp = $state(false);
	let performance = $state(true);
	let terrain = $state(false);
	let heatmap = $state(false);
	let busy = $state(false);
	let errorMessage = $state('');
	let successMessage = $state('');
	const chosen = $derived(ftp || performance || terrain || heatmap);

	const plural = (count: number, one: string, many: string) =>
		`${count} ${count === 1 ? one : many}`;

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !chosen) return;
		busy = true;
		errorMessage = successMessage = '';
		const result = await recalculate({ ftp, performance, terrain, heatmap });
		busy = false;
		if (!result.ok) {
			errorMessage = `Couldn’t start the recalculation. ${result.error}`;
			return;
		}
		const ftpNote = ftp
			? result.value.ftpChanged
				? `Updated ${plural(result.value.ftpChanged, 'estimated FTP entry', 'estimated FTP entries')}; their rides are rescored.`
				: 'The estimated FTP history was already up to date.'
			: '';
		const parts: string[] = [];
		if (performance)
			parts.push(
				`load and power for ${plural(result.value.performance, 'activity', 'activities')}`
			);
		if (terrain)
			parts.push(
				`climbs and segments for ${plural(result.value.terrain, 'GPS track', 'GPS tracks')}`
			);
		const queued = parts.length
			? `Recalculating ${parts.join(' and ')} in the background; progress shows under Analysis.`
			: '';
		const heat = heatmap ? 'The heatmap is rebuilt the next time you open it.' : '';
		successMessage = [ftpNote, queued, heat].filter(Boolean).join(' ');
	}
</script>

<section aria-label="Recalculate">
	<form onsubmit={submit}>
		<fieldset disabled={busy}>
			<legend>Recalculate</legend>
			<label>
				<input type="checkbox" bind:checked={ftp} />
				<span>
					<strong>FTP estimates</strong>
				</span>
			</label>
			<label>
				<input type="checkbox" bind:checked={performance} />
				<span>
					<strong>Load and power</strong>
				</span>
			</label>
			<label>
				<input type="checkbox" bind:checked={terrain} />
				<span>
					<strong>Climbs and segments</strong>
				</span>
			</label>
			<label>
				<input type="checkbox" bind:checked={heatmap} />
				<span>
					<strong>Heatmap</strong>
				</span>
			</label>
		</fieldset>
		<button type="submit" disabled={busy || !chosen}>
			{busy ? 'Starting…' : 'Recalculate'}
		</button>
	</form>
	{#if errorMessage}<p role="alert">{errorMessage}</p>{/if}
	{#if successMessage}<p role="status" aria-live="polite">{successMessage}</p>{/if}
</section>

<style>
	fieldset {
		border: 0;
		padding: 0;
		margin: 0 0 1rem;
		display: grid;
		gap: 0.75rem;
	}
	legend {
		font-weight: 650;
		margin-bottom: 0.5rem;
	}
	label {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.75rem;
		align-items: start;
		max-width: 65ch;
	}
	input[type='checkbox'] {
		width: 1.5rem;
		height: 1.5rem;
		margin-top: 0.1rem;
	}
	strong {
		display: block;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
</style>
