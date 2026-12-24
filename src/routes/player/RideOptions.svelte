<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { devices } from '$lib/composition';
	import type { IndoorControl } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import type { ConnectionDto, Protocol } from '$lib/contexts/devices/application/dto';
	import ConnectAnyButton from '$lib/contexts/devices/ui/ConnectAnyButton.svelte';
	import GpxRouteImport from '$lib/contexts/outdoor/ui/GpxRouteImport.svelte';
	import { CONTROL_LABELS } from '$lib/contexts/riding/ui/cockpit';
	import { paceText } from '$lib/contexts/riding/ui/record/live-view';
	import type { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
	import { chooseCountdownBeep, chooseKeepScreenOn } from '$lib/contexts/riding/module';
	import Icon from '$lib/contexts/riding/ui/record/Icon.svelte';
	import type { StartChoices } from './start-choices.svelte';
	import type { CourseOption } from './shelf';

	/**
	 * The sensors and options sheet: one modal dialog, opened from the start shelf and from the
	 * pause panel. Escape and the backdrop close it and focus returns to the button that opened
	 * it. On the start screen (no active session) it holds the simulator switch, the course,
	 * virtual shifting, sound and screen, and the threshold fields; a start refused over one of
	 * those fields opens the sheet with the message at that field. In the pause panel it holds
	 * the connected devices, the ERG switch with any refusal shown, and the free ride's control
	 * and target.
	 */
	let {
		session,
		controls,
		open = $bindable(false),
		choices = null,
		pace = false,
		simulatorOffered = false,
		courseOffered = false,
		shiftingOffered = false,
		courses = [],
		refusal = null,
		importRoute = null,
		onimported = null
	}: {
		session: RideSession;
		/** The sport's trainer controls, for the free ride's control and target row. */
		controls: readonly IndoorControl[];
		open?: boolean;
		/** The start screen's choices; null during a ride. */
		choices?: StartChoices | null;
		/** The chosen sport reads pace, not watts, so the threshold field is a pace. */
		pace?: boolean;
		/** The simulator switch hides for a planned session, which cannot be simulated. */
		simulatorOffered?: boolean;
		/** A course can be chosen: indoor, on a trainer that takes a slope. */
		courseOffered?: boolean;
		/** Virtual shifting can be chosen: a trainer that takes an ERG target. */
		shiftingOffered?: boolean;
		courses?: readonly CourseOption[];
		/** Why the last start was refused, and the field it belongs to. */
		refusal?: { field: 'threshold' | 'course' | 'weight'; message: string } | null;
		importRoute?: ((xml: string) => Promise<Result<{ id: string; name: string | null }>>) | null;
		onimported?: ((route: { id: string; name: string | null }) => void) | null;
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
	/** The start screen's rows show while no ride is active; the pause panel's during one. */
	const starting = $derived(!session.active);
	/** The control and target row belongs to a free indoor ride without gears. */
	let manual = $derived(
		session.mode === 'indoor' &&
			controls.length > 0 &&
			!session.workout &&
			!session.course &&
			!session.shifting
	);
	/** The course the shelf rides: the chosen one, else the first listed. */
	const courseValue = $derived(
		(choices?.courseChoice ||
			(courses.length ? `${courses[0].source.kind}:${courses[0].source.id}` : '')) ??
			''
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
		// erg() publishes the new snapshot synchronously; the intended next state is captured
		// here, because re-reading view.erg after the call would already show the new value.
		const next = !view.erg;
		const result = workout.erg(next);
		if (!result.ok) ergError = result.error;
		else if (next) session.status = '';
		else session.manualResistance();
	}

	/** A remembered checkbox: a storage failure is said, and the checkbox still works. */
	function remember(save: (on: boolean) => Result<void>, on: boolean) {
		const saved = save(on);
		if (!saved.ok) session.error = saved.error;
	}

	/** The thresholds the ride on screen started with. */
	const ridden = $derived(session.thresholds);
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
	{#if starting && choices}
		{#if simulatorOffered}
			<label class="row">
				<span>Simulator</span>
				<input type="checkbox" bind:checked={choices.simulate} />
			</label>
		{/if}
		{#if courseOffered}
			{#if courses.length}
				<div class="row">
					<label for="options-course">Course</label>
					<select
						id="options-course"
						value={courseValue}
						onchange={(event) => (choices.courseChoice = event.currentTarget.value)}
					>
						{#each courses as course (course.source.kind + course.source.id)}
							<option value={`${course.source.kind}:${course.source.id}`}>
								{course.name}{course.lengthM === null
									? ''
									: ` · ${(course.lengthM / 1000).toFixed(1)} km`}
							</option>
						{/each}
					</select>
				</div>
			{/if}
			{#if importRoute}
				<div class="row connect">
					<GpxRouteImport {importRoute} onimported={onimported ?? undefined} />
				</div>
			{/if}
			{#if refusal?.field === 'course'}
				<p class="row message" role="alert">{refusal.message}</p>
			{/if}
		{/if}
		{#if shiftingOffered}
			<label class="row">
				<span>Virtual shifting</span>
				<input
					type="checkbox"
					bind:checked={choices.shiftingOn}
					onchange={() => void choices.checkWeight()}
				/>
			</label>
			{#if choices.shiftingOn && choices.weightNeeded}
				<div class="row">
					<label for="options-weight">Body weight (kg)</label>
					<input
						id="options-weight"
						type="text"
						inputmode="decimal"
						autocomplete="off"
						bind:value={choices.bodyWeight}
					/>
				</div>
			{/if}
			{#if refusal?.field === 'weight'}
				<p class="row message" role="alert">{refusal.message}</p>
			{/if}
		{/if}
		<label class="row">
			<span>Sound cues</span>
			<input
				type="checkbox"
				bind:checked={choices.beep}
				onchange={() => remember(chooseCountdownBeep(), choices.beep)}
			/>
		</label>
		<label class="row">
			<span>Keep screen on</span>
			<input
				type="checkbox"
				bind:checked={choices.keepAwake}
				onchange={() => remember(chooseKeepScreenOn(), choices.keepAwake)}
			/>
		</label>
		<div class="row">
			<label for="options-threshold">{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}</label>
			<input
				id="options-threshold"
				type="text"
				inputmode="decimal"
				autocomplete="off"
				bind:value={choices.threshold}
				placeholder={pace ? 'm:ss' : 'Watts'}
			/>
		</div>
		<div class="row">
			<label for="options-hr">Threshold heart rate (bpm)</label>
			<input id="options-hr" type="number" min="1" bind:value={choices.hr} />
		</div>
		{#if refusal?.field === 'threshold'}
			<p class="row message" role="alert">{refusal.message}</p>
		{/if}
	{:else}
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
			{#if pace}
				<span>Threshold pace</span>
				<b>{ridden?.paceSeconds ? paceText(ridden.paceSeconds) : '--'}</b>
			{:else}
				<span>FTP</span>
				<b>{session.ftp === null ? '--' : `${session.ftp} W`}</b>
			{/if}
		</div>
	{/if}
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
	/* The route import: its label above, the browser's file button as a pill. */
	.connect :global(input[type='file']) {
		width: 100%;
		min-height: 3rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-record-muted);
		font: inherit;
		font-size: 1rem;
	}
	.connect :global(input[type='file']::file-selector-button) {
		min-height: 3rem;
		margin: 0 0.75rem 0 0;
		padding: 0 1.25rem;
		border: 0;
		border-radius: 1.5rem;
		background: var(--color-record-soft);
		color: var(--color-record-ink);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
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
	input[type='checkbox'] {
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
	input[type='checkbox']::after {
		content: '';
		position: absolute;
		inset: 0.25rem auto auto 0.25rem;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 0.75rem;
		background: var(--color-record-mark);
		transition: translate 0.15s;
	}
	input[type='checkbox']:checked {
		background: var(--color-record-yes);
	}
	input[type='checkbox']:checked::after {
		translate: 1.5rem 0;
	}
	select,
	input[type='number'],
	input[type='text'] {
		box-sizing: border-box;
		min-width: 0;
		max-width: 60%;
		min-height: 3rem;
		margin: 0;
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
	input[type='text'] {
		width: 8rem;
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
	@media (prefers-reduced-motion: reduce) {
		input[type='checkbox'],
		input[type='checkbox']::after {
			transition: none;
		}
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
