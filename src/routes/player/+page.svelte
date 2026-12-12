<script lang="ts">
	import { onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatPace, reading } from '$lib/shared-kernel/units';
	import { defaultSport, getSport, type IndoorControl } from '$lib/shared-kernel/sports';
	import SportPicker from '$lib/contexts/app-shell/ui/SportPicker.svelte';
	import type { Cockpit, LiveReading } from '$lib/activity';
	import { selectedSport } from '$lib/composition';

	let sport = $state(defaultSport);
	let selected = $derived(getSport(sport));
	let mode = $state<'indoor' | 'outdoor'>('indoor');
	let simulate = $state(false);
	let threshold = $state('');
	let hr = $state<number>();
	let command = $state<IndoorControl>();
	let target = $state<number>();
	// Only the latest snapshot is reactive. The recorder keeps the growing sample and GPS buffers.
	let live = $state.raw<LiveReading>({ seconds: 0, paused: false, fixes: 0 });
	let active = $state.raw<Cockpit>();
	// A stopped recorder is retained for save retries, but must no longer accept control changes.
	let busy = $state(false),
		stopped = $state(false),
		error = $state(''),
		status = $state('');
	let disposed = false;
	// Thresholds and commands belong to one sport. Never reinterpret watts as pace on selection.
	$effect(() => {
		if (selected.ok) {
			threshold = '';
			hr = command = target = undefined;
		}
	});
	const labels = {
		erg: 'ERG (W)',
		resistance: 'Resistance (%)',
		slope: 'Slope (%)',
		speed: 'Speed (km/h)',
		incline: 'Incline (%)'
	};
	// A pending start can outlive navigation. Also check disposed after acquiring resources.
	onDestroy(() => {
		disposed = true;
		active?.stop();
	});

	/**
	 * Validate optional calibration before starting any device or GPS work. Load the
	 * capture module only on submit, keeping permission requests behind a deliberate action.
	 */
	async function start(event: SubmitEvent) {
		event.preventDefault();
		if (!selected.ok || busy) return;
		error = status = '';
		const pace = selected.value.unit === 'pace';
		const parts = /^(\d+):([0-5]\d)$/.exec(threshold);
		const value = pace
			? parts
				? Number(parts[1]) * 60 + Number(parts[2])
				: NaN
			: Number(threshold);
		if (threshold && (!Number.isFinite(value) || value <= 0)) {
			error = pace ? 'Enter a positive pace as m:ss.' : 'Enter a positive FTP in watts.';
			return;
		}
		busy = true;
		try {
			const { beginActivity } = await import('$lib/activity');
			if (disposed) return;
			const result = await beginActivity(
				sport,
				mode,
				simulate,
				{
					// Omit blank thresholds: the load chain can fall back, but must never infer them.
					...(threshold && (pace ? { paceSeconds: value } : { ftp: value })),
					...(hr !== undefined && { hr })
				},
				(next) => (live = next),
				(message) => (error = message)
			);
			if (!result.ok) error = result.error;
			else if (disposed) result.value.stop();
			else active = result.value;
		} catch (reason) {
			error = `Cannot start: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** Stop once, retain unsaved data on failure, and open the recording only after commit. */
	async function save() {
		if (!active || busy) return;
		busy = stopped = true;
		error = status = '';
		try {
			const saved = await active.save();
			if (!saved.ok) error = saved.error;
			else if (!disposed) {
				selectedSport.id = sport;
				await goto(resolve('/activity/[id]', { id: saved.value }));
			}
		} catch (reason) {
			error = `Cannot open saved activity: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
	/** Report command acceptance, not attainment: actual measured output still comes from sensors. */
	async function apply() {
		if (!active || !command || target === undefined || busy) return;
		busy = true;
		error = status = '';
		try {
			const result = await active.control(command, target);
			if (!result.ok) error = result.error;
			else status = `Accepted: ${labels[command]} ${target}`;
		} catch (reason) {
			error = `Control failed: ${String(reason)}`;
		} finally {
			busy = false;
		}
	}
</script>

{#if selected.ok}
	{@const descriptor = selected.value}
	{@const pace = descriptor.unit === 'pace'}
	<h1>{descriptor.label} cockpit</h1>
	{#if !active}
		<form onsubmit={start}>
			<fieldset disabled={busy}>
				<div class="training-fields">
					<SportPicker bind:value={sport} />
					<label>
						Location
						<select bind:value={mode}>
							<option value="indoor">Indoor</option>
							{#if descriptor.outdoorSensors.includes('gps')}<option value="outdoor">
									Outdoor GPS
								</option>{/if}
						</select>
					</label>
					<label>
						Sensor source
						<select bind:value={simulate}>
							<option value={false}>Connected devices</option>
							<option value={true}>Simulator</option>
						</select>
					</label>
				</div>
				{#if simulate}
					<p>Simulated readings will be saved as a simulated activity.</p>
				{:else}
					<a href={resolve('/settings')}>
						Connect {pace ? 'a footpod or treadmill' : 'a trainer or sensor'}
					</a>
				{/if}
				<h2>Optional load thresholds</h2>
				<p>Use measured values for this sport. Leave unknown thresholds blank.</p>
				<div class="training-fields">
					<label>
						{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}
						<input bind:value={threshold} placeholder={pace ? 'm:ss' : 'Watts'} />
					</label>
					<label>Threshold heart rate (bpm)<input type="number" min="1" bind:value={hr} /></label>
				</div>
				{#if mode === 'outdoor'}<p>
						Starting requests location access and stores the track on this device.
					</p>{/if}
				<button>{mode === 'outdoor' ? 'Start with GPS' : 'Start session'}</button>
			</fieldset>
		</form>
	{:else}
		<p role="status">
			{simulate ? 'Simulator / ' : ''}{stopped
				? 'Stopped'
				: live.paused
					? 'Auto-paused'
					: 'Recording'} / {live.seconds} s{mode === 'outdoor' ? ` / ${live.fixes} GPS fixes` : ''}
		</p>
		{#if mode === 'indoor' && descriptor.indoorControl.length && !stopped}
			<div class="training-fields">
				<label>
					Control
					<select bind:value={command} onchange={() => (target = undefined)}>
						<option value={undefined}>Select control</option>
						{#each descriptor.indoorControl as key (key)}<option value={key}>
								{labels[key]}
							</option>{/each}
					</select>
				</label>
				<label>Target<input type="number" step="any" bind:value={target} /></label>
				<button disabled={busy || !command || target === undefined} onclick={apply}>
					Apply target
				</button>
			</div>
			{#if status}<p role="status">{status}</p>{/if}
		{/if}
	{/if}
	<dl class="training-stats">
		{#if pace}
			<div>
				<dt>Pace</dt>
				<dd>{formatPace(live.sample?.speedMps ? 1000 / live.sample.speedMps : null)}</dd>
			</div>
		{:else}
			<div>
				<dt>Power</dt>
				<dd>{reading(live.sample?.power ?? null, 'W')}</dd>
			</div>
		{/if}
		<div>
			<dt>Cadence</dt>
			<dd>{reading(live.sample?.cadence ?? null, pace ? 'spm' : 'rpm')}</dd>
		</div>
		<div>
			<dt>Heart rate</dt>
			<dd>{reading(live.sample?.hr ?? null, 'bpm')}</dd>
		</div>
	</dl>
	{#if active}
		<div class="training-fields">
			<button
				disabled={busy || !live.seconds || (mode === 'outdoor' && !live.fixes)}
				onclick={save}
			>
				{stopped ? 'Retry save' : 'Finish and save'}
			</button>
			<button
				class="cancel"
				disabled={busy}
				onclick={() => {
					// Discard releases resources without passing the buffers to the save pipeline.
					active?.stop();
					active = undefined;
					stopped = false;
					error = status = '';
					live = { seconds: 0, paused: false, fixes: 0 };
				}}
			>
				Discard session
			</button>
		</div>
	{/if}
{:else}<p role="alert">{selected.error}</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
	fieldset {
		border: 0;
		min-width: 0;
		padding: 0;
		margin: 0;
	}
	h2 {
		margin-top: 1.5rem;
	}
	.cancel {
		background: white;
		color: var(--action);
		border-color: currentColor;
	}
	.training-stats div:first-child {
		color: var(--action);
		min-width: 30%;
	}
	.training-stats div:first-child dd {
		font-size: clamp(2rem, 6vw, 3.25rem);
		line-height: 1.2;
	}
</style>
