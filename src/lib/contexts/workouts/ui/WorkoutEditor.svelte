<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The page on which the athlete makes a workout.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, showUsedSports, shownSports } from '$lib/composition';
	import { defaultSport, measuredInWatts, sportName } from '$lib/shared-kernel/sports';
	import BackButton from '$lib/ui/BackButton.svelte';
	import {
		MAX_STEP_MINUTES,
		draftDrawing,
		draftStep,
		editorSports,
		type DraftStep
	} from '../application/editor';
	import { messages } from './messages';
	import WorkoutPicture from './WorkoutPicture.svelte';

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** The sports, each with what its steps can ask. */
	const all = editorSports();
	/** The sports to choose from. */
	const sports = $derived(
		all.filter(({ id }) => shownSports.list.some((shown) => shown.id === id))
	);
	onMount(() => void showUsedSports());
	/** The words for each kind of target. */
	const labels = { pace: m.target_pace, hr: m.target_hr, power: m.target_power };
	/** The sport the page starts with. */
	const initial = all.find((entry) => entry.id === defaultSport) ?? all[0];
	/** The chosen sport. */
	let sport = $state.raw(initial);
	/** The typed name. */
	let name = $state('');
	// Drafts retain text like "4:" during input. Unit conversion happens on submit only.
	let steps = $state<DraftStep[]>([{ kind: initial.kinds[0], from: '', to: '' }]);
	/** What went wrong, in words. */
	let error = $state('');
	/** True while the workout is being saved. */
	let saving = $state(false);
	/** The power the athlete can hold for about an hour; null when unknown. */
	let ftp = $state<number | null>(null);
	let paceSeconds = $state<number | null>(null);

	$effect(() => {
		const { id } = sport;
		let active = true;
		void (async () => {
			const read = await (await application()).readCurrentThresholds(id);
			if (active) {
				ftp = read.ok ? (read.value.thresholds.ftp ?? null) : null;
				paceSeconds = read.ok ? (read.value.thresholds.paceSeconds ?? null) : null;
			}
		})();
		return () => {
			active = false;
		};
	});

	/** The workout so far; a step joins the picture once it is complete. */
	const drawing = $derived(draftDrawing(sport.id, steps, ftp, paceSeconds));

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
				steps: steps.map((step) => draftStep(step, sport.paceMetres))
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

<div class="editor-page">
	<div class="picture">
		<div class="tools"><BackButton href={resolve('/library')} /></div>
		<WorkoutPicture
			{drawing}
			label={m.picture_draft_label}
			threshold={measuredInWatts(sport.id) && ftp ? m.threshold_ftp(Math.round(ftp)) : m.threshold}
		/>
	</div>
	<form onsubmit={save}>
		<h1>{m.editor_title}</h1>
		<fieldset disabled={saving}>
			<div class="row">
				<label>{m.workout_name} <input required bind:value={name} /></label>
				<label>
					{m.sport}
					<select
						value={sport.id}
						onchange={(event) => {
							sport = sports[event.currentTarget.selectedIndex];
							for (const step of steps) {
								if (!sport.distance) step.distance = false;
								if (!sport.kinds.includes(step.kind)) resetTarget(step, sport.kinds[0]);
							}
						}}
					>
						{#each sports as option (option.id)}
							<option value={option.id}>{sportName(option.id, option.label)}</option>
						{/each}
					</select>
				</label>
			</div>
			{#each steps as step, index (step)}
				<fieldset class="step">
					<legend>{m.step_legend(index + 1)}</legend>
					{#if sport.distance}
						<label class="distance-toggle">
							<input type="checkbox" bind:checked={step.distance} />
							{m.distance_step}
						</label>
					{/if}
					<div class="row">
						{#if step.distance}
							<label>
								{m.metres}
								<input
									type="number"
									min="1"
									step="1"
									inputmode="numeric"
									required
									bind:value={step.metres}
								/>
							</label>
							<label>
								{m.percent_css}
								<input
									type="number"
									min="1"
									step="any"
									inputmode="decimal"
									required
									bind:value={step.percent}
								/>
							</label>
							<label>
								{m.rest_seconds}
								<input
									type="number"
									min="0"
									step="1"
									inputmode="numeric"
									bind:value={step.restSeconds}
								/>
							</label>
						{:else}
							<label>
								{m.minutes}
								<input
									type="number"
									min="0"
									max={MAX_STEP_MINUTES}
									step="any"
									inputmode="decimal"
									required
									bind:value={step.minutes}
								/>
							</label>
							<label>
								{m.target}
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
								<label>
									{m.fastest_pace(sport.paceMetres)} <input required bind:value={step.from} />
								</label>
								<label>
									{m.slowest_pace(sport.paceMetres)} <input required bind:value={step.to} />
								</label>
							{:else if step.kind === 'hr'}
								<label>
									{m.minimum_bpm} <input required inputmode="numeric" bind:value={step.from} />
								</label>
								<label>
									{m.maximum_bpm} <input required inputmode="numeric" bind:value={step.to} />
								</label>
							{:else}
								<label>
									{m.power_watts} <input required inputmode="numeric" bind:value={step.from} />
								</label>
							{/if}
						{/if}
					</div>
					{#if steps.length > 1}
						<button type="button" class="remove" onclick={() => steps.splice(index, 1)}>
							{m.remove_step(index + 1)}
						</button>
					{/if}
				</fieldset>
			{/each}
			{#if error}<p role="alert">{phrase(error)}</p>{/if}
			<div class="actions">
				<button
					type="button"
					class="go quiet"
					onclick={() => steps.push({ kind: sport.kinds[0], from: '', to: '' })}
				>
					{m.add_step}
				</button>
				<button type="submit" class="go">{saving ? m.saving : m.save_workout}</button>
			</div>
		</fieldset>
	</form>
</div>

<style>
	.editor-page {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		margin-inline: 0;
		background: var(--color-surface);
	}
	.picture {
		position: relative;
		flex: none;
		height: clamp(11rem, 30dvh, 20rem);
	}
	.tools {
		position: absolute;
		z-index: 1;
		inset: 0.75rem auto auto 1rem;
	}
	form {
		padding: 1.25rem 1.25rem 2rem;
	}
	h1 {
		margin: 0 0 1rem;
		font-size: 1.625rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.2;
	}
	fieldset {
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.step {
		margin-top: 1.5rem;
	}
	legend {
		margin-bottom: 0.5rem;
		padding: 0;
		font-size: 1.0625rem;
		font-weight: 700;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	.distance-toggle {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}
	.distance-toggle input {
		width: 24px;
		min-height: 24px;
		margin: 0;
	}
	input,
	select {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		min-height: 48px;
		color: var(--color-text);
		font-size: 1rem;
	}
	select {
		padding: 0.6rem 0.9rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		font-family: inherit;
	}
	.remove {
		min-height: 44px;
		margin-top: 0.25rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-muted);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.actions {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr));
		gap: 0.75rem;
		margin-top: 1.5rem;
	}
	.actions .go {
		padding-inline: 0.75rem;
	}
	@media (min-width: 900px) {
		.editor-page {
			flex: 1;
			flex-direction: row;
			min-height: 0;
		}
		.picture {
			flex: 1;
			height: auto;
			min-width: 0;
		}
		form {
			flex: 0 0 26rem;
			box-sizing: border-box;
			overflow-y: auto;
			padding: 1.75rem 1.75rem 2rem;
		}
	}
</style>
