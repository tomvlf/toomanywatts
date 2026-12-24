<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { devices } from '$lib/composition';
	import type { ConnectionDto, Protocol } from '$lib/contexts/devices/application/dto';
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import type { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
	import Icon from '$lib/contexts/riding/ui/record/Icon.svelte';

	/**
	 * The sensors and options sheet: one modal dialog, opened from the pause panel (and, with the
	 * start shelf, from the start screen). Escape and the backdrop close it and focus returns to
	 * the button that opened it. Workouts get the ERG switch with any refusal shown, and the FTP
	 * as text.
	 */
	let {
		session,
		open = $bindable(false)
	}: {
		session: RideSession;
		open?: boolean;
	} = $props();

	const names: Partial<Record<Protocol, string>> = {
		simulator: 'Simulator',
		ftms: 'Smart trainer (FTMS)',
		'fec-ble': 'Tacx / FE-C (Bluetooth)',
		'ant-fec': 'ANT+ dongle',
		hrs: 'Heart rate strap',
		cscs: 'Speed / cadence sensor',
		cps: 'Power meter',
		rscs: 'Running footpod',
		obc: 'Controller'
	};

	let dialog = $state<HTMLDialogElement | null>(null);
	let rows = $state<ConnectionDto[]>([]);
	let busy = $state(false);
	let message = $state('');
	let ergError = $state('');

	const connected = $derived(rows.filter((row) => row.state === 'connected'));
	const view = $derived(session.snapshot?.view ?? null);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	onMount(() => {
		let stop = () => {};
		void devices().then((app) => {
			stop = app.status.subscribe((next) => (rows = next));
		});
		return () => stop();
	});

	/** A click on the backdrop (the dialog element itself, not its content) closes the sheet. */
	function backdrop(event: MouseEvent) {
		if (event.target === dialog) open = false;
	}

	async function disconnect(protocol: Protocol) {
		busy = true;
		message = '';
		const result = await (await devices()).disconnect(protocol);
		message = result.ok ? 'Disconnected.' : result.error;
		busy = false;
	}

	/** The ERG switch hands the trainer back to the workout, or to the rider when switched off. */
	function toggleErg() {
		const workout = session.workout;
		if (!workout || !view) return;
		ergError = '';
		const result = workout.erg(!view.erg);
		if (!result.ok) ergError = result.error;
		else if (view.erg) session.manualResistance();
		else session.status = '';
	}
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	aria-label="Sensors and options"
	onclose={() => (open = false)}
	onclick={backdrop}
>
	<div class="sheet-head">
		<h2>Sensors and options</h2>
		<button type="button" class="icon" aria-label="Close" onclick={() => (open = false)}>
			<Icon name="close" />
		</button>
	</div>
	{#each connected as row (row.protocol)}
		<div class="row">
			<span>
				<b>{names[row.protocol] ?? row.protocol}</b>
				{#if row.device?.name}<small>{row.device.name}</small>{/if}
			</span>
			<button type="button" class="pill" disabled={busy} onclick={() => disconnect(row.protocol)}>
				Disconnect
			</button>
		</div>
	{:else}
		<p class="row quiet">No sensor connected.</p>
	{/each}
	<div class="row connect">
		<ConnectAnyButton />
	</div>
	{#if message}<p class="row message" role="status">{message}</p>{/if}
	{#if view && session.workout}
		<label class="row">
			<span>Trainer holds the target</span>
			<input type="checkbox" role="switch" checked={view.erg} onchange={toggleErg} />
		</label>
		{#if ergError}<p class="row message" role="alert">{ergError}</p>{/if}
	{/if}
	<div class="row">
		<span>FTP</span>
		<b>{session.ftp === null ? '--' : `${session.ftp} W`}</b>
	</div>
</dialog>

<style>
	/* The prototype's sheet (docs/prototypes/ride/base.css), px / 16. */
	.sheet {
		box-sizing: border-box;
		width: min(27.5rem, 100%);
		max-height: calc(100% - 2rem);
		overflow-y: auto;
		margin: auto;
		padding: 1.25rem 1.5rem 1.5rem;
		border: 0;
		border-radius: 1.25rem;
		background: var(--color-record-panel);
		color: var(--color-record-ink);
		font-family: 'Gabarito Variable', system-ui, sans-serif;
		font-variant-numeric: tabular-nums;
		--color-text: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	.sheet::backdrop {
		background: var(--color-record-veil);
	}
	.sheet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 0.5rem;
	}
	.sheet-head h2 {
		margin: 0;
		font-size: 1.375rem;
		line-height: 1.2;
		font-weight: 700;
		letter-spacing: normal;
	}
	.icon {
		width: 3rem;
		height: 3rem;
		margin-right: -0.75rem;
		padding: 0;
		display: grid;
		place-items: center;
		border: 0;
		border-radius: 1.5rem;
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 3.75rem;
		margin: 0;
		max-width: none;
		border-top: 1px solid var(--color-record-soft);
		font-size: 1.0625rem;
	}
	.row b {
		font-weight: 650;
	}
	.row small {
		display: block;
		font-size: 1rem;
		line-height: 1.3;
		color: var(--color-record-muted);
	}
	.row.quiet,
	.row.message {
		color: var(--color-record-muted);
	}
	.row.message[role='alert'] {
		color: var(--color-record-bad);
	}
	.connect {
		padding-block: 0.75rem;
	}
	.connect :global(button) {
		min-height: 3rem;
		padding: 0 1.25rem;
		border: 0;
		border-radius: 1.5rem;
	}
	.connect :global(p) {
		font-size: 1rem;
		line-height: 1.3;
	}
	.connect :global(p:empty) {
		display: none;
	}
	.pill {
		min-height: 3rem;
		padding: 0 1rem;
		border: 0;
		border-radius: 1.5rem;
		background: var(--color-record-soft);
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.pill:disabled {
		color: var(--color-record-muted);
		cursor: default;
	}
	input[role='switch'] {
		appearance: none;
		flex: none;
		position: relative;
		width: 3.5rem;
		height: 2rem;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 1rem;
		background: var(--color-record-no);
		cursor: pointer;
		transition: background 0.15s;
	}
	input[role='switch']::after {
		content: '';
		position: absolute;
		inset: 0.25rem auto auto 0.25rem;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 0.75rem;
		background: var(--color-record-mark);
		transition: translate 0.15s;
	}
	input[role='switch']:checked {
		background: var(--color-record-yes);
	}
	input[role='switch']:checked::after {
		translate: 1.5rem 0;
	}
	.icon:focus-visible,
	.pill:focus-visible,
	input[role='switch']:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
	@media (max-width: 600px) {
		.sheet {
			margin: auto 0 0;
			width: 100%;
			max-width: none;
			border-radius: 1.25rem 1.25rem 0 0;
		}
	}
</style>
