<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { devices } from '$lib/composition';
	import type { IndoorControl } from '$lib/shared-kernel/sports';
	import type { ConnectionDto, Protocol } from '$lib/contexts/devices/application/dto';
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import { CONTROL_LABELS } from '$lib/contexts/riding/ui/cockpit';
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
		controls,
		open = $bindable(false)
	}: {
		session: RideSession;
		/** The sport's trainer controls, for the free ride's control and target row. */
		controls: readonly IndoorControl[];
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
	/** The control and target row belongs to a free indoor ride without gears. */
	let manual = $derived(
		session.mode === 'indoor' &&
			controls.length > 0 &&
			!session.workout &&
			!session.course &&
			!session.shifting
	);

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
			<span>{names[row.protocol] ?? row.protocol}</span>
			<button type="button" class="pill" disabled={busy} onclick={() => disconnect(row.protocol)}>
				Disconnect
			</button>
		</div>
	{:else}
		<p class="row quiet">No sensor connected.</p>
	{/each}
	<div class="row">
		<ConnectAnyButton />
	</div>
	{#if message}<p class="row message" role="status">{message}</p>{/if}
	{#if view && session.workout}
		<label class="row">
			<span>Trainer holds the target</span>
			<input type="checkbox" checked={view.erg} onchange={toggleErg} />
		</label>
		{#if ergError}<p class="row message" role="alert">{ergError}</p>{/if}
	{/if}
	{#if manual}
		<div class="row">
			<label for="options-control">Control</label>
			<select
				id="options-control"
				bind:value={session.command}
				onchange={() => (session.target = null)}
			>
				<option value={undefined}>Select control</option>
				{#each controls as key (key)}<option value={key}>{CONTROL_LABELS[key]}</option>{/each}
			</select>
		</div>
		<div class="row">
			<label for="options-target">Target</label>
			<span class="target-field">
				<input id="options-target" type="number" step="any" bind:value={session.target} />
				<button
					type="button"
					class="pill"
					disabled={session.busy || !session.command || session.target === null}
					onclick={() => void session.apply()}
				>
					Apply target
				</button>
			</span>
		</div>
		{#if session.status}<p class="row message" role="status">{session.status}</p>{/if}
	{/if}
	<div class="row">
		<span>FTP</span>
		<span>{session.ftp === null ? '--' : `${session.ftp} W`}</span>
	</div>
</dialog>

<style>
	.sheet {
		width: min(27.5rem, calc(100% - 2rem));
		max-height: min(80dvh, 40rem);
		overflow-y: auto;
		margin: auto;
		padding: 1.5rem;
		border: 0;
		border-radius: 1.5rem;
		background: var(--color-record-panel);
		color: var(--color-record-ink);
		font-family: 'Gabarito Variable', system-ui, sans-serif;
	}
	.sheet::backdrop {
		background: var(--color-shadow);
	}
	.sheet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.5rem;
	}
	.sheet-head h2 {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 650;
	}
	.icon {
		min-width: 3rem;
		min-height: 3rem;
		display: grid;
		place-items: center;
		border: 0;
		border-radius: 1rem;
		background: none;
		color: var(--color-record-ink);
		cursor: pointer;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 3.75rem;
		margin: 0;
		border-top: 1px solid var(--color-record-soft);
		font-size: 1.0625rem;
	}
	.row.quiet,
	.row.message {
		color: var(--color-record-muted);
	}
	.row.message[role='alert'] {
		color: var(--color-record-bad);
	}
	.pill {
		min-height: 2.75rem;
		padding: 0 1rem;
		border: 0;
		border-radius: 1.375rem;
		background: var(--color-record-key);
		color: var(--color-record-ink);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.pill:disabled {
		color: var(--color-record-muted);
		cursor: default;
	}
	input[type='checkbox'] {
		width: 1.75rem;
		height: 1.75rem;
		accent-color: var(--color-record-yes);
		cursor: pointer;
	}
	select,
	input[type='number'] {
		min-height: 2.75rem;
		padding: 0 0.75rem;
		border: 1px solid var(--color-record-soft);
		border-radius: 0.75rem;
		background: var(--color-record-key);
		color: var(--color-record-ink);
		font: inherit;
	}
	input[type='number'] {
		width: 6rem;
	}
	.target-field {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.icon:focus-visible,
	.pill:focus-visible,
	input[type='checkbox']:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
</style>
