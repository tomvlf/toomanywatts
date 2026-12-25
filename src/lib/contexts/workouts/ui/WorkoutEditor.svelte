<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { defaultSport } from '$lib/shared-kernel/sports';
	import { editorSports, draftStep, type DraftStep } from '../application/editor';

	const sports = editorSports();
	const labels = { pace: 'Pace', hr: 'Heart rate', power: 'Power' };
	const initial = sports.find((entry) => entry.id === defaultSport) ?? sports[0];
	let sport = $state.raw(initial);
	let name = $state('');
	// Drafts retain text like "4:" during input. Unit conversion happens on submit only.
	let steps = $state<DraftStep[]>([{ kind: initial.kinds[0], from: '', to: '' }]);
	let error = $state('');
	let saving = $state(false);

	/** Keep duration but clear values that would change meaning under a different target or sport. */
	function resetTarget(step: DraftStep, kind: DraftStep['kind']) {
		step.kind = kind;
		step.from = step.to = '';
		error = '';
	}

	/** Submit one new prescription and navigate by its verified ID. A failed save keeps the draft. */
	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		saving = true;
		error = '';
		try {
			const app = await application();
			const result = await app.saveWorkout({
				id: crypto.randomUUID(),
				name: name.trim(),
				sport: sport.id,
				steps: steps.map(draftStep)
			});
			if (!result.ok) {
				error = result.error;
				return;
			}
			// In the editor's place: Back from the saved workout must not open an empty editor.
			await goto(resolve('/workout/[id]', { id: result.value.id }), { replace: true });
		} catch (reason) {
			error = String(reason);
		} finally {
			saving = false;
		}
	}
</script>

<form onsubmit={save}>
	<fieldset disabled={saving}>
		<div class="row">
			<label>Workout name <input required bind:value={name} /></label>
			<label>
				Sport
				<select
					value={sport.id}
					onchange={(event) => {
						sport = sports[event.currentTarget.selectedIndex];
						for (const step of steps)
							if (!sport.kinds.includes(step.kind)) resetTarget(step, sport.kinds[0]);
					}}
				>
					{#each sports as option (option.id)}
						<option value={option.id}>{option.label}</option>
					{/each}
				</select>
			</label>
		</div>
		{#each steps as step, index (step)}
			<fieldset>
				<legend>Step {index + 1}</legend>
				<div class="row">
					<label>
						Minutes
						<input
							type="number"
							min="0"
							step="any"
							inputmode="decimal"
							required
							bind:value={step.minutes}
						/>
					</label>
					<label>
						Target
						<select
							value={step.kind}
							onchange={(event) =>
								resetTarget(step, sport.kinds[event.currentTarget.selectedIndex])}
						>
							{#each sport.kinds as kind (kind)}
								<option value={kind}>{labels[kind]}</option>
							{/each}
						</select>
					</label>
					{#if step.kind === 'pace'}
						<label>Fastest (m:ss/km) <input required bind:value={step.from} /></label>
						<label>Slowest (m:ss/km) <input required bind:value={step.to} /></label>
					{:else if step.kind === 'hr'}
						<label>
							Minimum (bpm) <input required inputmode="numeric" bind:value={step.from} />
						</label>
						<label>Maximum (bpm) <input required inputmode="numeric" bind:value={step.to} /></label>
					{:else}
						<label>Power (W) <input required inputmode="numeric" bind:value={step.from} /></label>
					{/if}
				</div>
				{#if steps.length > 1}
					<button type="button" class="secondary" onclick={() => steps.splice(index, 1)}>
						Remove step {index + 1}
					</button>
				{/if}
			</fieldset>
		{/each}
		{#if error}<p role="alert">{error}</p>{/if}
		<div class="actions">
			<button
				type="button"
				class="secondary"
				onclick={() => steps.push({ kind: sport.kinds[0], from: '', to: '' })}
			>
				Add step
			</button>
			<button type="submit">{saving ? 'Saving…' : 'Save workout'}</button>
		</div>
	</fieldset>
</form>

<style>
	fieldset {
		min-inline-size: 0;
		border: 0;
		margin: 0;
		padding: 0;
	}
	fieldset fieldset {
		margin-top: 1.5rem;
		border-top: 1px solid var(--color-border-soft);
		padding-top: 0.5rem;
	}
	legend {
		font-weight: 700;
		padding-right: 1rem;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
		gap: 0.75rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
	}
	select {
		font: inherit;
		padding: 0.6rem 0.9rem;
		border-radius: 0.45rem;
		border: 1px solid var(--color-control-border);
		background: var(--color-surface);
		color: inherit;
	}
	input,
	select {
		min-width: 0;
		width: 100%;
	}
	.secondary {
		background: transparent;
		color: var(--action);
	}
	.actions {
		margin-top: 1.5rem;
		display: flex;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
</style>
