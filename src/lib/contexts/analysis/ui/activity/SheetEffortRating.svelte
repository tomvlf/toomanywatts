<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { settled, type Result } from '$lib/shared-kernel/types';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * How hard it felt, 1 to 10. One tap saves and tapping the saved number again clears it. The
	 * guess from the activity's load only gets a ring: it is never saved without a tap. The
	 * number fills in once it is stored, not before.
	 */
	let {
		current,
		guess = null,
		save
	}: {
		/** Saved CR-10 rating; null or undefined when the athlete hasn't rated the session. */
		current: number | null | undefined;
		/** What the app expects from the training load; null when unknown. */
		guess?: number | null;
		/** Saves the answer. */
		save: (sessionRpe: number | null) => Promise<Result<unknown>>;
	} = $props();

	// Borg CR-10 anchors, used by the session-RPE method (Foster).
	const ANCHORS = [
		m.anchor_rest,
		m.anchor_very_easy,
		m.anchor_easy,
		m.anchor_moderate,
		m.anchor_somewhat_hard,
		m.anchor_hard,
		m.anchor_hard,
		m.anchor_very_hard,
		m.anchor_very_hard,
		m.anchor_nearly_maximal,
		m.anchor_maximal
	];
	/** The numbers to choose from. */
	const scale = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

	/** The answer that is stored; null when there is none. */
	let saved = $state<number | null>((() => current ?? null)());
	/** True while the answer is being saved. */
	let saving = $state(false);
	/** What went wrong, in words. */
	let error = $state('');
	/** The one button Tab reaches; the arrows move between the others. */
	let reach = $state<number>((() => current || guess || 1)());
	/** The row of buttons on the page. */
	let row = $state<HTMLElement>();

	/** Saves a number, or clears it when it was already chosen. */
	async function tap(value: number) {
		if (saving) return;
		const next = saved === value ? null : value;
		saving = true;
		error = '';
		reach = value;
		const result = await settled(() => save(next));
		saving = false;
		if (result.ok) saved = next;
		else error = m.couldnt_save_rating(result.error);
	}

	/** Moves between the buttons with the arrow keys. */
	function walk(event: KeyboardEvent) {
		const to = { ArrowRight: reach + 1, ArrowLeft: reach - 1, Home: 1, End: 10 }[event.key];
		if (to === undefined) return;
		event.preventDefault();
		reach = Math.min(10, Math.max(1, to));
		row?.querySelectorAll('button')[reach - 1]?.focus();
	}
</script>

<section aria-labelledby="feel-heading">
	<div class="top">
		<b id="feel-heading">{m.how_did_it_feel}</b>
		<output>{saved === null ? m.not_rated : `${saved}, ${ANCHORS[saved]?.toLowerCase()}`}</output>
	</div>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions (arrows move between the buttons) -->
	<div class="scale" role="group" aria-labelledby="feel-heading" bind:this={row} onkeydown={walk}>
		{#each scale as value (value)}
			<button
				type="button"
				tabindex={value === reach ? 0 : -1}
				aria-label={`${value}, ${ANCHORS[value]}`}
				aria-pressed={saved === value}
				class={{ in: saved !== null && value <= saved, guess: saved === null && value === guess }}
				onclick={() => tap(value)}
			>
				{value}
			</button>
		{/each}
	</div>
	{#if error}<p role="alert">{phrase(error)}</p>{/if}
</section>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 1rem;
		margin-bottom: 0.5rem;
	}
	.top b {
		font-weight: 600;
	}
	output {
		color: var(--color-muted);
	}
	.scale {
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 1fr));
		gap: 3px;
	}
	button {
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 6px;
		background: var(--color-surface-sunken);
		color: inherit;
		font: inherit;
		font-weight: 500;
	}
	button:hover {
		background: var(--color-border);
	}
	.guess {
		box-shadow: inset 0 0 0 2px var(--color-sheet-ghost);
	}
	button.in {
		background: var(--color-text);
		color: var(--color-surface);
	}
	p {
		margin: 0.5rem 0 0;
	}
</style>
