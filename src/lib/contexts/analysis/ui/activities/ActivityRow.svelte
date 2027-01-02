<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		type ActivityListItemDto,
		type CalendarDay
	} from '../../application/queries/activity-calendar';
	import { activityTitle } from './activity-list';
	import { sportColor } from './blocks-canvas';
	import {
		dayShort,
		formatDistance,
		formatSpeed,
		formatTime,
		formatUp,
		mainValue,
		weekdayShort
	} from './labels';
	import SportIcon from '$lib/ui/SportIcon.svelte';
	import { messages } from '../messages';

	/**
	 * One activity as a link. In the month list (`log`) it shows its day and, where the list is
	 * wide, its numbers in columns. Elsewhere it carries its full date (`dated`), or none under a
	 * title that names the day (`day`).
	 */
	let {
		item,
		day,
		as = 'log'
	}: {
		/** The activity. */
		item: ActivityListItemDto;
		/** Its local day; null when the activity has no date. */
		day: CalendarDay | null;
		/** Where the row stands; it decides what is shown. */
		as?: 'log' | 'dated' | 'day';
	} = $props();
	const m = messages();

	/** The distance in kilometres; null when unknown. */
	const km = $derived(item.distanceM === null ? null : item.distanceM / 1000);
	/** The time in minutes; null when unknown. */
	const minutes = $derived(item.durationMinutes);
	/** The time in words. */
	const time = $derived(formatTime(minutes));
	/** Under the title: what the value on the right does not say already. */
	const more = $derived(
		[
			...(as === 'dated' ? [day ? dayShort(day) : m.no_date] : []),
			km === null ? item.kindLabel : time
		].join(', ')
	);
</script>

{#snippet cell(name: string, value: string, column: string)}
	<span class="cell {column}"><span class="visually-hidden">{name}</span> {value}</span>
{/snippet}

<a class={['row', { log: as === 'log' }]} href={resolve('/activity/[id]', { id: item.id })}>
	{#if as === 'log'}
		<span class="day">
			{#if day}<b>{Number(day.slice(8))}</b><small>{weekdayShort(day)}</small>{/if}
		</span>
	{/if}
	<span class="tile" data-sport={sportColor(item.sport)}>
		<SportIcon sport={item.sport} kind={item.kind} label={item.kindLabel} />
	</span>
	<span class="title">
		<b>{activityTitle(item)}</b>
		<small>
			{#if item.simulated}<span class="tag">{m.simulated}</span>{/if}
			<span class="more">{more}</span>
		</small>
	</span>
	<span class="value">{mainValue(km, minutes)}</span>
	{#if as === 'log'}
		{@render cell(m.stat_distance, formatDistance(km), 'distance')}
		{@render cell(m.stat_time, time, 'time')}
		{@render cell(m.stat_climbing, formatUp(item.elevationGainM), 'climbing')}
		{@render cell(m.stat_speed, formatSpeed(item.sport, item.avgSpeedKmh), 'speed')}
		{@render cell(
			m.stat_heart_rate,
			item.avgHr === null ? '--' : String(Math.round(item.avgHr)),
			'hr'
		)}
		{@render cell(
			m.stat_power,
			item.avgPower === null ? '--' : `${Math.round(item.avgPower)} W`,
			'power'
		)}
		{@render cell(m.stat_load, item.tss === null ? '--' : String(Math.round(item.tss)), 'load')}
	{/if}
</a>

<style>
	.row {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.7rem;
		box-sizing: border-box;
		width: 100%;
		height: var(--row, 60px);
		border-radius: 10px;
		color: var(--color-text-strong);
		font-weight: 400;
		line-height: 1.4;
		text-decoration: none;
	}
	.log {
		grid-template-columns: 2.4rem 40px minmax(0, 1fr) auto;
	}
	.row:hover {
		text-decoration: none;
	}
	.day {
		display: grid;
		line-height: 1.05;
	}
	.day b {
		font-size: 1.25rem;
		font-weight: 750;
	}
	small {
		color: var(--color-muted);
		font-size: 0.875rem;
	}
	.tile {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 11px;
		background: var(--color-activities-other);
		color: var(--color-activities-ink);
	}
	.tile[data-sport='ride'] {
		background: var(--color-activities-ride);
	}
	.tile[data-sport='run'] {
		background: var(--color-activities-run);
	}
	.tile[data-sport='swim'] {
		background: var(--color-activities-swim);
	}
	.tile[data-sport='row'] {
		background: var(--color-activities-row);
	}
	.title {
		display: grid;
		min-width: 0;
	}
	.title b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		font-weight: 650;
		line-height: 1.15;
		overflow-wrap: anywhere;
	}
	.title small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tag {
		margin-right: 0.35rem;
		padding: 0 0.4rem;
		border: 1px solid var(--color-control-border);
		border-radius: 6px;
	}
	.value,
	.cell {
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.value {
		font-weight: 700;
	}
	.cell {
		display: none;
	}
	.distance {
		font-weight: 700;
	}
	/* Beside the blocks: numbers in columns, as many as leave the title its room. */
	@container activities (min-width: 900px) {
		.log {
			grid-template-columns: 2.4rem 36px minmax(0, 1fr) var(--columns, 4.6rem 4.6rem);
			gap: 0.6rem;
		}
		.log:hover {
			background: var(--color-surface-sunken);
		}
		.log .tile {
			width: 36px;
			height: 36px;
		}
		.log :is(.value, .more) {
			display: none;
		}
		.distance,
		.time {
			display: block;
		}
	}
	/* Only then: without the blocks the row has no columns, however wide the list is. */
	@container activities (min-width: 900px) {
		@container list (min-width: 647px) {
			.climbing {
				display: block;
			}
		}
		@container list (min-width: 729px) {
			.load {
				display: block;
			}
		}
		@container list (min-width: 813px) {
			.power {
				display: block;
			}
		}
		@container list (min-width: 999px) {
			.speed,
			.hr {
				display: block;
			}
		}
	}
</style>
