<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { elapsed } from '../cockpit';
	import type { RideSession } from '../ride-session.svelte';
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
		session: RideSession;
		/** Finish the ride (the finish screen, or saving). */
		onfinish: () => void;
		/** Open the sensors and options sheet. */
		onoptions: () => void;
	} = $props();

	/** The discard question, asked locally or because the rider tried to leave mid-ride. */
	let asked = $state(false);
	let ask = $derived(asked || session.confirmDiscard);
	let recorded = $derived(session.live.seconds >= 1);

	let goEl = $state<HTMLButtonElement | null>(null);
	$effect(() => {
		void ask;
		goEl?.focus();
	});

	function resume() {
		asked = false;
		void session.proceed();
	}

	function keepRiding() {
		asked = false;
		session.keepRecording();
		void session.proceed();
	}
</script>

<section class="paused" aria-label="Ride paused">
	<div class="p-head">
		<h2>{session.paused ? 'Paused' : 'Still riding'}</h2>
		<p>{elapsed(session.live.seconds)}</p>
		<button type="button" class="quiet icon" aria-label="Sensors and options" onclick={onoptions}>
			<Icon name="tune" />
		</button>
	</div>
	{#if ask}
		<p class="ask" id="discard-question">
			{session.leavingTo ? 'Discard this ride and leave?' : 'Discard this ride?'}
		</p>
		<button type="button" class="go" bind:this={goEl} onclick={keepRiding}>Keep riding</button>
		<button type="button" class="quiet" onclick={() => session.discard()}>
			{session.leavingTo ? 'Discard and leave' : 'Discard'}
		</button>
	{:else}
		<button type="button" class="go" bind:this={goEl} onclick={resume}>Resume</button>
		<div class="p-two">
			<button type="button" class="quiet" disabled={!recorded} onclick={onfinish}>Finish</button>
			<button type="button" class="quiet" disabled={!recorded} onclick={() => (asked = true)}>
				Discard
			</button>
		</div>
	{/if}
</section>

<style>
	.paused {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		margin-inline: auto;
		width: min(32.5rem, 100%);
		display: grid;
		gap: 0.75rem;
		padding: 1.5rem;
		padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));
		background: var(--color-record-panel);
		color: var(--color-record-ink);
		border-radius: 1.5rem 1.5rem 0 0;
		box-shadow: 0 -0.5rem 2rem var(--color-shadow);
	}
	.p-head {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.p-head h2 {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 650;
	}
	.p-head p {
		margin: 0;
		flex: 1;
		font-size: 1.125rem;
		color: var(--color-record-muted);
		font-variant-numeric: tabular-nums;
	}
	.ask {
		margin: 0;
		font-size: 1.125rem;
	}
	.go {
		min-height: 4.75rem;
		border: 0;
		border-radius: 1rem;
		background: var(--color-record-ink);
		color: var(--color-record-bg);
		font-size: 1.5rem;
		font-weight: 700;
		font-family: inherit;
		cursor: pointer;
	}
	.quiet {
		min-height: 3.75rem;
		border: 0;
		border-radius: 1rem;
		background: var(--color-record-key);
		color: var(--color-record-ink);
		font-size: 1.125rem;
		font-weight: 600;
		font-family: inherit;
		cursor: pointer;
	}
	.quiet:disabled {
		background: var(--color-record-soft);
		color: var(--color-record-muted);
		cursor: default;
	}
	.quiet.icon {
		min-height: 3rem;
		width: 3rem;
		display: grid;
		place-items: center;
		background: none;
	}
	.p-two {
		display: grid;
		grid-template-columns: 1.7fr 1fr;
		gap: 0.75rem;
	}
	.go:focus-visible,
	.quiet:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
</style>
