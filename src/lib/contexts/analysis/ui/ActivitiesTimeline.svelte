<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { application, bus } from '$lib/composition';
	import { SPORTS } from '$lib/shared-kernel/sports';
	import {
		activityMinutes,
		columnsOf,
		buttonSpans,
		hereSpan,
		layoutBlocks,
		localDay,
		monthBoxes,
		offsetOf,
		itemAt,
		periodAt,
		periodItems,
		railDay,
		railIndex,
		railMarks,
		railMonths,
		stepPeriod,
		zoomIn,
		type ActivityListItemDto,
		type CalendarDay,
		type Sizes,
		type Unit,
		type View
	} from '../application/queries/activity-calendar';
	import { periodSummary } from './activities/month-summary';
	import {
		NO_FILTERS,
		activeFilterCount,
		filterActivities,
		sortActivities,
		type ColumnKey,
		type ListFilters
	} from './activities/activity-list';
	import {
		blockButtonName,
		formatCount,
		formatDistance,
		formatTime,
		formatTimePartial,
		periodName,
		summaryLine
	} from './activities/labels';
	import SportIcon from './activities/SportIcon.svelte';
	import '@fontsource-variable/figtree';

	/**
	 * The activities page as "Blocks and rail": week, month and year totals are always on
	 * top and are also the switch. Every activity is a block, as tall as it was long.
	 * Below the blocks lies everything you ever did, and a rail along the edge takes you
	 * to any month. One `day` decides everything (D1).
	 */

	const params = page.url.searchParams;
	const today = localDay(Date.now());
	const initialUnit = params.get('unit');
	const initialDay = params.get('day') ?? '';

	let unit = $state<Unit>(
		initialUnit === 'week' || initialUnit === 'month' || initialUnit === 'year'
			? initialUnit
			: 'week'
	);
	let day = $state<CalendarDay>(initialDay || today);
	let hold = $state(false);
	let items = $state<ActivityListItemDto[]>([]);
	let status = $state('Reading activities...');
	let error = $state('');
	let hiddenSports = new SvelteSet<string>();
	let searchOpen = $state(false);
	let numbersOpen = $state(false);
	let dayDialogOpen = $state(false);
	let dayDialogDate = $state<CalendarDay>('');
	let searchFilters = $state<ListFilters>({ ...NO_FILTERS });
	let searchSort = $state<{ key: ColumnKey; descending: boolean }>({ key: 'date', descending: true });
	let searchResultsLimit = $state(50);
	let root = $state<HTMLElement>();
	let scrollEl = $state<HTMLElement>();
	let canvasEl = $state<HTMLCanvasElement>();
	let railEl = $state<HTMLElement>();
	let searchDialogEl = $state<HTMLDialogElement>();
	let numbersDialogEl = $state<HTMLDialogElement>();
	let dayDialogEl = $state<HTMLDialogElement>();

	const locale = $derived(navigator.language || 'en-GB');

	// --- Data ---
	const visibleItems = $derived(items.filter((item) => !hiddenSports.has(item.sport)));
	const datedItems = $derived(periodItems(visibleItems, localDay));
	const period = $derived(periodAt(unit, day));
	const summary = $derived(periodSummary(visibleItems, period, localDay));
	const blocks = $derived(layoutBlocks(datedItems, period));
	const columns = $derived(columnsOf(period));
	const spans = $derived(buttonSpans(period));

	// Per-column time sums for block button labels
	const columnMinutes = $derived.by(() => {
		const sums = new Array(columns.length).fill(0);
		const hasTime = new Array(columns.length).fill(false);
		for (const item of datedItems) {
			if (item.simulated || item.day < period.from || item.day > period.to) continue;
			const idx =
				unit === 'year'
					? Number(item.day.slice(5, 7)) - 1
					: Math.round(
							(Date.parse(`${item.day}T00:00:00Z`) - Date.parse(`${period.from}T00:00:00Z`)) /
								86_400_000
							);
			if (idx >= 0 && idx < sums.length) {
				if (item.minutes !== null) {
					sums[idx] += item.minutes;
					hasTime[idx] = true;
				}
			}
		}
		return sums.map((sum, i) => (hasTime[i] ? sum : null));
	});

	// Per-button-span time sums (a button may cover multiple columns in month view)
	const spanMinutes = $derived.by(() => {
		return spans.map((span) => {
			let total = 0;
			let hasAny = false;
			for (let i = span.start; i < span.start + span.count; i++) {
				const m = columnMinutes[i];
				if (m !== null) {
					total += m;
					hasAny = true;
				}
			}
			return hasAny ? total : null;
		});
	});

	// List geometry
	const sizes: Sizes = { heading: 48, row: 64 };
	const boxes = $derived(monthBoxes(datedItems, sizes));
	const undatedItems = $derived(visibleItems.filter((item) => item.recordedAt === null));

	// --- List virtualization: only render rows for months near the viewport ---
	let scrollTop = $state(0);
	let viewportHeight = $state(800);
	const VIRTUAL_WINDOW = 600; // px above and below the viewport

	const visibleMonthIndexes = $derived.by(() => {
		const start = scrollTop - VIRTUAL_WINDOW;
		const end = scrollTop + viewportHeight + VIRTUAL_WINDOW;
		const indexes: number[] = [];
		for (let i = 0; i < boxes.length; i++) {
			const box = boxes[i];
			if (box.top + box.height >= start && box.top <= end) {
				indexes.push(i);
			}
		}
		return indexes;
	});

	// Rail
	const railMonthsList = $derived(railMonths(datedItems, today));
	const railMinutesMap = $derived.by(() => {
		const map = new SvelteMap<CalendarDay, number>();
		for (const item of datedItems) {
			if (item.simulated) continue;
			const month = `${item.day.slice(0, 7)}-01`;
			map.set(month, (map.get(month) ?? 0) + (item.minutes ?? 0));
		}
		return map;
	});
	const railHeight = $derived(400); // approximate; updated on resize
	const railMarksList = $derived(railMarks(railMonthsList, railMinutesMap, railHeight));
	// Sports present in the data
	const sports = $derived([...new Set(items.map((item) => item.sport))])
	const showSportButtons = $derived(sports.length > 1);

	// Summary line parts
	const summaryParts = $derived.by(() => {
		const s = summary.totals;
		return {
			distanceKm: s.distanceM.sum === null ? null : s.distanceM.sum / 1000,
			climbingM: s.elevationGainM.sum,
			count: s.activities
		};
	});

	const weekSummary = $derived(periodSummary(visibleItems, periodAt('week', day), localDay));
	const monthSummary = $derived(periodSummary(visibleItems, periodAt('month', day), localDay));
	const yearSummary = $derived(periodSummary(visibleItems, periodAt('year', day), localDay));

	const periodSummaries = $derived<
		{ unit: Unit; summary: ReturnType<typeof periodSummary> }[]
	>([
		{ unit: 'week', summary: weekSummary },
		{ unit: 'month', summary: monthSummary },
		{ unit: 'year', summary: yearSummary }
	]);

	// --- Search ---
	const searchResults = $derived.by(() => {
		const filtered = filterActivities(visibleItems, searchFilters, localDay);
		const sorted = sortActivities(filtered, searchSort.key, searchSort.descending);
		return sorted;
	});
	const searchResultsShown = $derived(searchResults.slice(0, searchResultsLimit));
	const searchFilterCount = $derived(activeFilterCount(searchFilters));

	// --- Numbers dialog: month breakdown for year view ---
	const yearMonthSummaries = $derived.by(() => {
		if (unit !== 'year') return [];
		const year = Number(day.slice(0, 4));
		const result: { month: string; label: string; summary: ReturnType<typeof periodSummary> }[] = [];
		for (let m = 1; m <= 12; m++) {
			const monthDay = `${year}-${String(m).padStart(2, '0')}-01`;
			const monthPeriod = periodAt('month', monthDay);
			const monthSummary = periodSummary(visibleItems, monthPeriod, localDay);
			if (monthSummary.totals.activities > 0 || monthDay.slice(0, 7) === today.slice(0, 7)) {
				result.push({
					month: monthDay,
					label: new Date(`${monthDay}T00:00:00Z`).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' }),
					summary: monthSummary
				});
			}
		}
		return result.reverse(); // newest first
	});

	// --- Data loading ---
	async function load() {
		try {
			const app = await application();
			const result = await app.activities();
			if (!result.ok) error = result.error;
			else {
				items = result.value;
				error = '';
			}
		} catch (cause) {
			error = `Cannot read activities: ${String(cause)}`;
		} finally {
			status = '';
		}
	}

	// --- State changes (section 5.2 table) ---
	function setView(next: Partial<View>) {
		if (next.unit !== undefined) unit = next.unit;
		if (next.day !== undefined) day = next.day;
		if (next.hold !== undefined) hold = next.hold;
	}

	function tapTotal(u: Unit) {
		setView({ unit: u });
	}

	function step(direction: -1 | 1) {
		const next = stepPeriod(period, direction);
		const target = direction < 0 ? next.from : next.to;
		setView({ day: target > today ? today : target, hold: true });
		scrollToDay(day);
	}

	function goToday() {
		setView({ day: today, hold: false });
		scrollToDay(today);
	}

	function tapColumn(index: number) {
		const span = columns[index];
		if (!span) return;
		const zoomed = zoomIn({ unit, day, hold }, span, today);
		if (zoomed) {
			setView(zoomed);
			scrollToDay(zoomed.day);
		} else {
			// Week view: open the day's activities
			openDay(span.from);
		}
	}

	function openDay(date: CalendarDay) {
		const dayItems = datedItems.filter((item) => item.day === date && !item.simulated);
		if (dayItems.length === 0) return;
		if (dayItems.length === 1) {
			goto(resolve('/activity/[id]', { id: dayItems[0].id }));
		} else {
			dayDialogDate = date;
			dayDialogOpen = true;
			tick().then(() => dayDialogEl?.showModal());
		}
	}

	function toggleSport(sport: string) {
		if (hiddenSports.has(sport)) hiddenSports.delete(sport);
		else hiddenSports.add(sport);
	}

	// --- Scrolling ---
	function scrollToDay(target: CalendarDay) {
		if (!scrollEl) return;
		const offset = offsetOf(boxes, sizes, datedItems, target);
		scrollEl.scrollTop = offset;
	}

	function onScroll() {
		if (!scrollEl) return;
		scrollTop = scrollEl.scrollTop;
		viewportHeight = scrollEl.clientHeight;
		if (hold) return;
		const y = scrollEl.scrollTop + sizes.row / 2;
		const index = itemAt(boxes, sizes, y);
		if (index >= 0 && index < datedItems.length) {
			const newDay = datedItems[index].day;
			if (newDay !== day) day = newDay;
		}
	}

	function clearHold() {
		hold = false;
	}

	// --- Rail ---
	function onRailPointer(event: PointerEvent) {
		if (!railEl) return;
		const rect = railEl.getBoundingClientRect();
		const y = event.clientY - rect.top;
		const index = railIndex(y, rect.height, railMonthsList.length);
		const month = railMonthsList[index];
		if (month) {
			const target = railDay(month, unit, today);
			setView({ day: target, hold: true });
			scrollToDay(target);
		}
	}

	function onRailKey(event: KeyboardEvent) {
		const currentIndex = railMonthsList.findIndex((m) => m.slice(0, 7) === day.slice(0, 7));
		let nextIndex: number;
		switch (event.key) {
			case 'ArrowDown':
				nextIndex = Math.min(railMonthsList.length - 1, currentIndex + 1);
				break;
			case 'ArrowUp':
				nextIndex = Math.max(0, currentIndex - 1);
				break;
			case 'PageDown':
				nextIndex = Math.min(railMonthsList.length - 1, currentIndex + 12);
				break;
			case 'PageUp':
				nextIndex = Math.max(0, currentIndex - 12);
				break;
			case 'Home':
				nextIndex = 0;
				break;
			case 'End':
				nextIndex = railMonthsList.length - 1;
				break;
			default:
				return;
		}
		event.preventDefault();
		const month = railMonthsList[nextIndex];
		if (month) {
			const target = railDay(month, unit, today);
			setView({ day: target, hold: true });
			scrollToDay(target);
		}
	}

	// --- Canvas drawing ---
	function drawBlocks() {
		if (!canvasEl) return;
		const ctx = canvasEl.getContext('2d');
		if (!ctx) return;
		const dpr = Math.min(3, window.devicePixelRatio || 1);
		const rect = canvasEl.getBoundingClientRect();
		canvasEl.width = rect.width * dpr;
		canvasEl.height = rect.height * dpr;
		ctx.scale(dpr, dpr);
		ctx.clearRect(0, 0, rect.width, rect.height);

		const styles = getComputedStyle(document.documentElement);
		const colors: Record<string, string> = {
			ride: styles.getPropertyValue('--color-activities-ride').trim(),
			run: styles.getPropertyValue('--color-activities-run').trim(),
			other: styles.getPropertyValue('--color-activities-other').trim()
		};

		// Group blocks by sport color and draw each as one path
		const bySport: Record<string, typeof blocks> = {};
		for (const block of blocks) {
			const key = block.sport === 'ride' || block.sport === 'run' ? block.sport : 'other';
			(bySport[key] ??= []).push(block);
		}

		for (const [sport, sportBlocks] of Object.entries(bySport)) {
			ctx.fillStyle = colors[sport] ?? colors.other;
			ctx.beginPath();
			for (const block of sportBlocks) {
				const x = block.left * rect.width;
				const w = block.width * rect.width;
				const h = Math.max(block.height * rect.height, block.unmeasured ? 4 : 1);
				const y = rect.height - (block.bottom + block.height) * rect.height;
				if (block.unmeasured) {
					ctx.rect(x, rect.height - 4, w, 4);
				} else {
					ctx.roundRect(x, y, w, h, [2, 2, 0, 0]);
				}
			}
			ctx.fill();
		}

		// Dark line under the blocks marking the days on screen
		const oldest = datedItems.at(-1)?.day ?? today;
		const newest = datedItems[0]?.day ?? today;
		const span = hereSpan(period, oldest, newest);
		if (span) {
			ctx.fillStyle = styles.getPropertyValue('--color-text-strong').trim();
			ctx.fillRect(span.left * rect.width, rect.height - 3, span.width * rect.width, 3);
		}
	}

	// --- URL state ---
	let urlTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		if (searchOpen || numbersOpen || dayDialogOpen) return;
		clearTimeout(urlTimer);
		urlTimer = setTimeout(() => {
			const state: Record<string, string> = {};
			if (unit !== 'week') state.unit = unit;
			if (day !== today) state.day = day;
			const query = Object.keys(state).length ? `?${new URLSearchParams(state)}` : '';
			const target = resolve('/activities') + query;
			if (target !== location.pathname + location.search) {
				history.replaceState(history.state, '', target);
			}
		}, 300);
	});

	// --- Lifecycle ---
	onMount(() => {
		void load();
		if (scrollEl) {
			scrollTop = scrollEl.scrollTop;
			viewportHeight = scrollEl.clientHeight;
		}
		const stop = bus.on('AnalysisQueueDrained', ({ analyzed }) => {
			if (analyzed) void load();
		});
		return stop;
	});

	$effect(() => {
		if (blocks.length >= 0 && canvasEl) {
			tick().then(drawBlocks);
		}
	});
</script>

<div class="activities-timeline" bind:this={root}>
	<header class="head">
		<div class="title-row">
			<h1>Activities</h1>
			<div class="nav-buttons">
				<button
					type="button"
					class="round"
					aria-label="Earlier {unit}"
					onclick={() => step(-1)}
				>
					‹
				</button>
				<button
					type="button"
					class="round"
					aria-label="Later {unit}"
					onclick={() => step(1)}
				>
					›
				</button>
				<button
					type="button"
					class="round"
					aria-label="Search"
					onclick={() => {
						searchOpen = true;
						tick().then(() => searchDialogEl?.showModal());
					}}
				>
					<span aria-hidden="true">🔍</span>
				</button>
				<button
					type="button"
					class="round today-button"
					aria-label="Today"
					onclick={goToday}
				>
					<span aria-hidden="true">●</span>
				</button>
			</div>
		</div>

		<div class="totals" role="group" aria-label="Period">
			{#each periodSummaries as { unit: u, summary: s } (u)}
				{@const p = periodAt(u, day)}
				{@const time = formatTimePartial(
					s.totals.movingSeconds.sum === null ? null : s.totals.movingSeconds.sum / 60,
					s.totals.movingSeconds.missing,
					locale
				)}
				<button
					type="button"
					class="total"
					aria-pressed={unit === u}
					aria-label={time.label}
					onclick={() => tapTotal(u)}
				>
					<span class="total-name">{periodName(p, today, locale)}</span>
					<span class="total-time">{time.text}</span>
				</button>
			{/each}
		</div>

		<button
			type="button"
			class="summary-line"
			onclick={() => {
				numbersOpen = true;
				tick().then(() => numbersDialogEl?.showModal());
			}}
		>
			{summaryLine(summaryParts, locale)}
			<span class="chevron" aria-hidden="true">›</span>
			<span class="visually-hidden">Numbers</span>
		</button>
	</header>

	<div class="body">
		{#if status}
			<p role="status" class="state">{status}</p>
		{:else if error}
			<div role="alert" class="state">
				<p>{error}</p>
				<button type="button" onclick={() => void load()}>Try again</button>
			</div>
		{:else if items.length === 0}
			<div class="state">
				<p>Your first activity goes here</p>
				<p class="links">
					<a href={resolve('/player')}>Record one</a>
					<a href={resolve('/settings#import')}>Import files</a>
					<a href={resolve('/settings#intervals')}>Connect Intervals.icu</a>
				</p>
			</div>
		{:else}
			<div class="stage">
				{#if showSportButtons}
					<div class="sport-buttons" role="group" aria-label="Sports">
						{#each sports as sport (sport)}
							<button
								type="button"
								class="sport-button"
								class:active={!hiddenSports.has(sport)}
								aria-pressed={!hiddenSports.has(sport)}
								onclick={() => toggleSport(sport)}
							>
								{SPORTS[sport]?.label ?? sport}
							</button>
						{/each}
					</div>
				{/if}
				<div class="blocks-area">
					<canvas bind:this={canvasEl} class="blocks-canvas" aria-hidden="true"></canvas>
					<div class="block-buttons">
						{#each spans as span, i (i)}
							{@const col = columns[span.start]}
							{@const lastCol = columns[span.start + span.count - 1] ?? col}
							<button
								type="button"
								class="block-button"
								style:left="{((span.start / columns.length) * 100).toFixed(4)}%"
								style:width="{((span.count / columns.length) * 100).toFixed(4)}%"
								aria-label={blockButtonName(unit, col.from, lastCol.to, spanMinutes[i], locale)}
								onclick={() => tapColumn(span.start)}
							></button>
						{/each}
					</div>
					<div class="column-labels" aria-hidden="true">
						{#each columns as col, i (i)}
							<span
								class="column-label"
								class:today={col.from === today}
								style:left="{((i / columns.length) * 100).toFixed(4)}%"
								style:width="{((1 / columns.length) * 100).toFixed(4)}%"
							>
								{unit === 'year'
									? new Date(`${col.from}T00:00:00Z`).toLocaleDateString(locale, { month: 'narrow', timeZone: 'UTC' })
									: unit === 'month'
										? Number(col.from.slice(8, 10))
										: new Date(`${col.from}T00:00:00Z`).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' })}
							</span>
						{/each}
					</div>
				</div>
			</div>

			<div
				class="scroll"
				bind:this={scrollEl}
				onscroll={onScroll}
				onwheel={clearHold}
				ontouchmove={clearHold}
				role="region"
				aria-label="Activities"
				tabindex="0"
			>
				{#each boxes as box, boxIndex (box.month)}
					{@const isVisible = visibleMonthIndexes.includes(boxIndex)}
					<section
						class="month-section"
						style:height="{box.height}px"
						aria-label={new Date(`${box.month}T00:00:00Z`).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
					>
						<h2 class="month-heading">
							{new Date(`${box.month}T00:00:00Z`).toLocaleDateString(locale, {
								month: 'long',
								...(box.month.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
								timeZone: 'UTC'
							})}
						</h2>
						{#if isVisible}
							{#each datedItems.slice(box.first, box.first + box.count) as item (item.id)}
								{@const dto = visibleItems.find((d) => d.id === item.id)}
								{#if dto}
									<a href={resolve('/activity/[id]', { id: item.id })} class="activity-row">
										<span class="row-day">{Number(item.day.slice(8, 10))}</span>
										<span
											class="row-icon"
											style:background={item.sport === 'ride'
												? 'var(--color-activities-ride)'
												: item.sport === 'run'
													? 'var(--color-activities-run)'
													: 'var(--color-activities-other)'}
										>
											<SportIcon sport={item.sport} kind={dto.kind} label={dto.kindLabel} />
										</span>
										<span class="row-title">{dto.name ?? dto.kindLabel}</span>
										<span class="row-time">
											{item.minutes !== null ? formatTime(item.minutes, locale) : '--'}
										</span>
										{#if item.simulated}
											<span class="row-tag">Simulated</span>
										{/if}
									</a>
								{/if}
							{/each}
						{/if}
					</section>
				{/each}
				{#if undatedItems.length}
					<section class="month-section" aria-label="No date">
						<h2 class="month-heading">No date</h2>
						{#each undatedItems as item (item.id)}
							<a href={resolve('/activity/[id]', { id: item.id })} class="activity-row">
								<span class="row-day">--</span>
								<span
									class="row-icon"
									style:background={item.sport === 'ride'
										? 'var(--color-activities-ride)'
										: item.sport === 'run'
											? 'var(--color-activities-run)'
											: 'var(--color-activities-other)'}
								>
									<SportIcon sport={item.sport} kind={item.kind} label={item.kindLabel} />
								</span>
								<span class="row-title">{item.name ?? item.kindLabel}</span>
								<span class="row-time">
									{activityMinutes(item) !== null ? formatTime(activityMinutes(item), locale) : '--'}
								</span>
							</a>
						{/each}
					</section>
				{/if}
			</div>

			<nav
				class="rail"
				bind:this={railEl}
				role="slider"
				aria-label="Month"
				aria-orientation="vertical"
				aria-valuetext={new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
				aria-valuemin={0}
				aria-valuemax={railMonthsList.length - 1}
				aria-valuenow={railMonthsList.findIndex((m) => m.slice(0, 7) === day.slice(0, 7))}
				tabindex="0"
				onpointerdown={onRailPointer}
				onkeydown={onRailKey}
			>
				{#each railMarksList as mark (mark.at)}
					{#if mark.year}
						<span
							class="rail-year"
							style:top="{(mark.at * 100).toFixed(4)}%"
						>
							{mark.year}
						</span>
					{:else}
						<span
							class="rail-tick"
							class:on={railMonthsList[mark.start]?.slice(0, 7) === day.slice(0, 7)}
							style:top="{(mark.at * 100).toFixed(4)}%"
							style:height="{Math.max(2, mark.length * 20).toFixed(0)}px"
						></span>
					{/if}
				{/each}
			</nav>
		{/if}
	</div>
</div>

<!-- Search dialog -->
<dialog bind:this={searchDialogEl} class="dialog search-dialog" onclose={() => (searchOpen = false)}>
	<div class="dialog-content search-content">
		<h2>Search</h2>
		<input
			type="search"
			class="search-input"
			placeholder="Title, sport, month, year..."
			autocomplete="off"
			value={searchFilters.search}
			oninput={(e) => (searchFilters = { ...searchFilters, search: e.currentTarget.value })}
		/>

		<details class="search-filters" open={searchFilterCount > 0}>
			<summary>Filters{searchFilterCount ? ` (${searchFilterCount})` : ''}</summary>
			<div class="filter-grid">
				<label>
					From
					<input
						type="date"
						value={searchFilters.from ?? ''}
						onchange={(e) => (searchFilters = { ...searchFilters, from: e.currentTarget.value || null })}
					/>
				</label>
				<label>
					To
					<input
						type="date"
						value={searchFilters.to ?? ''}
						onchange={(e) => (searchFilters = { ...searchFilters, to: e.currentTarget.value || null })}
					/>
				</label>
				<label>
					Min km
					<input
						type="number"
						inputmode="decimal"
						min="0"
						value={searchFilters.minKm ?? ''}
						onchange={(e) => {
							const v = e.currentTarget.value;
							searchFilters = { ...searchFilters, minKm: v ? Number(v) : null };
						}}
					/>
				</label>
				<label>
					Max km
					<input
						type="number"
						inputmode="decimal"
						min="0"
						value={searchFilters.maxKm ?? ''}
						onchange={(e) => {
							const v = e.currentTarget.value;
							searchFilters = { ...searchFilters, maxKm: v ? Number(v) : null };
						}}
					/>
				</label>
				<label>
					Min climbing (m)
					<input
						type="number"
						inputmode="numeric"
						min="0"
						value={searchFilters.minElevation ?? ''}
						onchange={(e) => {
							const v = e.currentTarget.value;
							searchFilters = { ...searchFilters, minElevation: v ? Number(v) : null };
						}}
					/>
				</label>
			</div>
			{#if searchFilterCount > 0}
				<button
					type="button"
					class="clear-filters"
					onclick={() => (searchFilters = { ...NO_FILTERS })}
				>
					Clear all
				</button>
			{/if}
		</details>

		<div class="search-sort">
			<label>
				Sort
				<select
					value={`${searchSort.key}:${searchSort.descending}`}
					onchange={(e) => {
						const [key, desc] = e.currentTarget.value.split(':');
						searchSort = { key: key as ColumnKey, descending: desc === 'true' };
					}}
				>
					<option value="date:true">Newest</option>
					<option value="date:false">Oldest</option>
					<option value="moving:true">Longest</option>
					<option value="distance:true">Farthest</option>
					<option value="elevation:true">Most climbing</option>
					<option value="load:true">Highest load</option>
				</select>
			</label>
		</div>

		<p class="search-count" role="status">
			{formatCount(searchResults.length, locale)}
			{#if searchResults.length > searchResultsShown.length}
				(showing {searchResultsShown.length})
			{/if}
		</p>

		{#if searchResultsShown.length === 0}
			<p class="search-empty">No matches</p>
		{:else}
			<ul class="search-results">
				{#each searchResultsShown as item (item.id)}
					<li>
						<a
							href={resolve('/activity/[id]', { id: item.id })}
							class="activity-row"
							onclick={() => searchDialogEl?.close()}
						>
							<span class="row-day">
								{item.recordedAt !== null
									? new Date(item.recordedAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
									: '--'}
							</span>
							<span
								class="row-icon"
								style:background={item.sport === 'ride'
									? 'var(--color-activities-ride)'
									: item.sport === 'run'
										? 'var(--color-activities-run)'
										: 'var(--color-activities-other)'}
							>
								<SportIcon sport={item.sport} kind={item.kind} label={item.kindLabel} />
							</span>
							<span class="row-title">{item.name ?? item.kindLabel}</span>
							<span class="row-time">
								{activityMinutes(item) !== null ? formatTime(activityMinutes(item), locale) : '--'}
							</span>
							{#if item.simulated}
								<span class="row-tag">Simulated</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
			{#if searchResults.length > searchResultsShown.length}
				<button
					type="button"
					class="load-more"
					onclick={() => (searchResultsLimit += 50)}
				>
					Show more
				</button>
			{/if}
		{/if}

		<form method="dialog">
			<button>Close</button>
		</form>
	</div>
</dialog>

<!-- Numbers dialog -->
<dialog bind:this={numbersDialogEl} class="dialog numbers-dialog" onclose={() => (numbersOpen = false)}>
	<div class="dialog-content">
		<h2>{periodName(period, today, locale)}</h2>
		<dl class="numbers-grid">
			<dt>Time</dt>
			<dd>{formatTime(summary.totals.movingSeconds.sum === null ? null : summary.totals.movingSeconds.sum / 60, locale)}{summary.totals.movingSeconds.missing > 0 ? '+' : ''}</dd>
			<dt>Distance</dt>
			<dd>{formatDistance(summary.totals.distanceM.sum === null ? null : summary.totals.distanceM.sum / 1000, locale)}{summary.totals.distanceM.missing > 0 ? '+' : ''}</dd>
			<dt>Climbing</dt>
			<dd>{summary.totals.elevationGainM.sum === null ? '--' : `${Math.round(summary.totals.elevationGainM.sum).toLocaleString(locale)} m`}{summary.totals.elevationGainM.missing > 0 ? '+' : ''}</dd>
			<dt>Load</dt>
			<dd>{summary.totals.tss.sum === null ? '--' : Math.round(summary.totals.tss.sum).toLocaleString(locale)}{summary.totals.tss.missing > 0 ? '+' : ''}</dd>
			<dt>Active days</dt>
			<dd>{summary.activeDays.size}</dd>
			<dt>Activities</dt>
			<dd>{formatCount(summary.totals.activities, locale)}</dd>
		</dl>
		{#if summary.totals.movingSeconds.missing > 0 || summary.totals.distanceM.missing > 0 || summary.totals.elevationGainM.missing > 0 || summary.totals.tss.missing > 0}
			<p class="measured-note">
				{#if summary.totals.movingSeconds.missing > 0}
					{summary.totals.activities - summary.totals.movingSeconds.missing} of {summary.totals.activities} measured time
				{/if}
			</p>
		{/if}
		{#if unit === 'year' && yearMonthSummaries.length > 0}
			<h3>Months</h3>
			<ul class="month-breakdown">
				{#each yearMonthSummaries as { month, label, summary: ms } (month)}
					<li>
						<button
							type="button"
							class="month-link"
							onclick={() => {
								setView({ unit: 'month', day: month, hold: true });
								numbersDialogEl?.close();
								scrollToDay(month);
							}}
						>
							{label}
						</button>
						<span class="month-stats">
							{formatTime(ms.totals.movingSeconds.sum === null ? null : ms.totals.movingSeconds.sum / 60, locale)}
							· {formatCount(ms.totals.activities, locale)}
						</span>
					</li>
				{/each}
			</ul>
		{:else if summary.kinds.length}
			<h3>By kind</h3>
			<ul class="kind-list">
				{#each summary.kinds as kind (kind.label)}
					<li>
						<span>{kind.label}</span>
						<span>{formatTime(kind.totals.movingSeconds.sum === null ? null : kind.totals.movingSeconds.sum / 60, locale)}</span>
						{#if kind.share !== null}
							<span class="share">{Math.round(kind.share * 100)}%</span>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		<form method="dialog">
			<button>Close</button>
		</form>
	</div>
</dialog>

<!-- Day dialog (multiple activities on one day) -->
<dialog bind:this={dayDialogEl} class="dialog day-dialog" onclose={() => (dayDialogOpen = false)}>
	<div class="dialog-content">
		<h2>
			{new Date(`${dayDialogDate}T00:00:00Z`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
		</h2>
		<ul class="day-list">
			{#each datedItems.filter((item) => item.day === dayDialogDate && !item.simulated) as item (item.id)}
				{@const dto = visibleItems.find((d) => d.id === item.id)}
				{#if dto}
					<li>
						<a href={resolve('/activity/[id]', { id: item.id })} class="activity-row">
							<span
								class="row-icon"
								style:background={item.sport === 'ride'
									? 'var(--color-activities-ride)'
									: item.sport === 'run'
										? 'var(--color-activities-run)'
										: 'var(--color-activities-other)'}
							>
								<SportIcon sport={item.sport} kind={dto.kind} label={dto.kindLabel} />
							</span>
							<span class="row-title">{dto.name ?? dto.kindLabel}</span>
							<span class="row-time">
								{item.minutes !== null ? formatTime(item.minutes, locale) : '--'}
							</span>
						</a>
					</li>
				{/if}
			{/each}
		</ul>
		<form method="dialog">
			<button>Close</button>
		</form>
	</div>
</dialog>

<style>
	.activities-timeline {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		margin: 0;
		font-family: 'Figtree Variable', system-ui, sans-serif;
		background: var(--color-surface);
		container-type: inline-size;
	}

	.head {
		flex: none;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		background: var(--color-surface);
		border-bottom: 1px solid var(--color-border);
		z-index: 2;
	}

	.title-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	h1 {
		font-size: 1.5rem;
		margin: 0;
		letter-spacing: -0.03em;
	}

	.nav-buttons {
		display: flex;
		gap: 0.5rem;
	}

	.round {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: none;
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		font-size: 1.25rem;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.round:hover {
		background: var(--color-border);
	}

	.totals {
		display: flex;
		gap: 0.5rem;
	}

	.total {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 0.75rem 0.5rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		color: var(--color-text);
		cursor: pointer;
		min-height: 64px;
	}

	.total[aria-pressed='true'] {
		background: var(--color-text-strong);
		color: var(--color-surface);
		border-color: var(--color-text-strong);
	}

	.total-name {
		font-size: 0.8rem;
		font-weight: 600;
	}

	.total-time {
		font-size: 1.1rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.summary-line {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		min-height: 36px;
		padding: 0.5rem 0.75rem;
		border: none;
		border-radius: 0.5rem;
		background: var(--color-surface-sunken);
		color: var(--color-muted);
		font-size: 0.9rem;
		cursor: pointer;
		text-align: left;
	}

	.summary-line:hover {
		background: var(--color-border);
	}

	.chevron {
		margin-left: auto;
	}

	.body {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}

	.state {
		padding: 2rem;
		text-align: center;
		color: var(--color-muted);
	}

	.state .links {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin-top: 1rem;
	}

	.stage {
		flex: none;
		background: var(--color-surface);
		border-bottom: 1px solid var(--color-border);
		padding: 0.5rem 1rem 0;
		z-index: 1;
	}

	.sport-buttons {
		display: flex;
		gap: 0.5rem;
		padding-bottom: 0.5rem;
	}

	.sport-button {
		padding: 0.35rem 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 1rem;
		background: var(--color-surface);
		color: var(--color-muted);
		font-size: 0.8rem;
		cursor: pointer;
		min-height: 32px;
	}

	.sport-button.active {
		background: var(--color-text-strong);
		color: var(--color-surface);
		border-color: var(--color-text-strong);
	}

	.blocks-area {
		position: relative;
		height: 160px;
	}

	.blocks-canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.block-buttons {
		position: absolute;
		inset: 0;
	}

	.block-button {
		position: absolute;
		top: 0;
		bottom: 0;
		border: none;
		background: transparent;
		cursor: pointer;
		padding: 0;
	}

	.block-button:hover {
		background: var(--color-shadow-soft);
	}

	.column-labels {
		position: absolute;
		bottom: -1.25rem;
		left: 0;
		right: 0;
		height: 1.25rem;
		pointer-events: none;
	}

	.column-label {
		position: absolute;
		text-align: center;
		font-size: 0.7rem;
		color: var(--color-muted);
	}

	.column-label.today {
		font-weight: 700;
		color: var(--color-text-strong);
	}

	.scroll {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding-top: 1.5rem;
		scroll-padding-top: 1.5rem;
	}

	.month-section {
		contain: strict;
	}

	.month-heading {
		position: sticky;
		top: 0;
		height: 48px;
		display: flex;
		align-items: center;
		padding: 0 1rem;
		margin: 0;
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--color-muted);
		background: var(--color-surface);
		border-bottom: 1px solid var(--color-border);
		z-index: 1;
	}

	.activity-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		height: 64px;
		padding: 0 1rem;
		color: var(--color-text);
		text-decoration: none;
		border-bottom: 1px solid var(--color-border-soft);
	}

	.activity-row:hover {
		background: var(--color-surface-sunken);
	}

	.row-day {
		width: 2rem;
		text-align: center;
		font-weight: 700;
		font-size: 0.9rem;
		color: var(--color-muted);
		flex: none;
	}

	.row-icon {
		width: 36px;
		height: 36px;
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
		color: var(--color-activities-ink);
	}

	.row-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}

	.row-time {
		font-variant-numeric: tabular-nums;
		color: var(--color-muted);
		font-size: 0.85rem;
		flex: none;
	}

	.row-tag {
		font-size: 0.7rem;
		padding: 0.15rem 0.4rem;
		border-radius: 4px;
		background: var(--color-surface-sunken);
		color: var(--color-muted);
		flex: none;
	}

	.rail {
		position: absolute;
		top: 170px;
		right: 0;
		bottom: 0;
		width: 48px;
		cursor: pointer;
		touch-action: none;
		z-index: 2;
	}

	.rail-tick {
		position: absolute;
		right: 4px;
		width: 8px;
		height: 2px;
		background: var(--color-border);
		border-radius: 1px;
	}

	.rail-tick.on {
		background: var(--color-text-strong);
		width: 16px;
	}

	.rail-year {
		position: absolute;
		right: 28px;
		font-size: 0.65rem;
		font-weight: 700;
		color: var(--color-muted);
		transform: translateY(-50%);
		white-space: nowrap;
		pointer-events: none;
	}

	/* Dialogs */
	.dialog {
		border: none;
		border-radius: 1rem;
		padding: 0;
		max-width: 90vw;
		max-height: 85dvh;
		background: var(--color-surface);
		color: var(--color-text);
		box-shadow: var(--color-shadow);
	}

	.dialog::backdrop {
		background: var(--color-shadow);
	}

	.dialog-content {
		padding: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		max-height: 85dvh;
		overflow-y: auto;
	}

	.dialog h2 {
		margin: 0;
		font-size: 1.25rem;
	}

	.dialog h3 {
		margin: 0.5rem 0 0;
		font-size: 1rem;
		color: var(--color-muted);
	}

	.dialog-hint {
		color: var(--color-muted);
		font-size: 0.9rem;
	}

	/* Search dialog */
	.search-content {
		width: min(92vw, 600px);
	}

	.search-input {
		width: 100%;
		box-sizing: border-box;
		min-height: 48px;
		padding: 0.75rem 1rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.5rem;
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		font-size: 1rem;
	}

	.search-filters {
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		padding: 0.75rem;
	}

	.search-filters summary {
		cursor: pointer;
		font-weight: 600;
		color: var(--color-text-strong);
	}

	.filter-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
		margin-top: 0.75rem;
	}

	.filter-grid label {
		display: grid;
		gap: 0.25rem;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--color-muted);
	}

	.filter-grid input {
		min-height: 44px;
		padding: 0.5rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.375rem;
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
		box-sizing: border-box;
		width: 100%;
	}

	.clear-filters {
		margin-top: 0.75rem;
		background: none;
		border: none;
		color: var(--action);
		text-decoration: underline;
		cursor: pointer;
		font: inherit;
		min-height: 44px;
	}

	.search-sort {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.search-sort label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 600;
		color: var(--color-muted);
		font-size: 0.85rem;
	}

	.search-sort select {
		min-height: 44px;
		padding: 0.5rem;
		border: 1px solid var(--color-control-border);
		border-radius: 0.375rem;
		background: var(--color-surface);
		color: var(--color-text);
		font: inherit;
	}

	.search-count {
		margin: 0;
		color: var(--color-muted);
		font-size: 0.85rem;
	}

	.search-empty {
		text-align: center;
		color: var(--color-muted);
		padding: 2rem;
	}

	.search-results {
		list-style: none;
		padding: 0;
		margin: 0;
		max-height: 50dvh;
		overflow-y: auto;
	}

	.load-more {
		width: 100%;
		min-height: 44px;
		margin-top: 0.5rem;
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		cursor: pointer;
		font: inherit;
		font-weight: 600;
	}

	.numbers-grid {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.5rem 1rem;
		margin: 0;
	}

	.numbers-grid dt {
		color: var(--color-muted);
		font-weight: 600;
	}

	.numbers-grid dd {
		margin: 0;
		text-align: right;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}

	.kind-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.kind-list li {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--color-border-soft);
	}

	.kind-list .share {
		color: var(--color-muted);
		font-size: 0.85rem;
	}

	.measured-note {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-muted);
		font-style: italic;
	}

	.month-breakdown {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.month-breakdown li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--color-border-soft);
	}

	.month-link {
		background: none;
		border: none;
		padding: 0;
		color: var(--action);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		text-decoration: underline;
		min-height: 44px;
	}

	.month-stats {
		color: var(--color-muted);
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.day-list {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Wide screens: head and stage form a left panel, list beside it */
	@container (min-width: 900px) {
		.activities-timeline {
			flex-direction: row;
		}

		.head {
			width: clamp(340px, 37%, 40rem);
			border-bottom: none;
			border-right: 1px solid var(--color-border);
			overflow-y: auto;
		}

		.body {
			flex: 1;
		}

		.stage {
			display: none;
		}

		.blocks-area {
			height: 200px;
		}
	}
</style>
