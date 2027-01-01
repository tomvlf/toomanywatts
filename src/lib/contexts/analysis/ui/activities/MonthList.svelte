<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { formatDate, formatNumber } from '$lib/shared-kernel/format';
	import { untrack } from 'svelte';
	import type { CalendarDay } from '../../application/queries/activity-calendar';
	import {
		formatClimb,
		formatKm,
		formatSpan,
		type Measured,
		type YearSummary
	} from './month-summary';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/**
	 * A year as month rows, newest first: distance, moving time, climbing, load and the
	 * days ridden. A row opens to split the month by kind; the month name opens the list
	 * filtered to that month.
	 */
	let {
		summary,
		selected,
		showMonth
	}: {
		/** The year. */
		summary: YearSummary;
		/** Its month starts open. */
		selected: CalendarDay;
		/** Called to show a month on the page. */
		showMonth: (first: CalendarDay) => void;
	} = $props();

	// Only the month selected on arrival starts open; later toggles are the reader's.
	let open = $state<string[]>(untrack(() => [`${selected.slice(0, 7)}-01`]));
	/** Opens or closes a month. */
	const toggle = (first: string) =>
		(open = open.includes(first) ? open.filter((entry) => entry !== first) : [...open, first]);
	/** The training load; "--" when unknown. */
	const loadText = (tss: number | null) => (tss === null ? '--' : formatNumber(tss));
</script>

{#snippet value(measured: Measured, text: string, unit: string)}
	<span class="value">
		{text}{#if measured.sum !== null && unit}<small>{unit}</small>{/if}
	</span>
	{#if measured.missing && measured.sum !== null}
		<span class="missing">{m.not_measured_count(measured.missing)}</span>
	{/if}
{/snippet}

{#if !summary.totals.activities}
	<p>{m.no_activities_in_year(summary.year)}</p>
{:else}
	<dl class="stats" aria-label={m.totals_of_year(String(summary.year))}>
		<div>
			<dt>{m.activities}</dt>
			<dd>{formatNumber(summary.totals.activities)}</dd>
		</div>
		<div>
			<dt>{m.stat_distance}</dt>
			<dd>
				{@render value(summary.totals.distanceM, formatKm(summary.totals.distanceM.sum), 'km')}
			</dd>
		</div>
		<div>
			<dt>{m.stat_moving_time}</dt>
			<dd>
				{@render value(
					summary.totals.movingSeconds,
					formatSpan(summary.totals.movingSeconds.sum),
					''
				)}
			</dd>
		</div>
		<div>
			<dt>{m.stat_elevation}</dt>
			<dd>
				{@render value(
					summary.totals.elevationGainM,
					formatClimb(summary.totals.elevationGainM.sum),
					'm'
				)}
			</dd>
		</div>
		<div>
			<dt>{m.stat_load}</dt>
			<dd>{@render value(summary.totals.tss, loadText(summary.totals.tss.sum), '')}</dd>
		</div>
	</dl>

	<div class="scroll" role="region" aria-label={m.months_of_year(String(summary.year))}>
		<table>
			<thead>
				<tr>
					<th scope="col">{m.month}</th>
					<th scope="col" class="num">{m.stat_dist_short}</th>
					<th scope="col" class="num">{m.stat_moving_time}</th>
					<th scope="col" class="num">{m.stat_elev_short}</th>
					<th scope="col" class="num">{m.stat_load}</th>
					<th scope="col">{m.active_days}</th>
					<th scope="col"><span class="visually-hidden">{m.by_kind}</span></th>
				</tr>
			</thead>
			<tbody>
				{#each summary.months as month (month.first)}
					{const name = $derived(formatDate(month.first, 'month'))}
					{const expanded = $derived(open.includes(month.first))}
					{const id = $derived(`kinds-${month.first}`)}
					<tr class={['month', { expanded }]}>
						<th scope="row">
							<button type="button" class="link" onclick={() => showMonth(month.first)}>
								{name}
							</button>
							<span class="sub">{m.activities_count(month.totals.activities)}</span>
						</th>
						<td class="num">
							{@render value(month.totals.distanceM, formatKm(month.totals.distanceM.sum), 'km')}
						</td>
						<td class="num">
							{@render value(
								month.totals.movingSeconds,
								formatSpan(month.totals.movingSeconds.sum),
								''
							)}
						</td>
						<td class="num">
							{@render value(
								month.totals.elevationGainM,
								formatClimb(month.totals.elevationGainM.sum),
								'm'
							)}
						</td>
						<td class="num">
							{@render value(month.totals.tss, loadText(month.totals.tss.sum), '')}
						</td>
						<td>
							<span class="days">
								<span class="strip" aria-hidden="true">
									{#each month.activeDays as active, index (index)}<i class={{ active }}></i>{/each}
								</span>
								<span>
									{month.activeCount}/{month.activeDays.length}<span class="visually-hidden">
										{m.days_with_activity}
									</span>
								</span>
							</span>
						</td>
						<td class="toggle">
							{#if month.kinds.length}
								<button
									type="button"
									aria-expanded={expanded}
									aria-controls={id}
									onclick={() => toggle(month.first)}
								>
									<svg
										class="chevron"
										aria-hidden="true"
										viewBox="0 0 24 24"
										width="20"
										height="20"
									>
										<path
											d="m6 9 6 6 6-6"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
										/>
									</svg>
									<span class="visually-hidden">{m.name_by_kind(name)}</span>
								</button>
							{/if}
						</td>
					</tr>
					{#if expanded && month.kinds.length}
						<tr class="detail" {id}>
							<td colspan="7">
								<table class="kinds">
									<caption class="visually-hidden">{m.name_by_kind_share(name)}</caption>
									<thead>
										<tr>
											<th scope="col">{m.stat_kind}</th>
											<th scope="col">{m.share_of_moving_time}</th>
											<th scope="col" class="num">{m.activities}</th>
											<th scope="col" class="num">{m.stat_dist_short}</th>
											<th scope="col" class="num">{m.stat_moving_time}</th>
											<th scope="col" class="num">{m.stat_elev_short}</th>
											<th scope="col" class="num">{m.stat_load}</th>
										</tr>
									</thead>
									<tbody>
										{#each month.kinds as kind (kind.label)}
											<tr>
												<th scope="row">{kind.label}</th>
												<td>
													<div class="share">
														{#if kind.share === null}
															--
														{:else}
															<span class="bar">
																<span class="fill" style:width="{kind.share * 100}%"></span>
															</span>
															<span class="percent">{Math.round(kind.share * 100)}%</span>
														{/if}
													</div>
												</td>
												<td class="num">{kind.totals.activities}</td>
												<td class="num">
													{@render value(
														kind.totals.distanceM,
														formatKm(kind.totals.distanceM.sum),
														'km'
													)}
												</td>
												<td class="num">
													{@render value(
														kind.totals.movingSeconds,
														formatSpan(kind.totals.movingSeconds.sum),
														''
													)}
												</td>
												<td class="num">
													{@render value(
														kind.totals.elevationGainM,
														formatClimb(kind.totals.elevationGainM.sum),
														'm'
													)}
												</td>
												<td class="num">
													{@render value(kind.totals.tss, loadText(kind.totals.tss.sum), '')}
												</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</td>
						</tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.5rem;
		margin: 0 0 1rem;
	}
	.stats dt {
		color: var(--color-muted);
		font-size: 0.85rem;
	}
	.stats dd {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	/* Positioned, so the visually hidden labels stay inside the scroller, not the sheet. */
	.scroll {
		position: relative;
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		text-align: left;
		padding: 0.5rem;
		border-bottom: 1px solid var(--color-border);
		vertical-align: middle;
	}
	thead th {
		background: var(--color-surface-sunken);
		color: var(--color-muted);
		font-size: 0.8rem;
		font-weight: 600;
		text-transform: uppercase;
		white-space: nowrap;
	}
	.num {
		text-align: right;
		white-space: nowrap;
	}
	.month th {
		font-weight: 400;
	}
	.month th .link {
		font-size: 1.05rem;
	}
	.sub,
	.missing {
		display: block;
		color: var(--color-muted);
		font-size: 0.85rem;
		font-weight: 400;
	}
	.value {
		font-weight: 600;
	}
	.value small {
		font-size: 0.75em;
		margin-left: 0.1em;
	}
	.link {
		background: none;
		border: 0;
		padding: 0;
		color: var(--action);
		text-decoration: underline;
		min-height: 44px;
		text-align: left;
	}
	.days {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--color-muted);
		white-space: nowrap;
	}
	.strip {
		display: none;
		gap: 1px;
	}
	.strip i {
		width: 4px;
		height: 1.25rem;
		border-radius: 1px;
		background: var(--color-border);
	}
	.strip i.active {
		background: var(--action);
	}
	.toggle {
		width: 3rem;
		text-align: center;
	}
	.toggle button {
		min-width: 48px;
		min-height: 48px;
		background: none;
		border: 0;
		color: var(--color-text-strong);
	}
	.chevron {
		display: block;
		margin: auto;
	}
	.toggle button[aria-expanded='true'] .chevron {
		transform: rotate(180deg);
	}
	.detail > td {
		padding: 0.5rem 0 1rem 1rem;
	}
	.kinds thead th {
		background: none;
	}
	.kinds th[scope='row'] {
		font-weight: 400;
		white-space: nowrap;
	}
	.share {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 8rem;
	}
	.bar {
		flex: 1;
		height: 1rem;
		border-radius: 0.5rem;
		background: var(--color-border);
		overflow: hidden;
	}
	.fill {
		display: block;
		height: 100%;
		background: var(--action);
	}
	.percent {
		min-width: 2.5rem;
		text-align: right;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (min-width: 720px) {
		.strip {
			display: flex;
		}
	}
</style>
