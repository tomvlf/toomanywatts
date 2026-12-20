<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { ID, Result } from '$lib/shared-kernel/types';
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import { onMount, tick } from 'svelte';
	import { bus } from '$lib/composition';
	import type {
		EstimatedPaceInput,
		EstimatedPaceOutcome,
		EstimatedHrInput,
		EstimatedHrOutcome,
		HrEstimates,
		PaceEstimates,
		ThresholdEntry,
		ThresholdEntryInput,
		ThresholdPreview,
		ThresholdSuggestion,
		SportZones
	} from '../application/dto';
	import PaceEstimate from './PaceEstimate.svelte';
	import HrEstimate from './HrEstimate.svelte';
	import ThresholdHistoryChart from './ThresholdHistoryChart.svelte';

	let {
		sport,
		today,
		history,
		record,
		remove,
		preview,
		estimatePace,
		recordPace,
		estimateHr,
		recordHr
	}: {
		sport: SportId;
		/** UTC `YYYY-MM-DD`; the latest allowed start date. */
		today: string;
		history: (sport: SportId) => Promise<Result<ThresholdEntry[]>>;
		record: (input: ThresholdEntryInput) => Promise<Result<ThresholdEntry>>;
		remove: (id: ID) => Promise<Result<void>>;
		/** What saving would replace, rescore and change in today's zones; nothing is saved. */
		preview: (input: ThresholdEntryInput) => Promise<Result<ThresholdPreview>>;
		/** Threshold pace estimates from runs; absent hides the pace estimate tool. */
		estimatePace?: (sport: SportId) => Promise<Result<PaceEstimates>>;
		recordPace?: (input: EstimatedPaceInput) => Promise<Result<EstimatedPaceOutcome>>;
		/** Threshold heart rate estimates; absent hides the heart rate estimate tool. */
		estimateHr?: (sport: SportId) => Promise<Result<HrEstimates>>;
		recordHr?: (input: EstimatedHrInput) => Promise<Result<EstimatedHrOutcome>>;
	} = $props();

	let descriptor = $derived(getSport(sport));
	let pace = $derived(descriptor.ok && descriptor.value.unit === 'pace');
	let usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));
	let label = $derived(descriptor.ok ? descriptor.value.label : sport);

	let from = $state((() => today)());
	let primary = $state('');
	let hr = $state('');
	let weight = $state('');
	let entries = $state.raw<ThresholdEntry[] | null>(null);
	let loadError = $state('');
	/**
	 * The table and the form fold away under the chart. They open by themselves when there is
	 * nothing to list yet, so a first entry is never hidden, and when a suggestion fills the form.
	 */
	let editing = $state(false);
	$effect(() => {
		if (entries !== null && !entries.length) editing = true;
	});
	let busy = $state(false);
	let confirming = $state<ID | null>(null);
	let errorMessage = $state('');
	let successMessage = $state('');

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
		primary = hr = weight = '';
		confirming = null;
		errorMessage = successMessage = '';
		entries = null;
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
		const kg = weight.trim() ? Number(weight.trim().replace(',', '.')) : null;
		if (kg !== null && !Number.isFinite(kg))
			return { ok: false, error: 'Enter body weight in kg, for example 72.5.' };
		return {
			ok: true,
			value: {
				sport,
				effectiveFrom: from,
				ftp: pace ? null : value,
				paceSeconds: pace ? value : null,
				hr: usesHr ? heart : null,
				weightKg: kg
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
			errorMessage = result.error;
			return;
		}
		primary = hr = weight = '';
		successMessage = `Saved · ${isoDate(result.value.effectiveFrom)}`;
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
			errorMessage = result.error;
			return;
		}
		successMessage = `Removed · ${isoDate(entry.effectiveFrom)}`;
		await load(sport);
	}

	// Estimates written by an import or a ride, or a change elsewhere, show at once.
	onMount(() =>
		bus.on('ThresholdsChanged', (event) => {
			if (event.sport === sport && !busy) void load(sport);
		})
	);

	const show = (value: number | null, unit: string) => (value === null ? '--' : `${value} ${unit}`);
	const showPrimary = (entry: ThresholdEntry) =>
		pace ? formatPace(entry.paceSeconds) : show(entry.ftp, 'W');

	let form = $state<HTMLFormElement>();

	/**
	 * Put a suggestion in the form for review: its date and value, plus the heart rate of
	 * an entry already on that date, so saving does not silently drop it. Called from the
	 * summary's "use" button on Athlete; it unfolds the form section and focuses the value.
	 */
	export function fill(suggestion: ThresholdSuggestion, field: 'primary' | 'hr' = 'primary') {
		errorMessage = successMessage = '';
		from = isoDate(suggestion.effectiveFrom);
		const sameDay = entries?.find((entry) => entry.effectiveFrom === suggestion.effectiveFrom);
		const kept = sameDay?.[pace ? 'paceSeconds' : 'ftp'];
		const shown = (value: number) =>
			pace ? formatPace(value).replace(' min/km', '') : String(value);
		// The other values of that day's entry stay, so saving changes only the suggested one.
		primary = field === 'primary' ? shown(suggestion.value) : kept != null ? shown(kept) : '';
		hr = field === 'hr' ? String(suggestion.value) : sameDay?.hr != null ? String(sameDay.hr) : '';
		weight = sameDay?.weightKg != null ? String(sameDay.weightKg) : '';
		editing = true;
		// A field in a closed section cannot take focus: let the section open first.
		void tick().then(() => {
			form?.scrollIntoView({ block: 'start', behavior: 'auto' });
			form?.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus();
		});
	}

	// Sorting the table never changes the chart, which always runs oldest to newest.
	type SortKey = 'from' | 'primary' | 'hr' | 'weight';
	let sortKey = $state<SortKey>('from');
	let descending = $state(true);
	const sortValue = (entry: ThresholdEntry, key: SortKey) =>
		key === 'from'
			? entry.effectiveFrom
			: key === 'weight'
				? (entry.weightKg ?? null)
				: key === 'hr'
					? entry.hr
					: pace
						? entry.paceSeconds
						: entry.ftp;
	const sorted = $derived.by(() => {
		if (!entries) return [];
		return [...entries].sort((a, b) => {
			const [x, y] = [sortValue(a, sortKey), sortValue(b, sortKey)];
			// Missing values stay at the end in either direction.
			if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
			return descending ? y - x : x - y;
		});
	});
	function sortBy(key: SortKey) {
		if (sortKey === key) descending = !descending;
		else {
			sortKey = key;
			descending = true;
		}
	}
	const ariaSort = (key: SortKey) =>
		sortKey === key ? (descending ? 'descending' : 'ascending') : 'none';

	/** Read without saving whenever the form changes; a stale answer is dropped. */
	let previewed = $state.raw<Result<ThresholdPreview> | null>(null);
	let previewTicket = 0;
	$effect(() => {
		const ticket = ++previewTicket;
		void [sport, from, primary, hr, weight, entries];
		if (!primary.trim() && !hr.trim() && !weight.trim()) {
			previewed = null;
			return;
		}
		const input = parse();
		if (!input.ok) {
			previewed = input;
			return;
		}
		const timer = setTimeout(async () => {
			const result = await preview(input.value);
			if (ticket === previewTicket) previewed = result;
		}, 250);
		return () => clearTimeout(timer);
	});

	/** The first threshold today's zones are drawn from, before and after; null when none. */
	const zoneThreshold = (zones: SportZones) => (pace ? zones.pace : zones.power)?.threshold ?? null;
	const showThreshold = (value: number | null) =>
		value === null ? '--' : pace ? formatPace(value) : `${value} W`;
	const activities = (count: number) =>
		`${count} ${label} ${count === 1 ? 'activity' : 'activities'}`;
</script>

<section class="thresholds" aria-labelledby="thresholds-heading">
	<h2 id="thresholds-heading">Training thresholds</h2>

	{#if loadError}
		<p role="alert">{loadError}</p>
	{:else if entries === null}
		<p role="status">Loading…</p>
	{:else if !entries.length}
		<p role="status">No thresholds.</p>
	{:else}
		<ThresholdHistoryChart {entries} {pace} {label} today={Date.parse(`${today}T00:00:00Z`)} />
	{/if}

	<details class="edit" bind:open={editing}>
		<summary>
			{entries?.length ? `History (${entries.length})` : 'Add'}
		</summary>
		{#if entries?.length}
			<table>
				<caption>
					{label} thresholds{sortKey === 'from'
						? descending
							? ', newest first'
							: ', oldest first'
						: ''}
				</caption>
				<thead>
					<tr>
						<th scope="col" aria-sort={ariaSort('from')}>
							<button type="button" class="sort" onclick={() => sortBy('from')}>From</button>
						</th>
						<th scope="col" aria-sort={ariaSort('primary')}>
							<button type="button" class="sort" onclick={() => sortBy('primary')}>
								{pace ? 'Threshold pace' : 'FTP'}
							</button>
						</th>
						{#if usesHr}
							<th scope="col" aria-sort={ariaSort('hr')}>
								<button type="button" class="sort" onclick={() => sortBy('hr')}>
									Threshold HR
								</button>
							</th>
						{/if}
						<th scope="col" aria-sort={ariaSort('weight')}>
							<button type="button" class="sort" onclick={() => sortBy('weight')}>
								Body weight
							</button>
						</th>
						<th scope="col"><span class="visually-hidden">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each sorted as entry (entry.id)}
						{@const date = isoDate(entry.effectiveFrom)}
						<tr>
							<th scope="row">{date}</th>
							<td>
								{showPrimary(entry)}
								{#if pace ? entry.paceOrigin === 'estimate' && entry.paceSeconds !== null : entry.ftpOrigin === 'estimate' && entry.ftp !== null}
									<span class="origin">(estimated)</span>
								{/if}
							</td>
							{#if usesHr}
								<td>
									{show(entry.hr, 'bpm')}
									{#if entry.hrOrigin === 'estimate' && entry.hr !== null}
										<span class="origin">(estimated)</span>
									{/if}
								</td>
							{/if}
							<td>{show(entry.weightKg ?? null, 'kg')}</td>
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

		{#if estimateHr && recordHr && usesHr && entries !== null}
			{#key sport}
				<HrEstimate
					{sport}
					{label}
					estimate={estimateHr}
					record={recordHr}
					saved={() => load(sport)}
				/>
			{/key}
		{/if}

		<form bind:this={form} onsubmit={submit}>
			<h3>Add thresholds</h3>
			<div class="training-fields">
				<label>
					From
					<input type="date" max={today} required bind:value={from} />
				</label>
				<label>
					{pace ? 'Threshold pace (m:ss/km)' : 'FTP (W)'}
					<input
						name="primary"
						bind:value={primary}
						inputmode={pace ? 'text' : 'numeric'}
						placeholder={pace ? 'm:ss' : 'Watts'}
					/>
				</label>
				{#if usesHr}
					<label>
						Threshold heart rate (bpm)
						<input name="hr" bind:value={hr} inputmode="numeric" placeholder="bpm" />
					</label>
				{/if}
				<label>
					Body weight (kg)
					<input bind:value={weight} inputmode="decimal" placeholder="kg" />
				</label>
			</div>
			{#if previewed}
				<div class="preview" aria-live="polite">
					{#if !previewed.ok}
						<p>{previewed.error}</p>
					{:else}
						{@const view = previewed.value}
						{@const before = zoneThreshold(view.before)}
						{@const after = zoneThreshold(view.after)}

						<ul>
							{#if view.replaces}
								<li>
									Replaces {isoDate(view.replaces.effectiveFrom)}
									({showPrimary(view.replaces)}{usesHr ? `, ${show(view.replaces.hr, 'bpm')}` : ''})
									{#if usesHr && view.replaces.hr !== null && !hr.trim()}
										<strong>· drops {view.replaces.hr} bpm</strong>
									{/if}
									{#if view.replaces.weightKg != null && !weight.trim()}
										<strong>· drops {view.replaces.weightKg} kg</strong>
									{/if}
								</li>
							{/if}
							<li>
								{view.nextFrom === null ? `${from} →` : `${from} → ${isoDate(view.nextFrom)}`}
							</li>
							<li>
								{view.rescored ? `Recalculates ${activities(view.rescored)}` : 'No load change'}
							</li>
							<li>
								Zones {before === after
									? showThreshold(after)
									: `${showThreshold(before)} → ${showThreshold(after)}`}
							</li>
						</ul>
					{/if}
				</div>
			{/if}
			<button type="submit" disabled={busy || !from}>{busy ? 'Saving…' : 'Save'}</button>
		</form>
	</details>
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
	/* The list and the form, one tap away under the chart. */
	.edit {
		margin-top: 1rem;
	}
	.edit summary {
		/* Keep display: list-item so the open/closed marker stays visible. */
		padding-block: 0.75rem;
		font-weight: 650;
		color: var(--action);
		cursor: pointer;
	}
	.edit summary:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 3px;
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
	.sort {
		min-height: 48px;
		padding: 0.5rem 0;
		background: none;
		border: 0;
		color: var(--action);
		font: inherit;
		font-weight: 650;
		text-decoration: underline;
		cursor: pointer;
	}
	[aria-sort='ascending'] .sort::after {
		content: ' ↑';
	}
	[aria-sort='descending'] .sort::after {
		content: ' ↓';
	}
	.preview {
		margin: 0.75rem 0;
		padding: 0.75rem 1rem;
		max-width: 44rem;
		border: 1px solid var(--color-border);
		border-left: 4px solid var(--action);
		background: var(--color-surface-sunken);
	}
	.preview p,
	.preview ul {
		margin: 0;
	}
	.preview ul {
		padding-left: 1.25rem;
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
	.origin {
		font-size: 0.95rem;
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
