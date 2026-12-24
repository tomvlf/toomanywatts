<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The sheet for one threshold field of the Athlete page (docs/prototypes/athlete/
	// 9-the-bottle.html): the value in effect and its age, a suggestion that only fills the
	// form, the value with step buttons, a start date, a preview of what saving would do,
	// and the dated entries with remove. Saving merges into the entry of the same date, so
	// editing one field never drops the day's other values. Estimates stay tools that save
	// only when the athlete chooses one.
	import { tick } from 'svelte';
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { ID, Result } from '$lib/shared-kernel/types';
	import type {
		EstimatedHrInput,
		EstimatedHrOutcome,
		EstimatedPaceInput,
		EstimatedPaceOutcome,
		HrEstimates,
		PaceEstimates,
		ThresholdEntry,
		ThresholdEntryInput,
		ThresholdFact,
		ThresholdOverview,
		ThresholdPreview
	} from '../../application/dto';
	import HrEstimate from '../HrEstimate.svelte';
	import PaceEstimate from '../PaceEstimate.svelte';
	import Sheet from './Sheet.svelte';

	let {
		sport,
		field,
		open = $bindable(false),
		today,
		history,
		overview,
		weight,
		preview,
		record,
		remove,
		estimatePace,
		recordPace,
		estimateHr,
		recordHr
	}: {
		sport: SportId;
		field: 'main' | 'hr' | 'kg';
		open?: boolean;
		/** UTC `YYYY-MM-DD`; the latest allowed start date. */
		today: string;
		history: (sport: SportId) => Promise<Result<ThresholdEntry[]>>;
		overview: (sport: SportId) => Promise<Result<ThresholdOverview>>;
		weight: () => Promise<Result<number | null>>;
		preview: (input: ThresholdEntryInput) => Promise<Result<ThresholdPreview>>;
		record: (input: ThresholdEntryInput) => Promise<Result<ThresholdEntry>>;
		remove: (id: ID) => Promise<Result<void>>;
		estimatePace?: (sport: SportId) => Promise<Result<PaceEstimates>>;
		recordPace?: (input: EstimatedPaceInput) => Promise<Result<EstimatedPaceOutcome>>;
		estimateHr?: (sport: SportId) => Promise<Result<HrEstimates>>;
		recordHr?: (input: EstimatedHrInput) => Promise<Result<EstimatedHrOutcome>>;
	} = $props();

	const descriptor = $derived(getSport(sport));
	const pace = $derived(descriptor.ok && descriptor.value.unit === 'pace');
	const usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));
	const label = $derived(descriptor.ok ? descriptor.value.label : sport);

	const fieldName = $derived(
		field === 'main' ? (pace ? 'Threshold pace' : 'FTP') : field === 'hr' ? 'Threshold heart rate' : 'Body weight'
	);
	const unit = $derived(field === 'main' ? (pace ? '/km' : 'W') : field === 'hr' ? 'bpm' : 'kg');

	let entries = $state.raw<ThresholdEntry[] | null>(null);
	let view = $state.raw<ThresholdOverview | null>(null);
	let currentWeight = $state<number | null>(null);
	let loadError = $state('');
	let value = $state('');
	let from = $state('');
	let touched = $state(false);
	let busy = $state(false);
	let confirming = $state<ID | null>(null);
	let errorMessage = $state('');
	let successMessage = $state('');
	let inputEl = $state<HTMLInputElement>();

	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	const show = (v: number) => (field === 'main' && pace ? formatPace(v).replace(' min/km', '') : String(v));

	const fact = $derived<ThresholdFact | null>(
		field === 'main' ? (view?.primary ?? null) : field === 'hr' ? (view?.hr ?? null) : null
	);
	const suggestion = $derived(
		field === 'main' ? (view?.suggestion ?? null) : field === 'hr' ? (view?.hrSuggestion ?? null) : null
	);
	const showSuggestion = $derived(
		suggestion && (!fact || suggestion.comparison !== 'similar') ? suggestion : null
	);

	async function load(id: SportId) {
		loadError = '';
		const [h, o, w] = await Promise.all([history(id), overview(id), weight()]);
		if (id !== sport) return;
		if (!h.ok) {
			entries = null;
			loadError = `Couldn’t read your thresholds. ${h.error}`;
		} else entries = h.value;
		if (o.ok) view = o.value;
		if (w.ok) currentWeight = w.value;
		// Prefill the dial with the value in effect, until the athlete types.
		if (!touched && fact) value = show(fact.value);
	}

	// Opening the sheet loads its data and starts a clean form.
	$effect(() => {
		if (open) {
			void [sport, field];
			value = '';
			from = today;
			touched = false;
			confirming = null;
			errorMessage = successMessage = '';
			entries = null;
			view = null;
			void load(sport);
		}
	});

	/** Parse the dial; anything unreadable is reported, never guessed. */
	function parse(): Result<number> {
		const text = value.trim();
		if (!text) return { ok: false, error: 'Enter a value.' };
		if (field === 'main' && pace) {
			const parts = /^(\d+):([0-5]\d)$/.exec(text);
			if (!parts) return { ok: false, error: 'Enter threshold pace as m:ss, for example 4:30.' };
			return { ok: true, value: Number(parts[1]) * 60 + Number(parts[2]) };
		}
		const number = Number(field === 'kg' ? text.replace(',', '.') : text);
		if (!Number.isFinite(number))
			return {
				ok: false,
				error:
					field === 'kg'
						? 'Enter body weight in kg, for example 72.5.'
						: field === 'hr'
							? 'Enter threshold heart rate in bpm.'
							: 'Enter FTP in whole watts.'
			};
		return { ok: true, value: number };
	}

	/**
	 * The entry saving would write: this field's value, and the same date's other values
	 * carried over, so editing one field never drops the day's others.
	 */
	function buildInput(): ThresholdEntryInput | null {
		const parsed = parse();
		if (!parsed.ok) return null;
		const fromMs = Date.parse(`${from}T00:00:00Z`);
		const sameDay = entries?.find((e) => e.effectiveFrom === fromMs);
		const v = parsed.value;
		return {
			sport,
			effectiveFrom: from,
			ftp: field === 'main' && !pace ? v : (sameDay?.ftp ?? null),
			paceSeconds: field === 'main' && pace ? v : (sameDay?.paceSeconds ?? null),
			hr: field === 'hr' ? v : (sameDay?.hr ?? null),
			weightKg: field === 'kg' ? v : (sameDay?.weightKg ?? null)
		};
	}

	/* ---- the preview: what saving would do, read without saving ---- */
	let previewed = $state.raw<Result<ThresholdPreview> | null>(null);
	let ticket = 0;
	$effect(() => {
		const mine = ++ticket;
		void [open, sport, field, from, value, entries];
		if (!open) {
			previewed = null;
			return;
		}
		const input = buildInput();
		if (!input) {
			previewed = null;
			return;
		}
		const timer = setTimeout(async () => {
			const result = await preview(input);
			if (mine === ticket) previewed = result;
		}, 250);
		return () => clearTimeout(timer);
	});

	const zoneThreshold = (z: ThresholdPreview['before']) =>
		field === 'hr' ? z.heartRate?.threshold : pace ? z.pace?.threshold : z.power?.threshold;
	const showZone = (v: number | null | undefined) =>
		v === null || v === undefined ? '--' : field === 'hr' ? `${v} bpm` : pace ? formatPace(v) : `${v} W`;

	/** The change over 90 days in plain words; pace is compared in seconds per km. */
	function changeText(f: ThresholdFact): string {
		if (f.earlier === null) return 'New in the last 90 days';
		const delta = f.value - f.earlier;
		if (delta === 0) return 'Same as 90 days ago';
		if (f.field === 'paceSeconds')
			return `${Math.abs(delta)} s/km ${delta < 0 ? 'faster' : 'slower'} than 90 days ago`;
		return `${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${f.field === 'hr' ? 'bpm' : 'W'} on 90 days ago`;
	}

	/* ---- actions ---- */
	function step(by: number) {
		const parsed = parse();
		const base = parsed.ok ? parsed.value : (fact?.value ?? 0);
		const next = base + by * (field === 'kg' ? 0.1 : 1);
		value =
			field === 'main' && pace
				? formatPace(next).replace(' min/km', '')
				: field === 'kg'
					? next.toFixed(1)
					: String(Math.round(next));
		touched = true;
	}

	function useSuggestion() {
		if (!showSuggestion) return;
		value = show(showSuggestion.value);
		from = isoDate(showSuggestion.effectiveFrom);
		touched = true;
		errorMessage = successMessage = '';
		void tick().then(() => inputEl?.focus());
	}

	async function submit() {
		if (busy) return;
		errorMessage = successMessage = '';
		const input = buildInput();
		if (!input) {
			const parsed = parse();
			errorMessage = parsed.ok ? 'Enter a value.' : parsed.error;
			return;
		}
		busy = true;
		const result = await record(input);
		busy = false;
		if (!result.ok) {
			errorMessage = result.error;
			return;
		}
		successMessage = `Saved · ${isoDate(result.value.effectiveFrom)}`;
		touched = true;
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

	/** The entries that carry this field, newest first. */
	const past = $derived(
		(entries ?? []).filter((e) =>
			field === 'main' ? (pace ? e.paceSeconds : e.ftp) !== null : field === 'hr' ? e.hr !== null : e.weightKg != null
		)
	);
	const pastValue = (e: ThresholdEntry) =>
		field === 'main'
			? pace
				? formatPace(e.paceSeconds)
				: `${e.ftp} W`
			: field === 'hr'
				? `${e.hr} bpm`
				: `${e.weightKg} kg`;
	const pastOrigin = (e: ThresholdEntry) =>
		field === 'main'
			? pace
				? e.paceOrigin === 'estimate'
				: e.ftpOrigin === 'estimate'
			: field === 'hr'
				? e.hrOrigin === 'estimate'
				: false;
</script>

<Sheet bind:open title={fieldName}>
	{#if loadError}
		<p role="alert">{loadError}</p>
	{:else}
		{#if fact}
			<dl class="fact">
				<div><dt>In effect</dt><dd>{show(fact.value)} {unit}</dd></div>
				<div><dt>Since</dt><dd>{isoDate(fact.since)}{fact.origin === 'estimate' ? ', estimated' : ''}</dd></div>
				<div><dt>Change</dt><dd>{changeText(fact)}</dd></div>
				{#if fact.stale}<div><dt>Age</dt><dd>Set {fact.ageDays} days ago</dd></div>{/if}
			</dl>
		{:else if field === 'kg' && currentWeight !== null}
			<dl class="fact">
				<div><dt>In effect</dt><dd>{currentWeight.toFixed(1)} kg</dd></div>
			</dl>
		{/if}

		{#if showSuggestion}
			<div class="hint">
				<p>
					<b>{show(showSuggestion.value)} {unit}</b>
					<span>From {isoDate(showSuggestion.effectiveFrom)}, based on your last 90 days</span>
				</p>
				<button type="button" class="go" onclick={useSuggestion}>Use {show(showSuggestion.value)}</button>
			</div>
		{/if}

		<form onsubmit={(event) => { event.preventDefault(); void submit(); }}>
			<div class="dial">
				<button
					type="button"
					class="round"
					aria-label={field === 'main' && pace ? 'Slower' : 'Less'}
					onclick={() => step(field === 'main' && pace ? 1 : -1)}
				>
					<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
				</button>
				<label>
					<input
						bind:this={inputEl}
						bind:value
						oninput={() => (touched = true)}
						inputmode={field === 'main' && pace ? 'text' : field === 'kg' ? 'decimal' : 'numeric'}
						aria-label={fieldName}
						placeholder={field === 'main' && pace ? 'm:ss' : unit}
					/>
					<span>{unit}</span>
				</label>
				<button
					type="button"
					class="round"
					aria-label={field === 'main' && pace ? 'Faster' : 'More'}
					onclick={() => step(field === 'main' && pace ? -1 : 1)}
				>
					<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
				</button>
			</div>
			<label class="from">
				From
				<input type="date" max={today} required bind:value={from} onchange={() => (touched = true)} />
			</label>

			{#if previewed}
				<div class="preview" aria-live="polite">
					{#if !previewed.ok}
						<p>{previewed.error}</p>
					{:else}
						{@const v = previewed.value}
						{@const before = zoneThreshold(v.before)}
						{@const after = zoneThreshold(v.after)}
						<ul>
							{#if v.replaces}
								<li>Replaces {isoDate(v.replaces.effectiveFrom)}</li>
							{/if}
							<li>{v.nextFrom === null ? `${from} →` : `${from} → ${isoDate(v.nextFrom)}`}</li>
							<li>
								{v.rescored
									? `Recalculates ${v.rescored} ${label} ${v.rescored === 1 ? 'activity' : 'activities'}`
									: 'No load change'}
							</li>
							{#if field !== 'kg' && (before != null || after != null)}
								<li>
									Zones {before === after
										? showZone(after)
										: `${showZone(before)} → ${showZone(after)}`}
								</li>
							{/if}
						</ul>
					{/if}
				</div>
			{/if}

			<button type="submit" class="go" disabled={busy || !from}>{busy ? 'Saving…' : 'Save'}</button>
		</form>

		{#if past.length}
			<h3>Earlier</h3>
			<ul class="past">
				{#each past as entry (entry.id)}
					{@const date = isoDate(entry.effectiveFrom)}
					<li>
						<span>{date}</span>
						<b>{pastValue(entry)}{pastOrigin(entry) ? ' (estimated)' : ''}</b>
						{#if confirming === entry.id}
							<button type="button" disabled={busy} onclick={() => void confirmRemove(entry)}>
								Remove {date}
							</button>
							<button type="button" class="quiet" onclick={() => (confirming = null)}>Keep</button>
						{:else}
							<button
								type="button"
								class="round quiet"
								aria-label="Remove thresholds from {date}"
								disabled={busy}
								onclick={() => (confirming = entry.id)}
							>
								<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 4h4M7 7l1 13h8l1-13" /></svg>
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if field === 'main' && pace && estimatePace && recordPace && entries !== null}
			<PaceEstimate {sport} {label} estimate={estimatePace} record={recordPace} saved={() => load(sport)} />
		{/if}
		{#if field === 'hr' && usesHr && estimateHr && recordHr && entries !== null}
			<HrEstimate {sport} {label} estimate={estimateHr} record={recordHr} saved={() => load(sport)} />
		{/if}
	{/if}
	{#if errorMessage}<p class="feedback" role="alert">{errorMessage}</p>{/if}
	{#if successMessage}<p class="feedback" role="status">{successMessage}</p>{/if}
</Sheet>

<style>
	.fact {
		display: grid;
		gap: 0.35rem;
		margin: 0 0 1.25rem;
		padding: 0.9rem 1.1rem;
		border-radius: 20px;
		background: var(--color-surface-sunken);
	}
	.fact div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
	}
	.fact dt {
		color: var(--color-muted);
	}
	.fact dd {
		margin: 0;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
	.hint {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 1rem;
		padding: 0.9rem 0.9rem 0.9rem 1.1rem;
		margin-bottom: 1.25rem;
		border-radius: 20px;
		background: var(--color-warn-soft);
		color: var(--color-warn-text);
	}
	.hint p {
		margin: 0;
	}
	.hint b {
		display: block;
		font-size: 1.375rem;
		line-height: 1.2;
		font-variant-numeric: tabular-nums;
	}
	.hint span {
		font-size: 0.9375rem;
	}
	.go {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 54px;
		padding: 0 1.25rem;
		border: 0;
		border-radius: 99px;
		background: var(--action);
		color: var(--color-on-action);
		font: inherit;
		font-size: 1.0625rem;
		font-weight: 700;
		cursor: pointer;
	}
	.go:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.hint .go {
		min-height: 48px;
	}
	form .go {
		width: 100%;
		margin-top: 0.75rem;
	}
	.dial {
		display: grid;
		grid-template-columns: 56px 1fr 56px;
		align-items: center;
		gap: 0.5rem;
	}
	.round {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		cursor: pointer;
	}
	.round:focus-visible,
	.go:focus-visible,
	button:focus-visible,
	input:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.dial label {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 0.4rem;
		color: var(--color-muted);
	}
	.dial input {
		width: 5ch;
		padding: 0;
		border: 0;
		border-radius: 10px;
		background: none;
		color: var(--color-text);
		font: inherit;
		font-size: 3.5rem;
		font-weight: 750;
		line-height: 1.2;
		letter-spacing: -0.03em;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.from {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 0.75rem;
		font-weight: 550;
	}
	.from input {
		min-height: 48px;
		padding: 0 0.9rem;
		border: 1px solid var(--color-control-border);
		border-radius: 14px;
		background: none;
		color: inherit;
		font: inherit;
	}
	.preview {
		margin: 0.75rem 0;
		padding: 0.75rem 1rem;
		border: 1px solid var(--color-border);
		border-left: 4px solid var(--action);
		border-radius: 8px;
		background: var(--color-surface-sunken);
	}
	.preview p,
	.preview ul {
		margin: 0;
	}
	.preview ul {
		padding-left: 1.25rem;
	}
	h3 {
		margin: 1.75rem 0 0.25rem;
		font-size: 1.125rem;
	}
	.past {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.past li {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 52px;
		border-bottom: 1px solid var(--color-border);
	}
	.past li span {
		flex: 1;
		font-variant-numeric: tabular-nums;
	}
	.past li b {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.past button {
		min-height: 44px;
		padding: 0 0.75rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.past .round {
		width: 44px;
		height: 44px;
		padding: 0;
		background: none;
		color: var(--color-muted);
	}
	.feedback {
		font-weight: 600;
	}
</style>
