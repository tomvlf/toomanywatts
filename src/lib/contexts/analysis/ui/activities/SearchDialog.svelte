<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import { onMount, untrack } from 'svelte';
	import { localDay, type ActivityListItemDto } from '../../application/queries/activity-calendar';
	import {
		COLUMNS,
		DEFAULT_COLUMNS,
		NO_FILTERS,
		SORTS,
		activeFilterCount,
		filterActivities,
		sortBy,
		type ColumnKey,
		type ListFilters,
		type Search,
		type SortId
	} from './activity-list';
	import ActivityRow from './ActivityRow.svelte';
	import ActivityTable from './ActivityTable.svelte';
	import { dayShort, formatCount } from './labels';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/** Find an activity by its words, dates, distance or climbing: rows on a phone, else a table. */
	let {
		items,
		search = $bindable(),
		columns = $bindable(),
		wide,
		close
	}: {
		/** All activities. */
		items: readonly ActivityListItemDto[];
		/** Kept by the page, so coming back shows the same results. */
		search: Search;
		/** The columns to show. */
		columns: ColumnKey[];
		/** Whether the page is wide. */
		wide: boolean;
		/** Closes the dialog. */
		close: () => void;
	} = $props();

	/** Rows shown at a time below 900 px. */
	const PAGE = 50;
	/** The box to type in. */
	let field = $state<HTMLInputElement>();
	/** Whether the limits are open. */
	let more = $state(untrack(() => activeFilterCount({ ...search.filters, search: '' }) > 0));
	/** The words and limits. */
	const filters = $derived(search.filters);
	/** The activities that match. */
	const found = $derived(filterActivities(items, filters, localDay));
	/** The same activities in the chosen order. */
	const rows = $derived(wide ? [] : sortBy(found, search.sort));
	/** Changes the words or a limit, and starts at the first page. */
	const set = (change: Partial<ListFilters>) =>
		(search = { ...search, filters: { ...filters, ...change }, shown: PAGE });
	/** Number input to filter value: empty or not a number means no limit. */
	const limit = (value: string) => {
		const parsed = Number.parseFloat(value);
		return Number.isFinite(parsed) ? parsed : null;
	};
	/** One removable chip per filter, so a filtered list never looks incomplete. */
	const chips = $derived.by(() => {
		const { from, to, minKm, maxKm, minElevation } = filters;
		/** The limits that are in use, with what takes each one away. */
		const active: { label: string; clear: Partial<ListFilters> }[] = [];
		if (from) active.push({ label: m.filter_from(dayShort(from)), clear: { from: null } });
		if (to) active.push({ label: m.filter_to(dayShort(to)), clear: { to: null } });
		if (minKm !== null) active.push({ label: m.filter_min_km(minKm), clear: { minKm: null } });
		if (maxKm !== null) active.push({ label: m.filter_max_km(maxKm), clear: { maxKm: null } });
		if (minElevation !== null)
			active.push({ label: m.filter_min_elev(minElevation), clear: { minElevation: null } });
		return active;
	});

	onMount(() => {
		const sheet = field?.closest('dialog');
		if (!sheet) return;
		sheet.scrollTop = search.top;
		/** Remembers how far the results were scrolled. */
		const scrolled = () => sheet.open && (search = { ...search, top: sheet.scrollTop });
		sheet.addEventListener('scroll', scrolled, { passive: true });
		return () => sheet.removeEventListener('scroll', scrolled);
	});
</script>

<Sheet title={m.search} large open inAddress first={() => field} onclose={close}>
	<div class="find">
		<input
			type="search"
			aria-label={m.search_activities}
			placeholder={m.search_placeholder}
			autocomplete="off"
			value={filters.search}
			bind:this={field}
			oninput={(event) => set({ search: event.currentTarget.value })}
		/>
		<button type="button" class="soft" aria-expanded={more} onclick={() => (more = !more)}>
			{m.filters}
		</button>
	</div>
	{#if more}
		<div class="filters">
			<label>
				{m.from}
				<input
					type="date"
					value={filters.from ?? ''}
					onchange={(event) => set({ from: event.currentTarget.value || null })}
				/>
			</label>
			<label>
				{m.to}
				<input
					type="date"
					value={filters.to ?? ''}
					onchange={(event) => set({ to: event.currentTarget.value || null })}
				/>
			</label>
			<label>
				{m.min_distance_km}
				<input
					type="number"
					inputmode="decimal"
					min="0"
					value={filters.minKm ?? ''}
					onchange={(event) => set({ minKm: limit(event.currentTarget.value) })}
				/>
			</label>
			<label>
				{m.max_distance_km}
				<input
					type="number"
					inputmode="decimal"
					min="0"
					value={filters.maxKm ?? ''}
					onchange={(event) => set({ maxKm: limit(event.currentTarget.value) })}
				/>
			</label>
			<label>
				{m.min_climbing_m}
				<input
					type="number"
					inputmode="numeric"
					min="0"
					value={filters.minElevation ?? ''}
					onchange={(event) => set({ minElevation: limit(event.currentTarget.value) })}
				/>
			</label>
		</div>
	{/if}
	{#if chips.length}
		<ul class="chips" aria-label={m.active_filters}>
			{#each chips as chip (chip.label)}
				<li>
					<button type="button" class="soft" onclick={() => set(chip.clear)}>
						{chip.label} <span aria-hidden="true">×</span><span class="visually-hidden">
							{m.remove_suffix}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="bar">
		<p role="status">{found.length ? formatCount(found.length) : m.no_matches}</p>
		{#if !found.length}
			<button type="button" class="soft" onclick={() => set(NO_FILTERS)}>{m.clear_all}</button>
		{:else if wide}
			<details>
				<summary>{m.columns}</summary>
				<div class="columns">
					{#each COLUMNS.filter((column) => !column.fixed) as column (column.key)}
						<label>
							<input
								type="checkbox"
								checked={columns.includes(column.key)}
								onchange={(event) =>
									(columns = event.currentTarget.checked
										? DEFAULT_COLUMNS.filter((key) => key === column.key || columns.includes(key))
										: columns.filter((key) => key !== column.key))}
							/>
							{column.long}
						</label>
					{/each}
				</div>
			</details>
		{:else}
			<select
				aria-label={m.sort}
				value={search.sort}
				onchange={(event) => (search = { ...search, sort: event.currentTarget.value as SortId })}
			>
				{#each SORTS as { id, label } (id)}<option value={id}>{label}</option>{/each}
			</select>
		{/if}
	</div>
	{#if found.length && wide}
		<ActivityTable
			items={found}
			label={m.results}
			{columns}
			filters={JSON.stringify(filters)}
			bind:place={() => search.table, (table) => (search = { ...search, table })}
		/>
	{:else if found.length}
		<ul class="rows" aria-label={m.results}>
			{#each rows.slice(0, search.shown) as item (item.id)}
				<li>
					<ActivityRow
						{item}
						day={item.recordedAt === null ? null : localDay(item.recordedAt)}
						as="dated"
					/>
				</li>
			{/each}
		</ul>
		{#if rows.length > search.shown}
			<button
				type="button"
				class="soft"
				onclick={() => (search = { ...search, shown: search.shown + PAGE })}
			>
				{m.show_more}
			</button>
		{/if}
	{/if}
</Sheet>

<style>
	.find {
		display: flex;
		gap: 0.5rem;
	}
	.find input {
		flex: 1;
		min-width: 0;
	}
	input:not([type='checkbox']) {
		width: 100%;
		min-height: 48px;
		border-radius: 14px;
		background: var(--color-surface);
		color: inherit;
	}
	.soft {
		min-height: 48px;
		border: 0;
		border-radius: 14px;
		background: var(--color-surface-sunken);
		color: var(--color-text-strong);
		font-weight: 600;
	}
	.filters {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(10rem, 100%), 1fr));
		gap: 0.75rem;
		margin-top: 1rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		font-size: 0.9375rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 48px;
		margin: 0.75rem 0;
	}
	.bar p {
		margin: 0;
		color: var(--color-muted);
	}
	details {
		position: relative;
	}
	summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 0.75rem;
		border-radius: 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.columns {
		position: absolute;
		z-index: 1;
		right: 0;
		width: 17rem;
		padding: 0.75rem 1rem;
		border: 1px solid var(--color-border);
		border-radius: 14px;
		background: var(--color-surface);
	}
	.columns label {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 40px;
	}
</style>
