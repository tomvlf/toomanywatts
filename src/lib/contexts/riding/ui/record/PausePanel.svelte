<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
What the athlete sees while the ride is paused: continue, finish or throw away.
-->
<script lang="ts">
	import { elapsed } from '../cockpit';
	import type { RideSession } from '../ride-session.svelte';
	import { messages } from '../messages';
	import Icon from './Icon.svelte';

	/**
	 * The pause panel: a section over the lower half of the riding screen, not a dialog. Resume
	 * is the large focused button; Finish and Discard stay disabled until a second was recorded.
	 * Discard asks first, and leaving mid-ride asks the same question with "Discard and leave".
	 * Everything behind the panel is inert (the parent sets that).
	 */
	let {
		session,
		onfinish,
		onoptions
	}: {
		/** The paused ride. */
		session: RideSession;
		/** Finish the ride (the finish screen, or saving). */
		onfinish: () => void;
		/** Open the sensors and options sheet. */
		onoptions: () => void;
	} = $props();

	/** The active language's words; the layout re-mounts this screen on a switch. */
	const m = messages();
	/** The discard question, asked locally or because the rider tried to leave mid-ride. */
	let asked = $state(false);
	/** Whether the question "throw away?" is on screen. */
	let ask = $derived(asked || session.confirmDiscard);
	/** Whether there is anything to save. */
	let recorded = $derived(session.live.seconds >= 1);

	/** The large button, which gets the focus. */
	let goEl = $state<HTMLButtonElement | null>(null);
	$effect(() => {
		void ask;
		goEl?.focus();
	});

	/** Continue the ride. */
	function resume() {
		asked = false;
		void session.proceed();
	}

	/** Do not throw away, but continue. */
	function keepRiding() {
		asked = false;
		session.keepRecording();
		void session.proceed();
	}
</script>

<section class="paused" aria-label={m.ride_paused}>
	<div class="p-head">
		<h2>
			{#if !ask}{m.paused}{:else if session.leavingTo}{m.discard_and_leave_question}{:else}{m.discard_ride_question}{/if}
		</h2>
		<p>{elapsed(session.live.seconds)}</p>
		{#if !ask}
			<button type="button" class="tune" aria-label={m.sensors_options} onclick={onoptions}>
				<Icon name="tune" />
			</button>
		{/if}
	</div>
	{#if ask}
		<button type="button" class="go" bind:this={goEl} onclick={keepRiding}>{m.keep_riding}</button>
		<button type="button" class="quiet bad" onclick={() => session.discard()}>
			{session.leavingTo ? m.discard_and_leave : m.discard}
		</button>
	{:else}
		<button type="button" class="go" bind:this={goEl} onclick={resume}>
			<Icon name="play" />{m.resume}
		</button>
		<div class="p-two">
			<button type="button" class="quiet" disabled={!recorded} onclick={onfinish}>{m.finish}</button>
			<button type="button" class="quiet" disabled={!recorded} onclick={() => (asked = true)}>
				{m.discard}
			</button>
		</div>
	{/if}
</section>

<style>
	/* The prototype's pause panel (docs/prototypes/ride/base.css), px / 16. */
	.paused {
		position: absolute;
		z-index: 20;
		left: 50%;
		bottom: 0;
		translate: -50% 0;
		box-sizing: border-box;
		width: min(32.5rem, 100%);
		display: grid;
		gap: 0.75rem;
		padding: 1.25rem 1.25rem calc(1.25rem + env(safe-area-inset-bottom));
		border-radius: 1.5rem 1.5rem 0 0;
		background: var(--color-record-panel);
		color: var(--color-record-ink);
		box-shadow: 0 0 60px var(--color-record-shade);
	}
	.p-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		min-height: 3rem;
		font-size: 1.5rem;
		line-height: 1.2;
	}
	.p-head h2 {
		margin: 0;
		font-size: inherit;
		font-weight: 700;
		letter-spacing: normal;
	}
	.p-head p {
		margin: 0 0 0 auto;
		font-weight: 500;
	}
	button {
		min-height: 3.75rem;
		padding: 0 1.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.625rem;
		border: 0;
		border-radius: 1.875rem;
		font: inherit;
		line-height: 1.1;
		cursor: pointer;
		touch-action: manipulation;
	}
	.go {
		background: var(--color-record-ink);
		color: var(--color-record-bg);
		font-size: 1.25rem;
		font-weight: 700;
	}
	.quiet {
		background: var(--color-record-soft);
		color: var(--color-record-ink);
		font-size: 1.125rem;
		font-weight: 600;
	}
	.quiet.bad {
		color: var(--color-record-bad);
	}
	button:disabled {
		opacity: 0.55;
		cursor: default;
	}
	button:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
	.paused .go {
		min-height: 4.75rem;
		font-size: 1.5rem;
	}
	.tune {
		width: 3rem;
		min-height: 3rem;
		margin: 0 -0.625rem 0 -0.25rem;
		padding: 0;
		background: none;
		color: inherit;
	}
	.p-two {
		display: grid;
		grid-template-columns: 1.7fr 1fr;
		gap: 0.75rem;
	}
	@container record (min-width: 700px) {
		.paused {
			bottom: 1.5rem;
			border-radius: 1.5rem;
		}
	}
	@container record (max-height: 480px) {
		.paused {
			padding: 0.875rem 1rem;
		}
		.quiet {
			min-height: 3.25rem;
		}
		.paused .go {
			min-height: 3.75rem;
		}
	}
</style>
