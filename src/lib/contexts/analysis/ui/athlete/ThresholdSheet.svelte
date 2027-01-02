<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { formatDate, formatNumber } from '$lib/shared-kernel/format';
	// The sheet for one threshold field of the Athlete page (docs/prototypes/athlete/
	// 9-the-bottle.html): the value in effect and its age, a suggestion that only fills the
	// form, the value with step buttons, a start date, a preview of what saving would do,
	// and the dated values with remove. Saving and removing touch this field only: a date's
	// other values stay. Estimates stay tools that save only when the athlete chooses one.
	import { tick, untrack } from 'svelte';
	import { getSport, sportName, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import { settled, err, ok, type ID, type Result } from '$lib/shared-kernel/types';
	import type {
		EstimatedHrInput,
		EstimatedHrOutcome,
		EstimatedPaceInput,
		EstimatedPaceOutcome,
		HrEstimates,
		PaceEstimates,
		ThresholdEditInput,
		ThresholdEntry,
		ThresholdEntryInput,
		ThresholdFact,
		ThresholdOverview,
		ThresholdPreview
	} from '../../application/dto';
	import HrEstimate from '../HrEstimate.svelte';
	import PaceEstimate from '../PaceEstimate.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		sport,
		field,
		open = $bindable(false),
		today,
		overview,
		weight,
		history,
		weights,
		preview,
		edit,
		estimatePace,
		recordPace,
		estimateHr,
		recordHr
	}: {
		/** The chosen sport. */
		sport: SportId;
		/** Which value: the main threshold, heart rate or weight. */
		field: 'main' | 'hr' | 'kg';
		/** Whether the sheet is open. */
		open?: boolean;
		/** UTC `YYYY-MM-DD`; the latest allowed start date. */
		today: string;
		/** What the page read for this sport; null while it still reads. */
		overview: Result<ThresholdOverview> | null;
		/** The weight in kilograms. */
		weight: Result<number | null> | null;
		/** Reads the earlier values. */
		history: (sport: SportId) => Promise<Result<ThresholdEntry[]>>;
		/** Every dated body weight, whichever sport's entry holds it. */
		weights: () => Promise<Result<ThresholdEntry[]>>;
		/** Works out what a new value would change, without saving it. */
		preview: (input: ThresholdEntryInput) => Promise<Result<ThresholdPreview>>;
		/** Set or clear one value on one date. */
		edit: (input: ThresholdEditInput) => Promise<Result<ThresholdEntry | null>>;
		/** Estimates the pace from runs. */
		estimatePace: (sport: SportId) => Promise<Result<PaceEstimates>>;
		/** Saves an estimated pace. */
		recordPace: (input: EstimatedPaceInput) => Promise<Result<EstimatedPaceOutcome>>;
		/** Estimates the heart rate from activities. */
		estimateHr: (sport: SportId) => Promise<Result<HrEstimates>>;
		/** Saves an estimated heart rate. */
		recordHr: (input: EstimatedHrInput) => Promise<Result<EstimatedHrOutcome>>;
	} = $props();

	/** What the app knows about this sport. */
	const descriptor = $derived(getSport(sport));
	/** Whether this sport is measured by pace. */
	const pace = $derived(descriptor.ok && descriptor.value.unit === 'pace');
	/** Whether this sport uses a heart rate sensor. */
	const usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));
	/** The name of the sport. */
	const label = $derived(
		descriptor.ok ? sportName(descriptor.value.id, descriptor.value.label) : sport
	);

	/** The name of the value. */
	const fieldName = $derived(
		field === 'main'
			? pace
				? m.threshold_pace
				: m.ftp
			: field === 'hr'
				? m.threshold_heart_rate
				: m.body_weight
	);
	const paceMetres = $derived(descriptor.ok ? (descriptor.value.paceMetres ?? 1000) : 1000);
	/** The unit of the value. */
	const unit = $derived(
		field === 'main'
			? pace
				? paceMetres === 1000
					? '/km'
					: `/${paceMetres} m`
				: 'W'
			: field === 'hr'
				? 'bpm'
				: 'kg'
	);

	/** The entry value this sheet edits. */
	const valueField = $derived(
		field === 'main' ? (pace ? 'paceSeconds' : 'ftp') : field === 'hr' ? 'hr' : 'weightKg'
	);

	/** Dated entries to edit, newest first: this sport's, or every sport's for body weight. */
	let entries = $state.raw<ThresholdEntry[] | null>(null);
	/** What went wrong while reading, in words. */
	let loadError = $state('');
	/** What stands in the box. */
	let value = $state('');
	/** The date from which the value counts. */
	let from = $state('');
	/** Whether the athlete changed the box. */
	let touched = $state(false);
	/** True while something is saved; the buttons are then off. */
	let busy = $state(false);
	/** The value about to be removed; null when none is. */
	let confirming = $state<ID | null>(null);
	/** What went wrong, in words. */
	let errorMessage = $state('');
	/** What went well, in words. */
	let successMessage = $state('');
	/** The box on the page. */
	let inputEl = $state<HTMLInputElement>();
	/** The message on the page. */
	let feedbackEl = $state<HTMLElement>();

	/** A moment as a date, such as 2026-12-26. */
	const isoDate = (at: number) => new Date(at).toISOString().slice(0, 10);
	/** A pace as minutes and seconds. */
	const clock = (seconds: number) => formatPace(seconds, paceMetres).split(' ')[0];
	/** A value as the dial shows it. */
	const show = (v: number) =>
		valueField === 'paceSeconds'
			? clock(v)
			: valueField === 'weightKg'
				? formatNumber(v, 1, true)
				: String(v);

	/** The thresholds in use; null while they are read. */
	const view = $derived(overview?.ok ? overview.value : null);
	/** The value in use, with its age; null when there is none. */
	const fact = $derived<ThresholdFact | null>(
		field === 'main' ? (view?.primary ?? null) : field === 'hr' ? (view?.hr ?? null) : null
	);
	/** The weight in use, in kilograms; null when unknown. */
	const currentWeight = $derived(weight?.ok ? weight.value : null);
	/** The value in effect now, which the dial starts on. */
	const current = $derived(field === 'kg' ? currentWeight : (fact?.value ?? null));
	/** A better value the app found. */
	const suggestion = $derived(
		field === 'main' ? view?.suggestion : field === 'hr' ? view?.hrSuggestion : null
	);
	/** The same, but only when it really differs. */
	const showSuggestion = $derived(
		suggestion && suggestion.comparison !== 'similar' ? suggestion : null
	);

	/** The number of the newest reading; older answers are ignored. */
	let loadTicket = 0;
	/** Reads the earlier values. */
	async function load() {
		const mine = ++loadTicket;
		const read = await (field === 'kg' ? weights() : history(sport));
		if (mine !== loadTicket) return;
		loadError = read.ok ? '' : m.couldnt_read_thresholds(read.error);
		entries = read.ok ? read.value : null;
	}

	// Opening the sheet starts a clean form and reads the dated entries.
	$effect(() => {
		if (!open) return;
		void [sport, field];
		untrack(() => {
			from = today;
			touched = false;
			confirming = null;
			errorMessage = successMessage = loadError = '';
			entries = null;
			void load();
		});
	});
	// The dial follows the value in effect until the athlete changes it.
	$effect(() => {
		if (open && !touched) value = current === null ? '' : show(current);
	});

	/** Parse the dial; anything unreadable is reported, never guessed. */
	function parse(): Result<number> {
		const text = value.trim();
		if (!text) return err(m.enter_value);
		if (valueField === 'paceSeconds') {
			const parts = /^(\d+):([0-5]\d)$/.exec(text);
			return parts
				? ok(((Number(parts[1]) * 60 + Number(parts[2])) * 1000) / paceMetres)
				: err(m.enter_pace);
		}
		if (valueField === 'weightKg')
			return /^\d+([.,]\d+)?$/.test(text)
				? ok(Number(text.replace(',', '.')))
				: err(m.enter_weight);
		if (/^\d+$/.test(text)) return ok(Number(text));
		return err(valueField === 'hr' ? m.enter_hr : m.enter_ftp);
	}
	/** The value in the box, or what is wrong with it. */
	const parsed = $derived(parse());

	/** The value that already stands on this date. */
	const onDate = $derived(entries?.find((e) => isoDate(e.effectiveFrom) === from));
	/** A weight corrected on its own date goes into the entry that holds it, of any sport. */
	const target = $derived(field === 'kg' ? (onDate?.sport ?? sport) : sport);
	/** The name of the sport that holds the value. */
	const targetLabel = $derived.by(() => {
		const found = getSport(target);
		return found.ok ? sportName(found.value.id, found.value.label) : target;
	});

	/** The date's entry as saving leaves it, for the preview. */
	const input = $derived.by((): ThresholdEntryInput | null => {
		if (!entries || !parsed.ok) return null;
		return {
			sport: target,
			effectiveFrom: from,
			ftp: onDate?.ftp ?? null,
			paceSeconds: onDate?.paceSeconds ?? null,
			hr: onDate?.hr ?? null,
			weightKg: onDate?.weightKg ?? null,
			[valueField]: parsed.value
		};
	});

	/* ---- the preview: what saving would do, read without saving ---- */
	let previewed = $state.raw<Result<ThresholdPreview> | null>(null);
	$effect(() => {
		const asked = open ? input : null;
		if (!asked) {
			previewed = null;
			return;
		}
		let stale = false;
		const timer = setTimeout(async () => {
			const result = await preview(asked);
			if (!stale) previewed = result;
		}, 250);
		return () => {
			stale = true;
			clearTimeout(timer);
		};
	});

	/** The threshold that the zones are made from. */
	const zoneThreshold = (z: ThresholdPreview['before']) =>
		field === 'hr' ? z.heartRate?.threshold : pace ? z.pace?.threshold : z.power?.threshold;
	/** A threshold as text; "--" when unknown. */
	const showZone = (v: number | null | undefined) =>
		v === null || v === undefined
			? '--'
			: field === 'hr'
				? `${v} bpm`
				: pace
					? formatPace(v, paceMetres)
					: `${v} W`;

	/** The change over 90 days in plain words, in the sport's own pace unit. */
	function changeText(f: ThresholdFact): string {
		if (f.earlier === null) return m.change_new;
		const delta = f.value - f.earlier;
		if (delta === 0) return m.change_same;
		if (f.field === 'paceSeconds') {
			const displayed = (delta * paceMetres) / 1000;
			const absolute = Math.round(Math.abs(displayed) * 10) / 10;
			return m.change_pace(absolute, displayed < 0 ? m.faster : m.slower, paceMetres);
		}
		return m.change_value(
			`${delta > 0 ? '+' : '−'}${Math.abs(delta)}`,
			f.field === 'hr' ? 'bpm' : 'W'
		);
	}

	/* ---- actions ---- */
	/** One step from the dial, or from the value in effect; without either there is no start. */
	const stepBase = $derived(parsed.ok ? parsed.value : current);
	/** Makes the value one step higher or lower. */
	function step(by: number) {
		if (stepBase === null) return;
		const next =
			stepBase + by * (field === 'kg' ? 0.1 : valueField === 'paceSeconds' ? 1000 / paceMetres : 1);
		if (next <= 0) return;
		value = show(next);
		touched = true;
	}

	/** Puts the app's suggestion in the box, without saving it. */
	function useSuggestion() {
		if (!showSuggestion) return;
		value = show(showSuggestion.value);
		from = isoDate(showSuggestion.effectiveFrom);
		touched = true;
		errorMessage = successMessage = '';
		void tick().then(() => inputEl?.focus());
	}

	/** Run one edit; the page rereads the values in effect when it announces the change. */
	async function apply(change: ThresholdEditInput, done: string) {
		if (busy) return;
		busy = true;
		errorMessage = successMessage = '';
		const result = await settled(() => edit(change));
		busy = false;
		confirming = null;
		if (result.ok) {
			successMessage = `${done} · ${formatDate(change.effectiveFrom)}`;
			// What was saved stays on the dial with its date; a removed value starts a fresh form.
			touched = change.value !== null;
			if (!touched) from = today;
			await load();
		} else errorMessage = result.error;
	}

	/** Saves the value. */
	async function submit() {
		if (busy || !entries) return;
		if (!parsed.ok) {
			successMessage = '';
			errorMessage = parsed.error;
			return;
		}
		await apply(
			{ sport: target, effectiveFrom: from, field: valueField, value: parsed.value },
			m.saved
		);
	}

	/** Removes an earlier value. */
	async function confirmRemove(entry: ThresholdEntry) {
		await apply(
			{
				sport: entry.sport,
				effectiveFrom: isoDate(entry.effectiveFrom),
				field: valueField,
				value: null
			},
			m.removed
		);
		// The button that had focus is gone with its row.
		await tick();
		feedbackEl?.focus();
	}

	/** Keep the keyboard in the row when its button makes way for the question, and back. */
	const takeFocus = (node: HTMLElement) => node.focus();
	/** The row that gets the keyboard back after the question. */
	let returnTo = $state<ID | null>(null);

	/** The entries that carry this value, newest first. */
	const past = $derived((entries ?? []).filter((e) => e[valueField] != null));
	/** An earlier value as text. */
	const pastValue = (e: ThresholdEntry) =>
		valueField === 'paceSeconds'
			? formatPace(e.paceSeconds, paceMetres)
			: `${show(e[valueField]!)} ${unit}`;
	/** Whether an earlier value was estimated. */
	const estimated = (e: ThresholdEntry) =>
		(field === 'main'
			? pace
				? e.paceOrigin
				: e.ftpOrigin
			: field === 'hr'
				? e.hrOrigin
				: null) === 'estimate';
</script>

<Sheet bind:open title={fieldName}>
	{#if loadError}
		<p role="alert">{phrase(loadError)}</p>
	{:else}
		{#if fact}
			<dl class="fact">
				<div>
					<dt>{m.in_effect}</dt>
					<dd>{show(fact.value)} {unit}</dd>
				</div>
				<div>
					<dt>{m.since}</dt>
					<dd>
						{formatDate(fact.since, 'date', 'UTC')}{fact.origin === 'estimate'
							? m.estimated_suffix
							: ''}
					</dd>
				</div>
				<div>
					<dt>{m.change_noun}</dt>
					<dd>{changeText(fact)}</dd>
				</div>
				{#if fact.stale}<div>
						<dt>{m.age}</dt>
						<dd>{m.set_days_ago(fact.ageDays)}</dd>
					</div>{/if}
			</dl>
		{:else if field === 'kg' && currentWeight !== null}
			<dl class="fact">
				<div>
					<dt>{m.in_effect}</dt>
					<dd>{show(currentWeight)} kg</dd>
				</div>
				{#if past[0]}<div>
						<dt>{m.since}</dt>
						<dd>{formatDate(past[0].effectiveFrom, 'date', 'UTC')}</dd>
					</div>{/if}
			</dl>
		{/if}

		{#if showSuggestion}
			<div class="hint">
				<p>
					<b>{show(showSuggestion.value)} {unit}</b>
					<span>
						{m.suggestion_from(formatDate(showSuggestion.effectiveFrom, 'date', 'UTC'))}
					</span>
				</p>
				<button type="button" class="go" onclick={useSuggestion}>
					{m.use_value(show(showSuggestion.value))}
				</button>
			</div>
		{/if}

		<form
			onsubmit={(event) => {
				event.preventDefault();
				void submit();
			}}
		>
			<div class="dial">
				<button
					type="button"
					class="round"
					disabled={stepBase === null}
					aria-label={field === 'main' && pace ? m.slower_word : m.less}
					onclick={() => step(field === 'main' && pace ? 1 : -1)}
				>
					<svg
						viewBox="0 0 24 24"
						width="22"
						height="22"
						fill="none"
						stroke="currentColor"
						stroke-width="2.4"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M5 12h14" />
					</svg>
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
					disabled={stepBase === null}
					aria-label={field === 'main' && pace ? m.faster_word : m.more}
					onclick={() => step(field === 'main' && pace ? -1 : 1)}
				>
					<svg
						viewBox="0 0 24 24"
						width="22"
						height="22"
						fill="none"
						stroke="currentColor"
						stroke-width="2.4"
						stroke-linecap="round"
						aria-hidden="true"
					>
						<path d="M12 5v14M5 12h14" />
					</svg>
				</button>
			</div>
			<label class="from">
				{m.from}
				<input
					type="date"
					max={today}
					required
					bind:value={from}
					onchange={() => (touched = true)}
				/>
			</label>

			<div aria-live="polite">
				{#if previewed}
					<div class="preview">
						{#if !previewed.ok}
							<p>{phrase(previewed.error)}</p>
						{:else}
							{const v = $derived(previewed.value)}
							{const before = $derived(zoneThreshold(v.before))}
							{const after = $derived(zoneThreshold(v.after))}
							<ul>
								{#if v.replaces && v.replaces[valueField] != null}
									<li>{m.replaces(formatDate(v.replaces.effectiveFrom, 'date', 'UTC'))}</li>
								{/if}
								<li>
									{v.nextFrom === null
										? `${formatDate(from)} →`
										: `${formatDate(from)} → ${formatDate(v.nextFrom, 'date', 'UTC')}`}
								</li>
								<li>
									{v.rescored ? m.recalculates(v.rescored, targetLabel) : m.no_load_change}
								</li>
								{#if field !== 'kg' && (before != null || after != null)}
									<li>
										{m.zones_change(
											before === after
												? showZone(after)
												: `${showZone(before)} → ${showZone(after)}`
										)}
									</li>
								{/if}
							</ul>
						{/if}
					</div>
				{/if}
			</div>

			<button type="submit" class="go" disabled={busy || !from || !entries}>
				{busy ? m.saving : m.save}
			</button>
		</form>

		<div bind:this={feedbackEl} class="feedback" tabindex="-1">
			{#if errorMessage}<p role="alert">{phrase(errorMessage)}</p>{/if}
			{#if successMessage}<p role="status">{successMessage}</p>{/if}
		</div>

		{#if past.length}
			<h3>{m.earlier}</h3>
			<ul class="past">
				{#each past as entry (entry.id)}
					{const date = $derived(formatDate(entry.effectiveFrom, 'date', 'UTC'))}
					<li>
						<span>{date}</span>
						<b>{pastValue(entry)}{estimated(entry) ? m.estimated_paren : ''}</b>
						{#if confirming === entry.id}
							<button
								type="button"
								disabled={busy}
								onclick={() => void confirmRemove(entry)}
								{@attach takeFocus}
							>
								{m.remove_date(date)}
							</button>
							<button
								type="button"
								class="quiet"
								onclick={() => {
									returnTo = entry.id;
									confirming = null;
								}}
							>
								{m.keep}
							</button>
						{:else}
							<button
								type="button"
								class="round quiet"
								aria-label={m.remove_field_from(fieldName, date)}
								disabled={busy}
								onclick={() => (confirming = entry.id)}
								{@attach returnTo === entry.id && takeFocus}
							>
								<svg
									viewBox="0 0 24 24"
									width="20"
									height="20"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13" />
								</svg>
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if field === 'main' && pace && entries}
			<PaceEstimate {sport} {label} estimate={estimatePace} record={recordPace} saved={load} />
		{/if}
		{#if field === 'hr' && usesHr && entries}
			<HrEstimate {sport} {label} estimate={estimateHr} record={recordHr} saved={load} />
		{/if}
	{/if}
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
		text-wrap: balance;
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
	.hint .go {
		min-height: 48px;
	}
	form .go {
		width: 100%;
		margin-top: 0.75rem;
	}
	.dial {
		display: grid;
		grid-template-columns: 56px minmax(0, 1fr) 56px;
		align-items: center;
		gap: 0.5rem;
	}
	.round {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		cursor: pointer;
	}
	.round:disabled {
		opacity: 0.45;
		cursor: default;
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
		font-size: min(3.5rem, 13.5vw);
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
		outline: none;
	}
	.feedback p {
		margin: 0.75rem 0 0;
	}
</style>
