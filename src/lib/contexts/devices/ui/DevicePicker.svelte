<script lang="ts">
	import { onMount } from 'svelte';
	import { devices } from '$lib/composition';
	import { reading } from '$lib/shared-kernel/units';
	import type { ConnectionDto, ControlMode, Protocol, SavedDevice } from '../application/dto';
	import ConnectionBadge from './ConnectionBadge.svelte';

	const names: Record<Protocol, string> = {
		simulator: 'Simulator (no hardware)',
		ftms: 'Smart trainer (FTMS)',
		wcps: 'Wahoo KICKR',
		'fec-ble': 'Tacx / FE-C over Bluetooth',
		'ant-fec': 'ANT+ USB dongle',
		hrs: 'Heart rate strap',
		cscs: 'Speed / cadence sensor',
		cps: 'Power meter'
	};
	const units: Record<ControlMode, string> = { erg: 'W', resistance: '%', slope: '%' };
	let protocols = $state<Protocol[]>([]);
	let rows = $state<ConnectionDto[]>([]);
	let saved = $state<SavedDevice[]>([]);
	let chosen = $state<Protocol>('simulator');
	let mode = $state<ControlMode>('erg');
	let value = $state(200);
	let message = $state('');
	let busy = $state(false);

	onMount(() => {
		let stop = () => {};
		void devices().then(async (app) => {
			protocols = app.protocols;
			stop = app.status.subscribe((next) => (rows = next));
			saved = await app.status.saved();
		});
		return () => stop();
	});
	async function run(task: () => Promise<{ ok: boolean; error?: string }>, done = '') {
		busy = true;
		message = '';
		const result = await task();
		message = result.ok ? done : (result.error ?? 'Failed.');
		busy = false;
	}
	const connect = () =>
		run(async () => {
			const app = await devices();
			const found = await app.scan(chosen);
			if (!found.ok) return found;
			const result = await app.connect(chosen, found.value[0].id);
			saved = await app.status.saved();
			return result;
		});
	const disconnect = (protocol: Protocol) =>
		run(async () => (await devices()).disconnect(protocol), 'Disconnected.');
	const apply = () =>
		run(async () => (await devices()).setMode(mode, value), `Sent ${value} ${units[mode]}.`);
	async function forget(id: string) {
		const app = await devices();
		await app.forget(id);
		saved = await app.status.saved();
	}
	const trainer = $derived(
		rows.find((row) => row.state === 'connected' && row.capabilities?.[mode])
	);
</script>

<section aria-labelledby="devices-title">
	<h2 id="devices-title">Devices</h2>
	<p>Bluetooth opens your browser's device picker. Nothing connects without your choice.</p>
	<div class="row">
		<label>
			Device type
			<select bind:value={chosen}>
				{#each protocols as protocol (protocol)}<option value={protocol}>
						{names[protocol]}
					</option>{/each}
			</select>
		</label>
		<button onclick={connect} disabled={busy}>Connect</button>
	</div>

	{#each rows.filter((row) => row.state !== 'disconnected' || row.error) as row (row.protocol)}
		<article aria-label={row.device?.name ?? names[row.protocol]}>
			<header>
				<strong>{row.device?.name ?? names[row.protocol]}</strong>
				<ConnectionBadge {row} />
			</header>
			{#if row.error}<p role="alert">{row.error}</p>{/if}
			<dl>
				<dt>Power</dt>
				<dd data-metric="power">{reading(row.sample?.power ?? null, 'W')}</dd>
				<dt>Cadence</dt>
				<dd data-metric="cadence">{reading(row.sample?.cadence ?? null, 'rpm')}</dd>
				<dt>Heart rate</dt>
				<dd data-metric="hr">{reading(row.sample?.hr ?? null, 'bpm')}</dd>
				<dt>Speed</dt>
				<dd data-metric="speed">{reading(row.sample?.speed ?? null, 'km/h')}</dd>
			</dl>
			{#if row.state !== 'disconnected'}
				<button onclick={() => disconnect(row.protocol)} disabled={busy}>Disconnect</button>
			{/if}
		</article>
	{/each}

	{#if rows.some((row) => row.state === 'connected' && row.device?.kind === 'trainer')}
		<div class="row">
			<label>
				Trainer mode
				<select bind:value={mode}>
					<option value="erg">ERG (W)</option>
					<option value="resistance">Resistance (%)</option>
					<option value="slope">Slope (%)</option>
				</select>
			</label>
			<label>Target <input type="number" bind:value step={mode === 'erg' ? 5 : 0.5} /></label>
			<button onclick={apply} disabled={busy || !trainer}>Apply</button>
		</div>
		{#if !trainer}<p>The connected trainer does not support this mode.</p>{/if}
	{/if}
	<p role="status">{message}</p>

	{#if saved.length}
		<h3>Known devices</h3>
		<ul>
			{#each saved as device (device.id)}
				<li>
					{device.name} <small>{names[device.protocol]}</small>
					<button onclick={() => forget(device.id)}>Forget</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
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
		border: 1px solid #cad6e6;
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
	dt {
		color: #435977;
	}
	dd {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
		font-variant-numeric: tabular-nums;
	}
</style>
