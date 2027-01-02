<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount, tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { innerHeight } from 'svelte/reactivity/window';
	import { beforeNavigate, goto, snapshot } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { application, bus, showUsedSports, shownSports } from '$lib/composition';
	import Drawing from '$lib/ui/art/Drawing.svelte';
	import { EMPTY } from '$lib/ui/art/empty.js';
	import {
		buttonSpans,
		columnsOf,
		hereSpan,
		isCalendarDay,
		layoutBlocks,
		localDay,
		periodAt,
		periodItems,
		railDay,
		railMonths,
		rangeOf,
		stepPeriod,
		weekStart,
		zoomIn,
		type ActivityListItemDto,
		type CalendarDay,
		type Period,
		type View,
		type ViewUnit
	} from '../application/queries/activity-calendar';
	import {
		DEFAULT_COLUMNS,
		NEW_SEARCH,
		type ColumnKey,
		type Search
	} from './activities/activity-list';
	import ActivityBlocks from './activities/ActivityBlocks.svelte';
	import ActivityLog from './activities/ActivityLog.svelte';
	import { sportColor } from './activities/blocks-canvas';
	import DayDialog from './activities/DayDialog.svelte';
	import {
		blockButtonName,
		columnLabel,
		formatCount,
		formatTimePartial,
		periodTitle,
		summaryParts
	} from './activities/labels';
	import { periodSummary, type PeriodSummary } from './activities/month-summary';
	import PeriodHead from './activities/PeriodHead.svelte';
	import SearchDialog from './activities/SearchDialog.svelte';
	import TimeRail from './activities/TimeRail.svelte';
	import { messages } from './messages';
	import TypedSwimSheet from './TypedSwimSheet.svelte';

	/** The page's words. */
	const m = messages();

	/**
	 * The full list is the default. Month and Year add the blocks chart; one day still decides
	 * the chart, the list position and the rail. Reads stored summaries only.
	 */
	const VIEWS: readonly ViewUnit[] = ['list', 'month', 'year'];
	const CHART_UNITS = ['month', 'year'] as const;
	/** Today. */
	let today = $state(localDay(Date.now()));

	/** The address of the page. */
	const { searchParams: address } = page.url;
	/** The screen the address asks for; retired week and unknown links open the list. */
	const unitAsked = address.get('unit') ?? address.get('view');
	const initialUnit = VIEWS.find((unit) => unit === unitAsked) ?? 'list';
	/** The day the address asks for. */
	const dayAsked = address.get('day');
	/** The same day, when it is a real one. */
	const day = dayAsked && isCalendarDay(dayAsked) ? dayAsked : null;
	/** `hold`: the page went to this day itself, so scrolling there must not change it. */
	let view = $state.raw<View>({
		unit: initialUnit,
		day: day ?? untrack(() => today),
		hold: day !== null
	});
	/** The columns the address asks for. */
	const columnsAsked = address.get('cols')?.split(',');
	/** The columns the reader chose. */
	let columns = $state.raw<ColumnKey[]>(
		DEFAULT_COLUMNS.filter((key) => !columnsAsked || columnsAsked.includes(key))
	);

	/** All activities. */
	let items = $state.raw<readonly ActivityListItemDto[]>([]);
	/** Whether they are still being read. */
	let status = $state<'reading' | 'ready' | 'failed'>('reading');
	/** What went wrong, in words. */
	let error = $state('');
	/** The sports that are left out. */
	const hidden = new SvelteSet<string>();
	/** What was searched for. */
	let search = $state.raw<Search>(NEW_SEARCH);
	/** What people who hear the page are told after a jump. */
	let said = $state('');

	// The activities
	const shown = $derived(items.filter((item) => !hidden.has(item.sport)));
	/** The shown activities with a date. */
	const dated = $derived(shown.filter((item) => item.recordedAt !== null));
	/** The shown activities without a date. */
	const undated = $derived(shown.filter((item) => item.recordedAt === null));
	/** The same activities with their days. */
	const days = $derived(periodItems(dated, localDay));
	/** Finds an activity by its unique name. */
	const byId = $derived(new Map(dated.map((item) => [item.id, item])));
	/** The last day to show. */
	const end = $derived(days.length && days[0].day > today ? days[0].day : today);
	/** The sports with their names. */
	const sports = $derived([...new Map(items.map((item) => [item.sport, item.sportLabel]))]);
	/** Totals per period, worked out once until the activities change. */
	const summaryOf = $derived.by(() => {
		const list = dated;
		const at = days;
		// A plain record: this memo is deliberately not reactive state.
		const kept: Record<string, PeriodSummary> = {};
		return (period: Period) => {
			const key = `${period.unit} ${period.from}`;
			let summary = kept[key];
			if (!summary) {
				summary = periodSummary(list.slice(...rangeOf(at, period)), period, localDay);
				kept[key] = summary;
			}
			return summary;
		};
	});

	// List uses a month only as a harmless anchor for the rail and dialogs; it draws no chart.
	const chartUnit = $derived(view.unit === 'list' ? 'month' : view.unit);
	// The period: its first day is a plain value, so scrolling within it recomputes nothing.
	const from = $derived(periodAt(chartUnit, view.day).from);
	/** The shown month or year. */
	const period = $derived(periodAt(chartUnit, from));
	/** The activities in it. */
	const inside = $derived(days.slice(...rangeOf(days, period)));
	/** The same activities as blocks. */
	const blocks = $derived(layoutBlocks(inside, period));
	/** The List / Month / Year switch, with a count or the current period's time. */
	const totals = $derived.by(() => {
		const count = formatCount(shown.length);
		const charts = CHART_UNITS.map((unit) => {
			const around = periodAt(unit, view.day);
			const { activities, movingSeconds: time } = summaryOf(around).totals;
			const minutes = time.sum === null ? null : time.sum / 60;
			return {
				unit,
				name: unit === 'month' ? m.month : m.year,
				time: formatTimePartial(activities ? minutes : 0, time.missing)
			};
		});
		return [
			{ unit: 'list' as const, name: m.list, time: { text: String(shown.length), label: count } },
			...charts
		];
	});
	/** The buttons over the blocks. */
	const buttons = $derived.by(() => {
		const parts = columnsOf(period);
		const real = inside.filter((item) => !item.simulated);
		return buttonSpans(period).map(({ start, count }) => {
			const span = { from: parts[start].from, to: parts[start + count - 1].to };
			const there = real.filter((item) => item.day >= span.from && item.day <= span.to);
			const measured = there.filter((item) => item.minutes !== null);
			const minutes = measured.reduce((sum, item) => sum + item.minutes!, 0);
			return {
				start,
				count,
				label: columnLabel(period.unit, span.from, wide),
				name: blockButtonName(
					period.unit,
					span.from,
					span.to,
					there.length && !measured.length ? null : minutes
				),
				now: today >= span.from && today <= span.to,
				empty: !there.length,
				// The middle day names the week best at either end of a month.
				middle: parts[start + (count >> 1)]
			};
		});
	});
	/** The months on the rail. */
	const months = $derived(railMonths(days, end));
	/** The minutes of each month. */
	const minutesByMonth = $derived.by(() => {
		const sums: Record<CalendarDay, number> = {};
		for (const { day, minutes, simulated } of days) {
			const month = `${day.slice(0, 7)}-01`;
			if (!simulated) sums[month] = (sums[month] ?? 0) + (minutes ?? 0);
		}
		// Constructed once, never mutated: the rail only reads it.
		return new Map(Object.entries(sums));
	});

	// Sizes, in CSS pixels at the reader's own text size
	let box = $state<DOMRectReadOnly>();
	/** The room above the list, in pixels. */
	let left = $state(0);
	/** Whether the page is wide. */
	const wide = $derived((box?.width ?? 0) >= 900);
	/** Whether the empty state shows its picture: no activities, and the page is measured. */
	const showWall = $derived(
		status === 'ready' && !items.length && !!box && box.width > 0 && box.height > 0
	);
	/** How much larger the reader has set the text. */
	const zoom = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
	/** A size that grows with the text. */
	const px = (size: number) => Math.round(size * zoom);
	/** The heights of a row and a heading. */
	const sizes = $derived({ heading: px(48), row: px(wide ? 52 : 60) });
	/** Room for the words under the blocks, in pixels. */
	const LABELS = 28;
	/** Whether the screen is low. */
	const short = $derived((innerHeight.current ?? 800) <= 700);
	/** The largest height of the blocks. */
	const full = $derived(
		wide
			? Math.max(120, left - LABELS - 16)
			: short
				? 120
				: Math.max(120, Math.min(250, (innerHeight.current ?? 800) * 0.27))
	);
	/** The smallest height of the blocks. */
	const low = $derived(short ? 64 : 76);
	/** The height of the sport buttons. */
	const key = $derived(sports.length > 1 ? px(wide ? 60 : 44) : 0);
	/** The height of the column names. */
	const names = $derived(px(44));
	/** Where the first month begins; List has no chart covering its rows. */
	const lead = $derived(
		view.unit === 'list' ? (wide ? key + names : key) : wide ? key + names : full + LABELS + key
	);
	/** Where the list comes out from under the chart. */
	const edge = $derived(view.unit === 'list' ? 0 : wide ? names : low + LABELS);

	// The list, and what of it is on screen
	let log = $state<ActivityLog>();
	/** Which part of the list is on screen. */
	let place = $state.raw({ top: 0, first: -1, last: -1 });
	/** The height of the blocks now. */
	const stage = $derived(wide ? full : Math.max(low, full - place.top));
	/** Where the month rail starts in each layout. */
	const railTop = $derived(
		view.unit === 'list' ? (wide ? 56 : key + 10) : wide ? 56 : stage + LABELS + 10
	);
	/** Which part of the period is on screen. */
	const here = $derived(
		days[place.first] && days[place.last]
			? hereSpan(period, days[place.last].day, days[place.first].day)
			: null
	);
	/** Whether the page is far from today. */
	const away = $derived(place.top > (innerHeight.current ?? 800) || view.day < weekStart(today));
	/** Follows the list when the reader scrolls. */
	function moved(to: typeof place) {
		place = to;
		if (view.hold) return;
		const day = to.top < 8 ? today : (days[to.first]?.day ?? today);
		if (day !== view.day) view = { ...view, day };
	}
	/** Shows one of the three screens, keeping the selected day. */
	function show(unit: ViewUnit) {
		view = unit === 'list' ? { ...view, unit, hold: false } : { ...view, unit };
		if (unit === 'list') void log?.goTo(view.day);
		say();
	}
	/** Goes to another day or period. */
	function go(to: Partial<View>) {
		view = { ...view, hold: true, ...to };
		void log?.goTo(view.day);
		say();
	}
	/** Say where a button or the rail went; scrolling stays silent. */
	function say() {
		if (view.unit === 'list') {
			said = m.all_activities_count(formatCount(shown.length));
			return;
		}
		const total = totals.find((total) => total.unit === view.unit);
		if (total) said = m.period_with_total(periodTitle(period, today), total.time.label);
	}
	/** Goes one period back or forward. */
	function step(by: -1 | 1) {
		const { to } = stepPeriod(period, by);
		go({ day: to > end ? end : to });
	}
	/** Goes back to today. */
	function toToday() {
		view = { ...view, day: today, hold: false };
		void log?.restore(0);
		say();
	}
	/** The real activities on a day; simulations stay in the full list only. */
	function realOnDay(day: CalendarDay) {
		return dated.filter(
			(item) => item.recordedAt !== null && localDay(item.recordedAt) === day && !item.simulated
		);
	}
	/** Opens a day sheet for zero or several real activities, or its only activity directly. */
	function openDay(day: CalendarDay, replace = false) {
		const there = realOnDay(day);
		if (there.length === 1) void goto(resolve('/activity/[id]', { id: there[0].id }));
		else open('day', day, replace);
	}
	/** Opens what is under a block: a year opens a month; a month day opens its activities. */
	function closer(index: number) {
		const { middle } = buttons[index];
		if (view.unit === 'year') {
			const next = zoomIn(view, middle, today);
			if (next) go(next);
			return;
		}
		openDay(middle.from);
	}
	/** Shows a sport or leaves it out. */
	function toggle(sport: string) {
		if (!view.hold && place.top >= 8) view = { ...view, hold: true };
		if (!hidden.delete(sport)) hidden.add(sport);
		void (place.top < 8 ? log?.restore(0) : log?.goTo(view.day));
	}

	// Dialogs are steps in the history, so Back closes them and coming back reopens them.
	// They wait for the page's width, so the table a reader comes back to is there at once.
	const sheet = $derived(status === 'ready' && box ? page.state.activitiesSheet : undefined);
	/** Closes the open dialog. */
	function close() {
		if (page.state.activitiesSheet) history.back();
	}
	/** Opens a dialog. */
	function open(
		activitiesSheet: App.PageState['activitiesSheet'],
		activitiesDay?: CalendarDay,
		replace = false
	) {
		restored = true;
		// The address stays, only the state changes
		void goto('', { shallow: true, replace, state: { activitiesSheet, activitiesDay } });
	}
	/** A Numbers day replaces that sheet, rather than stacking a day sheet on top of it. */
	function openDayFromNumbers(day: CalendarDay) {
		openDay(day, true);
	}

	// Coming back to the page shows the same place in it, once the activities are there.
	type Kept = { view: View; top: number; hidden: string[]; search: Search };
	/** Whether the earlier place has been put back. */
	let restored = false;
	/** The place to go back to; null when there is none. */
	let waiting: number | null = null;
	snapshot({
		id: 'activities',
		capture: (): Kept => ({ view, top: place.top, hidden: [...hidden], search }),
		restore: (kept: Kept) => {
			// Closing a dialog comes by here too; then the page is as the reader left it.
			if (restored) return;
			restored = true;
			// An explicit address wins over a snapshot from another view; plain Back keeps its place.
			const asked = page.url.searchParams.get('unit') ?? page.url.searchParams.get('view');
			const fromAddress = asked === null ? null : (VIEWS.find((unit) => unit === asked) ?? 'list');
			const restoredUnit = VIEWS.includes(kept.view.unit) ? kept.view.unit : 'list';
			view = { ...kept.view, unit: fromAddress ?? restoredUnit };
			for (const sport of kept.hidden) hidden.add(sport);
			search = kept.search;
			waiting = kept.top;
			if (status === 'ready') void settle();
		}
	});
	/** Puts the list back where it was. */
	async function settle() {
		await tick();
		if (waiting !== null) await log?.restore(waiting);
		else if (view.hold) await log?.goTo(view.day);
		waiting = null;
	}

	// The address follows, but not at every step: Safari allows 100 changes in 30 seconds.
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		// No URLSearchParams here: the values are an enum, ISO days and column keys.
		const parts: string[] = [];
		if (view.unit !== 'list') parts.push(`unit=${view.unit}`);
		if (view.day !== today) parts.push(`day=${view.day}`);
		if (columns.length !== DEFAULT_COLUMNS.length) parts.push(`cols=${columns.join(',')}`);
		const text = parts.length ? `?${parts.join('&')}` : '';
		if (page.state.activitiesSheet) return;
		timer = setTimeout(() => {
			if (text !== location.search) {
				// The resolved route carries the query
				void goto(resolve('/activities') + text, { replace: true, shallow: true });
			}
		}, 300);
		return () => clearTimeout(timer);
	});
	beforeNavigate(() => clearTimeout(timer));

	/** Read summaries only; a failure is shown, never an empty history. */
	async function load() {
		const first = status !== 'ready';
		try {
			const result = await (await application()).activities();
			if (!result.ok) throw new Error(result.error);
			if (first) {
				items = result.value;
				status = 'ready';
				await settle();
			} else {
				const { hold } = view;
				view = { ...view, hold: true };
				await log?.hold(() => (items = result.value));
				view = { ...view, hold };
			}
		} catch (cause) {
			if (!first) return;
			error = cause instanceof Error ? cause.message : String(cause);
			status = 'failed';
		}
	}
	/** The page can stay open past midnight. */
	function wake() {
		const now = localDay(Date.now());
		if (document.hidden || now === today) return;
		if (view.day === today && !view.hold) view = { ...view, day: now };
		today = now;
	}
	/** Whether this athlete swims, so a swim can be typed in. */
	const swims = $derived(shownSports.list.some(({ id }) => id === 'swim'));
	/** Whether the panel to type a swim in is open. */
	let typing = $state(false);
	/** Opens the swim that was typed in. */
	const openTyped = ({ id }: { id: string }) => goto(resolve('/activity/[id]', { id }));
	onMount(() => {
		void showUsedSports();
		void load();
		const analyzed = bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		});
		const typed = bus.on('TypedSwimRecorded', () => void load());
		return () => {
			analyzed();
			typed();
		};
	});
</script>

<svelte:document onvisibilitychange={wake} />

{#snippet aboveList()}
	{#if key}
		<div class="key" role="group" aria-label={m.sports} style:height="{key}px">
			{#each sports as [sport, label] (sport)}
				<button
					type="button"
					aria-pressed={!hidden.has(sport)}
					data-sport={sportColor(sport)}
					onclick={() => toggle(sport)}
				>
					<i></i>{label}
				</button>
			{/each}
		</div>
	{/if}
	{#if wide}
		<div class="names" aria-hidden="true" style:height="{names}px">
			<span></span><span></span><span></span>
			<span>{m.stat_distance}</span><span>{m.stat_time}</span><span class="from-647">
				{m.stat_climbing}
			</span>
			<span class="from-999">{m.stat_speed}</span><span class="from-999">
				{m.stat_heart_rate_short}
			</span>
			<span class="from-813">{m.stat_power}</span><span class="from-729">{m.stat_load}</span>
		</div>
	{/if}
{/snippet}

<div class={['activities-page', { wall: showWall }]} bind:contentRect={box}>
	{#if status !== 'ready' || !items.length}
		{#if showWall && box}
			<Drawing
				art={EMPTY.wall(box.width, box.height, box.width > 700)}
				box={[0, 0, box.width, box.height]}
				class="fill"
			/>
		{/if}
		<div class="message">
			<h1 class="visually-hidden">{m.activities}</h1>
			{#if status === 'reading'}
				<p role="status">{m.reading_activities}</p>
			{:else if status === 'failed'}
				<p role="alert">{phrase(error)}</p>
				<button type="button" onclick={() => ((status = 'reading'), void load())}>
					{m.try_again}
				</button>
			{:else}
				<p>{m.first_activity_goes_here}</p>
				<ul>
					<li><a href={resolve('/player')}>{m.record_one}</a></li>
					{#if swims}
						<li>
							<button type="button" class="link" onclick={() => (typing = true)}>
								{m.add_typed_swim}
							</button>
						</li>
					{/if}
					<li><a href={resolve('/settings#import')}>{m.import_files}</a></li>
					<li><a href={resolve('/settings#intervals')}>{m.connect_intervals}</a></li>
				</ul>
			{/if}
		</div>
	{:else}
		<div
			class={['frame', { list: view.unit === 'list' }]}
			style:--lead="{view.unit === 'list' ? 0 : full + LABELS}px"
		>
			<div class="panel">
				<PeriodHead
					unit={view.unit}
					{totals}
					title={periodTitle(period, today)}
					summary={summaryParts(summaryOf(period).totals)}
					earlier={days.length > 0 && period.from > days[days.length - 1].day}
					later={period.to < end}
					{show}
					{step}
					search={() => open('search')}
					typeSwim={swims ? () => (typing = true) : null}
					numbers={() => open('numbers')}
				/>
				{#if view.unit !== 'list'}
					<div class="stage" bind:clientHeight={left}>
						<div
							class={['ground', { scrollable: period.unit === 'month' }]}
							style:height="{stage + LABELS}px"
						>
							<ActivityBlocks
								{period}
								{blocks}
								columns={buttons}
								height={stage}
								{full}
								{here}
								day={view.day}
								itemOf={(id) => byId.get(id)}
								pick={closer}
							/>
						</div>
					</div>
				{/if}
			</div>
			<div class="body" style:--rail-top="{railTop}px">
				<ActivityLog
					items={dated}
					{days}
					{undated}
					{sizes}
					{lead}
					{edge}
					{today}
					before={aboveList}
					onmove={moved}
					onreader={() => {
						if (view.hold) view = { ...view, hold: false };
					}}
					bind:this={log}
				/>
				{#if days.length}
					<TimeRail
						{months}
						minutes={minutesByMonth}
						shown={period}
						day={view.day}
						pick={(month) =>
							go({ day: railDay(month, view.unit === 'list' ? 'month' : view.unit, today) })}
					/>
				{/if}
				{#if away}<button type="button" class="today" onclick={toToday}>{m.today}</button>{/if}
			</div>
		</div>
		<p class="visually-hidden" aria-live="polite">{said}</p>
	{/if}
</div>

{#if sheet === 'search'}
	<SearchDialog {items} bind:search bind:columns {wide} {close} />
{:else if sheet === 'numbers'}
	{#await import('./activities/NumbersDialog.svelte') then { default: NumbersDialog }}
		<NumbersDialog
			{period}
			summary={summaryOf(period)}
			items={dated}
			day={view.day}
			{today}
			{close}
			open={(unit, day) => {
				const { to } = periodAt(unit, day);
				go({ unit, day: today >= day && today <= to ? today : to });
				close();
			}}
			openDay={openDayFromNumbers}
		/>
	{/await}
{:else if sheet === 'day' && page.state.activitiesDay}
	{const day = $derived(page.state.activitiesDay)}
	<DayDialog {day} items={realOnDay(day)} {close} />
{/if}
{#if swims}
	<TypedSwimSheet bind:open={typing} asksWhen onsaved={openTyped} />
{/if}

<style>
	.activities-page {
		--pad: 1rem;
		--rail: 58px;
		container: activities / inline-size;
		position: relative;
		background: var(--color-surface);
		color: var(--color-text-strong);
	}
	.activities-page > :global(.fill) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.message {
		position: relative;
		z-index: 1;
		padding: 1rem var(--pad);
	}
	/* On the fixed-color wall the words keep the picture's ink, in every scheme. */
	.wall .message {
		color: var(--empty-ink);
	}
	.wall .message :is(a, .link) {
		color: var(--empty-ink);
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--action);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	.wall .message :focus-visible {
		outline-color: var(--empty-ink);
	}
	.message h1 {
		margin: 0 0 1rem;
		font-size: 1.75rem;
		font-weight: 750;
		letter-spacing: -0.03em;
	}
	.message ul {
		padding: 0;
		list-style: none;
	}
	.frame {
		display: flex;
		flex-direction: column;
		height: 100%;
	}
	.frame.list {
		flex-direction: column;
	}
	.frame.list .panel {
		width: auto;
		border-right: 0;
	}
	.panel {
		display: flex;
		flex: none;
		flex-direction: column;
	}
	/* Takes no room of its own: it lies on top of the list, which scrolls away under it. */
	.stage {
		position: relative;
		z-index: 3;
		height: 0;
	}
	.ground {
		box-sizing: border-box;
		padding: 0 var(--pad);
		background: var(--color-surface);
	}
	.ground.scrollable {
		overflow-x: auto;
		overflow-y: hidden;
	}
	.body {
		position: relative;
		flex: 1;
		min-height: 0;
		container: list / inline-size;
	}
	.key {
		display: flex;
		box-sizing: border-box;
		justify-content: space-between;
		margin: var(--lead) var(--rail) 0 0;
		padding: 0 0.5rem 0 var(--pad);
	}
	.key button {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-width: 44px;
		padding: 0 0.25rem;
		border: 0;
		background: none;
		color: var(--color-text-strong);
		font-size: 0.9375rem;
		font-weight: 600;
	}
	.key i {
		width: 14px;
		height: 14px;
		border-radius: 4px;
		background: var(--color-activities-other);
	}
	.key [data-sport='ride'] i {
		background: var(--color-activities-ride);
	}
	.key [data-sport='run'] i {
		background: var(--color-activities-run);
	}
	.key [data-sport='swim'] i {
		background: var(--color-activities-swim);
	}
	.key [data-sport='row'] i {
		background: var(--color-activities-row);
	}
	.key [aria-pressed='false'] {
		color: var(--color-muted);
		text-decoration: line-through;
	}
	.key [aria-pressed='false'] i {
		opacity: 0.25;
	}
	.today {
		position: absolute;
		z-index: 2;
		bottom: 14px;
		left: 50%;
		min-height: 44px;
		padding: 0 1.4rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-text-strong);
		color: var(--color-surface);
		font-weight: 700;
		box-shadow: 0 4px 16px var(--color-shadow);
		transform: translateX(-50%);
	}
	@container activities (min-width: 900px) {
		/* Blocks on the left, the list on the right: nothing has to shrink. */
		.frame {
			--rail: 76px;
			flex-direction: row;
		}
		.panel {
			box-sizing: border-box;
			width: clamp(340px, 37%, 40rem);
			border-right: 1px solid var(--color-border);
		}
		.stage {
			flex: 1;
			height: auto;
			min-height: 0;
		}
		.key {
			justify-content: flex-start;
			gap: 1.25rem;
			margin-top: 0;
			padding-top: 1rem;
		}
		.names {
			position: sticky;
			z-index: 1;
			top: 0;
			display: grid;
			grid-template-columns: 2.4rem 36px minmax(0, 1fr) var(--columns, 4.6rem 4.6rem);
			gap: 0.6rem;
			box-sizing: border-box;
			margin-right: var(--rail);
			padding: 0.7rem 0 0.5rem var(--pad);
			background: var(--color-surface);
			color: var(--color-muted);
			font-size: 0.9375rem;
			text-align: right;
			white-space: nowrap;
		}
		[class^='from-'] {
			display: none;
		}
	}
	/* As many columns as leave a title its room; ActivityRow has the same widths. */
	@container list (min-width: 647px) {
		.body > :global(*) {
			--columns: 4.6rem 4.6rem 6.3rem;
		}
		.from-647 {
			display: block;
		}
	}
	@container list (min-width: 729px) {
		.body > :global(*) {
			--columns: 4.6rem 4.6rem 6.3rem 4.6rem;
		}
		.from-729 {
			display: block;
		}
	}
	@container list (min-width: 813px) {
		.body > :global(*) {
			--columns: 4.6rem 4.6rem 6.3rem 4.6rem 4.6rem;
		}
		.from-813 {
			display: block;
		}
	}
	@container list (min-width: 999px) {
		.body > :global(*) {
			--columns: 4.6rem 4.6rem 6.3rem 5.9rem 4.6rem 4.6rem 4.6rem;
		}
		.from-999 {
			display: block;
		}
	}
</style>
