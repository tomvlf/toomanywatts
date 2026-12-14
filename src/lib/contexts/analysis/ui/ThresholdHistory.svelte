<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ID, Result } from '$lib/shared-kernel/types';
	import { getSport, SPORTS, defaultSport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type {
		EstimatedFtpInput,
		EstimatedFtpOutcome,
		EstimatedPaceInput,
		EstimatedPaceOutcome,
		FtpSuggestion,
		PaceEstimates,
		ThresholdEntry,
		ThresholdEntryInput
	} from '../application/dto';
	import PaceEstimate from './PaceEstimate.svelte';

	let {
		today,
		history,
		record,
		remove,
		suggest,
		recordEstimates,
		estimatePace,
		recordPace
	}: {
		/** UTC `YYYY-MM-DD`; the latest allowed start date. */
		today: string;
		history: (sport: SportId) => Promise<Result<ThresholdEntry[]>>;
		record: (input: ThresholdEntryInput) => Promise<Result<ThresholdEntry>>;
		remove: (id: ID) => Promise<Result<void>>;
		/** Proposed FTP entries before the first typed FTP; absent hides the estimate tool. */
		suggest?: (sport: SportId) => Promise<Result<FtpSuggestion[]>>;
		recordEstimates?: (input: {
			sport: SportId;
			estimates: readonly EstimatedFtpInput[];
		}) => Promise<Result<EstimatedFtpOutcome>>;
		/** Threshold pace estimates from runs; absent hides the pace estimate tool. */
		estimatePace?: (sport: SportId) => Promise<Result<PaceEstimates>>;
		recordPace?: (input: EstimatedPaceInput) => Promise<Result<EstimatedPaceOutcome>>;
	} = $props();

	let sport = $state<SportId>(defaultSport);
	let descriptor = $derived(getSport(sport));
	let pace = $derived(descriptor.ok && descriptor.value.unit === 'pace');
	let usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));
	let label = $derived(descriptor.ok ? descriptor.value.label : sport);

	let from = $state((() => today)());
	let primary = $state('');
	let hr = $state('');
	let entries = $state.raw<ThresholdEntry[] | null>(null);
	let loadError = $state('');
	let busy = $state(false);
	let confirming = $state<ID | null>(null);
	let errorMessage = $state('');
	let successMessage = $state('');
	/** Null before the athlete asks; the proposals are only shown, never saved unasked. */
	let suggestions = $state.raw<FtpSuggestion[] | null>(null);
	let suggesting = $state(false);

	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);

	async function load(id: SportId) {
		loadError = '';
		const result = await history(id);
		if (id !== sport) return;
		if (result.ok) entries = result.value;
		else {
			entries = null;
			loadError = `Couldn’t read your thresholds. ${result.error}`;
		}
	}

	// A new sport starts with an empty form: watts are never reinterpreted as pace.
	$effect(() => {
		const id = sport;
		primary = hr = '';
		confirming = null;
		errorMessage = successMessage = '';
		entries = null;
		suggestions = null;
		void load(id);
	});

	/** Parse the form; blank stays null and anything unreadable is reported, never guessed. */
	function parse(): Result<ThresholdEntryInput> {
		let value: number | null = null;
		const text = primary.trim();
		if (text) {
			if (pace) {
				const parts = /^(\d+):([0-5]\d)$/.exec(text);
				if (!parts) return { ok: false, error: 'Enter threshold pace as m:ss, for example 4:30.' };
				value = Number(parts[1]) * 60 + Number(parts[2]);
			} else {
				value = Number(text);
				if (!Number.isFinite(value)) return { ok: false, error: 'Enter FTP in whole watts.' };
			}
		}
		const heart = hr.trim() ? Number(hr) : null;
		if (heart !== null && !Number.isFinite(heart))
			return { ok: false, error: 'Enter threshold heart rate in bpm.' };
		return {
			ok: true,
			value: {
				sport,
				effectiveFrom: from,
				ftp: pace ? null : value,
				paceSeconds: pace ? value : null,
				hr: usesHr ? heart : null
			}
		};
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		errorMessage = successMessage = '';
		const input = parse();
		if (!input.ok) {
			errorMessage = input.error;
			return;
		}
		busy = true;
		const result = await record(input.value);
		busy = false;
		if (!result.ok) {
			errorMessage = `Couldn’t save the thresholds. ${result.error}`;
			return;
		}
		primary = hr = '';
		successMessage = `Saved ${label} thresholds from ${isoDate(result.value.effectiveFrom)}.`;
		await load(sport);
	}

	async function confirmRemove(entry: ThresholdEntry) {
		if (busy) return;
		busy = true;
		errorMessage = successMessage = '';
		const result = await remove(entry.id);
		busy = false;
		confirming = null;
		if (!result.ok) {
			errorMessage = `Couldn’t remove the entry. ${result.error}`;
			return;
		}
		successMessage = `Removed the ${label} thresholds from ${isoDate(entry.effectiveFrom)}.`;
		await load(sport);
	}

	async function findEstimates() {
		if (!suggest || busy) return;
		const id = sport;
		errorMessage = successMessage = '';
		suggesting = true;
		const result = await suggest(id);
		suggesting = false;
		if (id !== sport) return;
		if (result.ok) suggestions = result.value;
		else errorMessage = `Couldn’t estimate FTP from your rides. ${result.error}`;
	}

	async function addEstimates() {
		if (!recordEstimates || !suggestions?.length || busy) return;
		busy = true;
		errorMessage = successMessage = '';
		const list = suggestions;
		const result = await recordEstimates({
			sport,
			estimates: list.map(({ effectiveFrom, ftp }) => ({ effectiveFrom, ftp }))
		});
		busy = false;
		if (!result.ok) {
			errorMessage = `Couldn’t save the estimates. ${result.error}`;
			await load(sport);
			return;
		}
		suggestions = null;
		const { saved, kept } = result.value;
		successMessage =
			`Added ${saved} estimated FTP ${saved === 1 ? 'entry' : 'entries'} from ${isoDate(list[0].effectiveFrom)}.` +
			(kept ? ` Kept ${kept} typed FTP ${kept === 1 ? 'value' : 'values'}.` : '') +
			' Load for those activities is recalculated in the background.';
		await load(sport);
	}

	const show = (value: number | null, unit: string) => (value === null ? '--' : `${value} ${unit}`);
</script>

<section class="thresholds" aria-labelledby="thresholds-heading">
	<h2 id="thresholds-heading">Training thresholds</h2>
	<p>
		Training load and zone minutes use the thresholds in effect on each activity’s date. An activity
		older than your first entry gets no load score. A blank value keeps the one from the previous
		entry. Stored on this device only.
	</p>
	<label class="field">
		<span>Sport</span>
		<select bind:value={sport} disabled={busy}>
			{#each Object.values(SPORTS) as option (option.id)}
				<option value={option.id}>{option.label}</option>
			{/each}
		</select>
	</label>

	{#if loadError}
		<p role="alert">{loadError}</p>
	{:else if entries === null}
		<p role="status">Reading thresholds...</p>
	{:else if !entries.length}
		<p role="status">No {label} thresholds yet. {label} activities get no load score.</p>
	{:else}
		<table>
			<caption>{label} thresholds, newest first</caption>
			<thead>
				<tr>
					<th scope="col">From</th>
					<th scope="col">{pace ? 'Threshold pace' : 'FTP'}</th>
					{#if usesHr}<th scope="col">Threshold HR</th>{/if}
					<th scope="col"><span class="visually-hidden">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each entries as entry (entry.id)}
					{@const date = isoDate(entry.effectiveFrom)}
					<tr>
						<th scope="row">{date}</th>
						<td>
							{pace ? formatPace(entry.paceSeconds) : show(entry.ftp, 'W')}
							{#if pace ? entry.paceOrigin === 'estimate' && entry.paceSeconds !== null : entry.ftpOrigin === 'estimate' && entry.ftp !== null}
								<span class="origin">(estimated)</span>
							{/if}
						</td>
						{#if usesHr}<td>{show(entry.hr, 'bpm')}</td>{/if}
						<td class="row-actions">
							{#if confirming === entry.id}
								<button type="button" disabled={busy} onclick={() => confirmRemove(entry)}>
									Remove {date}
								</button>
								<button type="button" class="secondary" onclick={() => (confirming = null)}>
									Keep
								</button>
							{:else}
								<button
									type="button"
									class="secondary"
									disabled={busy}
									aria-label={`Remove thresholds from ${date}`}
									onclick={() => (confirming = entry.id)}
								>
									Remove
								</button>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}

	{#if suggest && recordEstimates && !pace && entries !== null}
		<div class="estimates">
			<h3>Estimate earlier FTP from your rides</h3>
			<p>
				For the time before your first FTP entry, each month gets 95% of your best 20-minute power
				in the 90 days up to the end of that month (Allen and Coggan). It is an estimate from
				riding, not a test, and a month within 2% of the previous one adds no entry. Nothing is
				saved until you add the estimates.
			</p>
			{#if suggestions === null}
				<button
					type="button"
					class="secondary"
					disabled={busy || suggesting}
					onclick={findEstimates}
				>
					{suggesting ? 'Reading rides...' : 'Find estimates'}
				</button>
			{:else if !suggestions.length}
				<p role="status">
					No estimates: no {label} activity before your first FTP entry has 20 minutes of power.
				</p>
			{:else}
				<table>
					<caption>Estimated {label} FTP, oldest first</caption>
					<thead>
						<tr>
							<th scope="col">From</th>
							<th scope="col">Estimated FTP</th>
							<th scope="col">Best 20 min</th>
						</tr>
					</thead>
					<tbody>
						{#each suggestions as suggestion (suggestion.effectiveFrom)}
							<tr>
								<th scope="row">{isoDate(suggestion.effectiveFrom)}</th>
								<td>{suggestion.ftp} W</td>
								<td>{Math.round(suggestion.basis.watts)} W on {isoDate(suggestion.basis.at)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<div class="row-actions">
					<button type="button" disabled={busy} onclick={addEstimates}>
						{busy
							? 'Saving...'
							: `Add ${suggestions.length} ${suggestions.length === 1 ? 'estimate' : 'estimates'}`}
					</button>
					<button
						type="button"
						class="secondary"
						disabled={busy}
						onclick={() => (suggestions = null)}
					>
						Discard
					</button>
				</div>
			{/if}
		</div>
	{/if}

	{#if estimatePace && recordPace && pace && entries !== null}
		{#key sport}
			<PaceEstimate
				{sport}
				{label}
				estimate={estimatePace}
				record={recordPace}
				saved={() => load(sport)}
			/>
		{/key}
	{/if}

	<form onsubmit={submit}>
		<h3>Add thresholds</h3>
		<div class="training-fields">
			<label>
				From
				<input type="date" max={today} required bind:value={from} />
			</label>
			<label>
				{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}
				<input
					bind:value={primary}
					inputmode={pace ? 'text' : 'numeric'}
					placeholder={pace ? 'm:ss' : 'Watts'}
				/>
			</label>
			{#if usesHr}
				<label>
					Threshold heart rate (bpm)
					<input bind:value={hr} inputmode="numeric" placeholder="bpm" />
				</label>
			{/if}
		</div>
		<p class="hint">Saving the same date again replaces that entry.</p>
		<button type="submit" disabled={busy || !from}>{busy ? 'Saving...' : 'Save thresholds'}</button>
	</form>
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
	{#if successMessage}<p class="feedback" role="status" aria-live="polite">{successMessage}</p>{/if}
</section>

<style>
	.thresholds {
		margin-top: 2rem;
		padding-block: 1.25rem;
		border-block: 1px solid var(--color-rule);
	}
	.thresholds h2 {
		font-size: clamp(1.25rem, 3.5vw, 1.65rem);
	}
	.thresholds h3 {
		font-size: 1.1rem;
		margin-top: 1.5rem;
	}
	.field {
		display: grid;
		gap: 0.3rem;
		max-width: 16rem;
		font-weight: 650;
	}
	.field select {
		min-height: 48px;
	}
	input {
		min-height: 48px;
	}
	table {
		border-collapse: collapse;
		margin-top: 1rem;
		font-variant-numeric: tabular-nums;
	}
	caption {
		text-align: start;
		font-weight: 650;
		padding-bottom: 0.5rem;
	}
	th,
	td {
		text-align: start;
		padding: 0.5rem 1rem 0.5rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.row-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	button {
		min-height: 48px;
		padding: 0.65rem 1rem;
	}
	.secondary {
		background: var(--color-surface);
		color: var(--action);
		border-color: var(--action);
	}
	.hint {
		font-size: 0.95rem;
	}
	.origin {
		font-size: 0.95rem;
	}
	.estimates .row-actions {
		margin-top: 1rem;
	}
	.feedback {
		font-weight: 600;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	:focus-visible {
		outline: 3px solid var(--action);
		outline-offset: 3px;
	}
</style>
