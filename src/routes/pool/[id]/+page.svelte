<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Large-step pool workout guidance with local progress and an optional screen wake lock.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application } from '$lib/composition';
	import { screenWake } from '$lib/composition/screen-wake';
	import type { WorkoutDto, WorkoutStep } from '$lib/contexts/workouts/application/dto';
	import { messages } from '$lib/contexts/workouts/ui/messages';
	import { formatPace } from '$lib/shared-kernel/units';
	import { togglePoolWake } from '../wake';

	let id = $derived(page.params.id ?? '');
	const m = messages();
	let workout = $state<WorkoutDto | null>(null);
	let loading = $state(true);
	let failure = $state('');
	let progressError = $state('');
	let paceSeconds = $state<number | null>(null);
	let done = $state(0);
	let saving = $state(false);
	let wakeHold = $state<{ release(): void } | null>(null);
	let wakeBusy = $state(false);
	let wakeError = $state('');
	let wakeMessage = $state('');

	const total = $derived(workout?.steps.length ?? 0);
	const complete = $derived(total > 0 && done >= total);

	$effect(() => {
		const openedId = id;
		let active = true;
		workout = null;
		loading = true;
		failure = '';
		progressError = '';
		done = 0;
		void (async () => {
			const app = await application();
			const opened = await app.get(openedId);
			if (!active) return;
			if (!opened.ok) {
				failure = opened.error;
				loading = false;
				return;
			}
			if (opened.value.sport !== 'swim') {
				failure = m.pool_swim_only;
				loading = false;
				return;
			}
			const thresholds = await app.readCurrentThresholds('swim');
			if (!active) return;
			paceSeconds = thresholds.ok ? (thresholds.value.thresholds.paceSeconds ?? null) : null;
			workout = opened.value;
			const progress = app.poolProgress.read(openedId, opened.value.steps.length);
			if (progress.ok) done = progress.value;
			else progressError = progress.error;
			loading = false;
		})().catch((cause: unknown) => {
			if (!active) return;
			failure = String(cause);
			loading = false;
		});
		return () => {
			active = false;
		};
	});

	onMount(() => () => wakeHold?.release());

	/** Show the step's distance or duration as the large pool instruction. */
	function primary(step: WorkoutStep): string {
		return 'metres' in step ? `${step.metres} m` : `${step.minutes} min`;
	}

	/** Show the effort target and its pace per 100 metres when CSS is known. */
	function target(step: WorkoutStep, index: number): string {
		if (step.percent !== undefined) {
			const pace = paceSeconds
				? formatPace((step.percent / 100) * paceSeconds, 100).replace(' min/', ' /')
				: null;
			return `${step.percent}% CSS${pace ? ` · ${pace}` : ''}`;
		}
		return workout?.targets[index] ?? '--';
	}

	/** Describe the rest after a distance step, when one is prescribed. */
	function rest(step: WorkoutStep): string | null {
		return 'metres' in step && step.restSeconds ? m.pool_rest(step.restSeconds) : null;
	}

	/** Save the next completed step on this device. */
	async function store(next: number) {
		saving = true;
		progressError = '';
		try {
			const app = await application();
			const saved = app.poolProgress.write(id, next, total);
			if (saved.ok) done = saved.value;
			else progressError = saved.error;
		} catch (cause) {
			progressError = String(cause);
		} finally {
			saving = false;
		}
	}

	/** Clear all completed steps for this workout. */
	async function reset() {
		progressError = '';
		const cleared = (await application()).poolProgress.clear(id);
		if (cleared.ok) done = 0;
		else progressError = cleared.error;
	}

	/** Ask for or release the screen wake lock and show an honest status message. */
	async function toggleWake() {
		wakeBusy = true;
		wakeError = '';
		wakeMessage = '';
		try {
			const held = await togglePoolWake(wakeHold, screenWake(), (message) => (wakeError = message));
			if (!held.ok) wakeError = held.error;
			else {
				wakeHold = held.value;
				if (wakeHold) wakeMessage = m.screen_on;
			}
		} catch (cause) {
			wakeError = String(cause);
		} finally {
			wakeBusy = false;
		}
	}

	/** Open typed entry with this workout and any planned-session link preserved. */
	async function logSwim() {
		const planned = page.state.plannedSession as
			{ planId: string; plannedSessionId: string } | undefined;
		await goto(resolve('/activities/swim'), {
			state: { ...(planned ? { plannedSession: planned } : {}), workoutId: id }
		});
	}
</script>

<main>
	<a href={resolve('/workout/[id]', { id })}>← {workout?.name ?? m.at_pool}</a>
	{#if loading}
		<p role="status">{m.opening}</p>
	{:else if failure}
		<p role="alert">{failure}</p>
	{:else if workout}
		<header>
			<h1>{workout.name}</h1>
			<p>{m.pool_progress(done, total)}</p>
		</header>
		<p class="hint">{m.pool_offline_hint}</p>
		<div class="wake">
			<button
				type="button"
				aria-pressed={wakeHold !== null}
				disabled={wakeBusy}
				onclick={toggleWake}
			>
				{wakeHold ? m.release_screen : m.keep_screen_on}
			</button>
			{#if wakeMessage}<p role="status">{wakeMessage}</p>{/if}
			{#if wakeError}<p role="alert">{wakeError}</p>{/if}
		</div>
		{#if progressError}<p role="alert">{progressError}</p>{/if}
		{#if complete}
			<section class="complete" aria-live="polite">
				<h2>{m.done}</h2>
				<p>{m.pool_complete}</p>
			</section>
		{:else}
			<ol>
				{#each workout.steps as step, index (index)}
					<li class={{ done: index < done, current: index === done }}>
						{#if index === done}
							<button
								class="step"
								type="button"
								disabled={saving}
								onclick={() => void store(done + 1)}
							>
								<span>{m.pool_step(done + 1, total)}</span>
								<strong>{primary(step)}</strong>
								<span>{target(step, index)}</span>
								{#if rest(step)}<small>{rest(step)}</small>{/if}
							</button>
						{:else}
							<div class="step">
								<span>{m.pool_step(index + 1, total)}</span>
								<strong>{primary(step)}</strong>
								<span>{target(step, index)}</span>
								{#if rest(step)}<small>{rest(step)}</small>{/if}
								{#if index < done}<span aria-hidden="true">✓</span>{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ol>
		{/if}
		<div class="actions">
			<button type="button" onclick={logSwim}>{m.log_swim}</button>
			{#if done > 0}<button type="button" class="quiet" onclick={() => void reset()}>
					{m.reset_progress}
				</button>{/if}
		</div>
	{/if}
</main>

<style>
	main {
		max-width: 48rem;
		margin: 0 auto;
		padding: 1rem;
	}
	header,
	.hint,
	.wake,
	.actions {
		margin-block: 1rem;
	}
	h1 {
		margin-bottom: 0.25rem;
	}
	.hint {
		color: var(--color-muted);
	}
	button {
		min-height: 48px;
		font: inherit;
		cursor: pointer;
	}
	ol {
		display: grid;
		gap: 0.75rem;
		padding: 0;
		list-style: none;
	}
	.step {
		display: grid;
		gap: 0.5rem;
		width: 100%;
		padding: 1rem;
		border: 2px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		color: var(--color-text-strong);
		text-align: left;
	}
	.step strong {
		font-size: clamp(2rem, 9vw, 4.5rem);
		line-height: 1.05;
	}
	.step span,
	.step small {
		font-size: clamp(1.1rem, 4vw, 1.5rem);
	}
	.current .step {
		min-height: 38dvh;
		align-content: center;
		border-color: var(--color-activities-swim);
	}
	.done .step {
		opacity: 0.65;
	}
	.complete {
		padding: 2rem 1rem;
		text-align: center;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.quiet {
		background: transparent;
		color: var(--color-text-strong);
	}
</style>
