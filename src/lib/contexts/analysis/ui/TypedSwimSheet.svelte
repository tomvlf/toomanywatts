<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The panel to type a swim in: only what you know afterwards. Nothing is filled in for how hard it felt.
-->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { application } from '$lib/composition';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { messages } from './messages';
	import { parseMetres, parseSwimTime, swimTimeText, whenText } from './typed-swim';

	let {
		open = $bindable(false),
		metres = null,
		seconds = null,
		asksWhen = false,
		planned = null,
		onsaved
	}: {
		/** Whether the panel is open. */
		open?: boolean;
		/** The distance of the workout, to start from; null leaves it empty. */
		metres?: number | null;
		/** The time of the workout, to start from; null leaves it empty. */
		seconds?: number | null;
		/** Asks for the day and the hour too; without it the swim ended just now. */
		asksWhen?: boolean;
		/** The planned session this swim was; null without one. */
		planned?: Readonly<{ planId: string; plannedSessionId: string }> | null;
		/** Called with the swim once it is saved. */
		onsaved: (swim: Readonly<{ id: string }>) => void;
	} = $props();

	/** The active language's words; the layout re-mounts the page on a switch. */
	const m = messages();
	/** The numbers to choose from. */
	const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
	/** When the swim started, as the date field writes it. */
	let when = $state('');
	/** The distance as typed. */
	let far = $state('');
	/** The time as typed. */
	let time = $state('');
	/** How hard it felt; null until it is chosen. */
	let hard = $state<number | null>(null);
	/** Whether the swim is being saved. */
	let busy = $state(false);
	/** What went wrong, in words. */
	let error = $state('');

	$effect.pre(() => {
		if (!open) return;
		when = whenText(Date.now());
		far = metres === null ? '' : String(metres);
		time = seconds === null ? '' : swimTimeText(seconds);
		hard = null;
		error = '';
	});

	/** Saves the swim, or says what is still missing. */
	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		const distanceM = parseMetres(far);
		const durationSeconds = parseSwimTime(time);
		const startedAt = new Date(when).getTime();
		if (asksWhen && !Number.isFinite(startedAt)) error = m.enter_swim_when;
		else if (distanceM === null) error = m.enter_swim_distance;
		else if (durationSeconds === null) error = m.enter_swim_time;
		else {
			busy = true;
			error = '';
			try {
				const saved = await (
					await application()
				).addTypedSwim({
					recordedAt: asksWhen ? startedAt : Date.now() - durationSeconds * 1000,
					distanceM,
					durationSeconds,
					sessionRpe: hard,
					...(planned ?? {})
				});
				if (saved.ok) {
					open = false;
					onsaved(saved.value);
				} else error = saved.error;
			} catch (cause) {
				error = String(cause);
			}
			busy = false;
		}
	}
</script>

<Sheet title={m.your_swim} bind:open>
	<form onsubmit={save} novalidate>
		{#if asksWhen}
			<label class="when">{m.swim_when}<input type="datetime-local" bind:value={when} /></label>
		{/if}
		<div class="pair">
			<label>
				{m.swim_distance}<input inputmode="numeric" autocomplete="off" bind:value={far} />
			</label>
			<label>{m.swim_time}<input autocomplete="off" bind:value={time} /></label>
		</div>
		<fieldset>
			<legend>{m.how_hard}</legend>
			{#each SCALE as value (value)}
				<label><input type="radio" name="hard" {value} bind:group={hard} />{value}</label>
			{/each}
		</fieldset>
		{#if error}<p role="alert">{phrase(error)}</p>{/if}
		<button class="go" disabled={busy}>{m.save}</button>
	</form>
</Sheet>

<style>
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
		margin: 0.75rem 0 1.25rem;
	}
	.when,
	.pair label {
		display: block;
		min-width: 0;
	}
	.when input,
	.pair input {
		display: block;
		box-sizing: border-box;
		width: 100%;
		height: 56px;
		margin-top: 0.3rem;
		padding: 0 0.9rem;
		border: 1.5px solid var(--color-muted);
		border-radius: 16px;
		background: var(--color-surface);
		color: inherit;
		font: inherit;
		font-size: 1.5rem;
		font-weight: 750;
	}
	.when input {
		font-size: 1.125rem;
	}
	fieldset {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.4rem;
		margin: 0 0 1.25rem;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: 0.3rem;
		padding: 0;
	}
	fieldset label {
		display: grid;
		position: relative;
		place-items: center;
		height: 48px;
		border-radius: 14px;
		background: var(--color-surface-sunken);
		font-weight: 700;
		cursor: pointer;
	}
	fieldset input {
		position: absolute;
		opacity: 0;
	}
	fieldset label:has(:checked) {
		background: var(--color-text);
		color: var(--color-surface);
	}
	fieldset label:has(:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.go {
		width: 100%;
	}
</style>
