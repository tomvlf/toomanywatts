<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The Devices part of Settings: connect, test, disconnect and forget devices.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { devices } from '$lib/composition';
	import { reading } from '$lib/shared-kernel/units';
	import {
		retiredProtocolNotice,
		type ConnectionDto,
		type ControlMode,
		type Protocol,
		type SavedDevice
	} from '../application/dto';
	import ConnectionBadge from './ConnectionBadge.svelte';
	import ConnectAnyButton from './ConnectAnyButton.svelte';
	import { afterRefusal, pickerReason } from './permission-copy';

	/** What the page gives this component. */
	let {
		onchange
	}: {
		/** The remembered devices after one was added or forgotten. */
		onchange?: (saved: readonly SavedDevice[]) => void;
	} = $props();

	/** The name of each kind of device in the list. */
	const names: Record<Protocol, string> = {
		simulator: 'Simulator (no hardware)',
		ftms: 'Smart trainer or treadmill (FTMS)',
		'fec-ble': 'Tacx / FE-C over Bluetooth',
		'ant-fec': 'ANT+ USB dongle',
		hrs: 'Heart rate strap',
		cscs: 'Speed / cadence sensor',
		cps: 'Power meter',
		rscs: 'Running footpod (RSC)',
		obc: 'Controller (OpenBikeControl)'
	};
	/** The unit behind the number for each way of steering. */
	const units: Record<ControlMode, string> = {
		erg: 'W',
		resistance: '%',
		slope: '%',
		speed: 'km/h',
		incline: '%'
	};
	/** The name of each way of steering. */
	const labels: Record<ControlMode, string> = {
		erg: 'ERG',
		resistance: 'Resistance',
		slope: 'Slope',
		speed: 'Speed',
		incline: 'Incline'
	};
	/** All ways of steering. */
	const modes = Object.keys(labels) as ControlMode[];
	/** The kinds of device this browser can use. */
	let protocols = $state<Protocol[]>([]);
	/** The connections as they are now. */
	let rows = $state<ConnectionDto[]>([]);
	/** The remembered devices. */
	let saved = $state<SavedDevice[]>([]);
	/** The kind picked in the list. */
	let chosen = $state<Protocol>('simulator');
	// Controls span all connected rows; the type picker only chooses which protocol to scan next.
	const supported = $derived(
		modes.filter((mode) =>
			rows.some((row) => row.state === 'connected' && row.capabilities?.[mode])
		)
	);
	/** The way of steering picked last. */
	let selectedMode = $state<ControlMode>('erg');
	/**
	 * The way of steering in use: the picked one if a connected device can do it, else the first that
	 * can.
	 */
	const mode = $derived(supported.includes(selectedMode) ? selectedMode : (supported[0] ?? 'erg'));
	// Other modes start blank so switching units cannot carry a watt target into a speed command.
	let value = $derived<number | undefined>(mode === 'erg' ? 200 : undefined);
	/** What happened, in words. */
	let message = $state('');
	// Plain next steps after a cancelled or blocked picker; the browser's own words stay visible.
	let help = $state<string | null>(null);
	/** True while an action runs; the buttons are then off. */
	let busy = $state(false);
	/** Whether this browser can use Bluetooth at all. */
	const bluetoothAvailable =
		typeof navigator !== 'undefined' &&
		!!(navigator as Navigator & { bluetooth?: unknown }).bluetooth;

	onMount(() => {
		/** Placeholder until the lazy devices module provides the live status unsubscribe. */
		let stop = () => {};
		void devices().then(async (app) => {
			protocols = app.protocols;
			stop = app.status.subscribe((next) => (rows = next));
			saved = await app.status.saved();
		});
		return () => stop();
	});
	/** Read the remembered devices again and tell the page around this picker. */
	async function reread() {
		saved = await (await devices()).status.saved();
		onchange?.(saved);
	}
	/** Disable conflicting actions while a use case runs; expected failures arrive as Results. */
	async function run(task: () => Promise<{ ok: boolean; error?: string }>, done = '') {
		busy = true;
		message = '';
		help = null;
		const result = await task();
		message = result.ok ? done : (result.error ?? 'Failed.');
		if (!result.ok) help = afterRefusal(message);
		busy = false;
	}
	/** Open the picker from the rider's click, then connect the first selection and refresh history. */
	const connect = () =>
		run(async () => {
			const app = await devices();
			const found = await app.scan(chosen);
			if (!found.ok) return found;
			const result = await app.connect(chosen, found.value[0].id);
			await reread();
			return result;
		});
	/** End just the selected protocol's session, leaving its saved entry available. */
	const disconnect = (protocol: Protocol) =>
		run(async () => (await devices()).disconnect(protocol), 'Disconnected.');
	/** Capture the mode and target together so the confirmation reflects the submitted units. */
	function apply() {
		const target = value;
		const selected = mode;
		if (target === undefined) return;
		return run(
			async () => (await devices()).setMode(selected, target),
			`Sent ${target} ${units[selected]}.`
		);
	}
	/** Refresh the known-device list after removal; live rows come from a separate subscription. */
	async function forget(id: string) {
		const app = await devices();
		await app.forget(id);
		await reread();
	}
</script>

<section aria-labelledby="devices-title">
	<h2 id="devices-title">Devices</h2>
	<ConnectAnyButton onchange={reread} />
	<details class="advanced">
		<summary>Choose type</summary>
		<div class="row">
			<label>
				Device type
				<select bind:value={chosen}>
					{#each protocols as protocol (protocol)}<option value={protocol}>
							{names[protocol]}
						</option>{/each}
				</select>
			</label>
			<button onclick={connect} disabled={busy} aria-describedby="picker-reason">
				Connect type
			</button>
		</div>
		<!-- Why the picker opens, said before it opens (DESIGN.md rule 5). -->
		<p id="picker-reason" class="reason">{pickerReason(chosen, bluetoothAvailable)}</p>
	</details>

	{#each rows.filter((row) => row.state !== 'disconnected' || row.error) as row (row.protocol)}
		<article aria-label={row.device?.name ?? names[row.protocol]}>
			<header>
				<strong>{row.device?.name ?? names[row.protocol]}</strong>
				<ConnectionBadge {row} />
			</header>
			{#if row.error}<p role="alert">{row.error}</p>{/if}
			{#if row.notice}<p role="status">{row.notice}</p>{/if}
			{#if row.protocol === 'obc'}
				<p class="reason">Buttons only</p>
			{:else}<dl>
					<div>
						<dt>Power</dt>
						<dd data-metric="power">{reading(row.sample?.power ?? null, 'W')}</dd>
					</div>
					<div>
						<dt>Cadence</dt>
						<dd data-metric="cadence">
							{reading(
								row.sample?.cadence ?? null,
								row.device?.kind === 'footpod' || row.capabilities?.speed ? 'spm' : 'rpm'
							)}
						</dd>
					</div>
					<div>
						<dt>Heart rate</dt>
						<dd data-metric="hr">{reading(row.sample?.hr ?? null, 'bpm')}</dd>
					</div>
					<div>
						<dt>Speed</dt>
						<dd data-metric="speed">{reading(row.sample?.speed ?? null, 'km/h')}</dd>
					</div>
				</dl>{/if}
			{#if row.state !== 'disconnected'}
				<button onclick={() => disconnect(row.protocol)} disabled={busy}>Disconnect</button>
			{/if}
		</article>
	{/each}

	{#if supported.length}
		<div class="row">
			<label>
				Trainer mode
				<select bind:value={() => mode, (next: ControlMode) => (selectedMode = next)}>
					{#each supported as option (option)}
						<option value={option}>{labels[option]} ({units[option]})</option>
					{/each}
				</select>
			</label>
			<label>
				Target <input
					type="number"
					bind:value
					step={mode === 'speed' ? 0.01 : mode === 'incline' ? 0.1 : mode === 'erg' ? 5 : 0.5}
				/>
			</label>
			<button onclick={apply} disabled={busy || value === undefined}>Apply</button>
		</div>
	{:else if rows.some((row) => row.state === 'connected' && row.device?.kind === 'trainer')}
		<p>Telemetry only</p>
	{/if}
	<p role="status">{message}</p>
	{#if help}<p class="help">{help}</p>{/if}

	{#if saved.length}
		<h3>Known</h3>
		<ul class="known">
			{#each saved as device (device.id)}
				{@const retired = retiredProtocolNotice(device.protocol)}
				<li>
					<span>{device.name} <small>{names[device.protocol] ?? '--'}</small></span>
					{#if retired}<p class="help">{retired}</p>{/if}
					<button onclick={() => forget(device.id)}>Forget</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.advanced {
		margin: 1rem 0;
	}
	.advanced summary {
		min-height: 48px;
		display: flex;
		align-items: center;
		cursor: pointer;
		color: var(--action);
		font-weight: 650;
	}
	.known {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.known li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 1rem;
		padding-block: 0.5rem;
		border-block-end: 1px solid var(--color-border);
	}
	.known span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.known small {
		display: block;
		font-size: 0.9rem;
		color: var(--color-muted);
	}
	.known button {
		background: transparent;
		border-color: var(--color-control-border);
		color: var(--action);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		align-items: end;
		margin: 0.75rem 0;
	}
	label {
		display: grid;
		gap: 0.25rem;
	}
	select,
	input,
	button {
		min-height: 2.75rem;
		font-size: 1rem;
	}
	article {
		border: 1px solid var(--color-border-soft);
		border-radius: 0.5rem;
		padding: 0.75rem;
		margin: 0.75rem 0;
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		align-items: center;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
		gap: 0.25rem 1rem;
	}
	dt,
	.reason {
		color: var(--color-muted);
	}
	.reason {
		margin: 0 0 0.75rem;
		max-width: 60ch;
	}
	.help {
		max-width: 60ch;
		font-weight: 600;
	}
	dd {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
		font-variant-numeric: tabular-nums;
	}
</style>
