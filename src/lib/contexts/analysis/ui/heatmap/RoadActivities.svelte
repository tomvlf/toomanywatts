<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { resolve } from '$app/paths';
	import { formatDate, formatKm } from '$lib/shared-kernel/format';
	import { SPORTS, sportName } from '$lib/shared-kernel/sports';
	import type { Result } from '$lib/shared-kernel/types';
	import type { ActivityOnRoad } from '../../application/dto';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	/** The activities that used the tapped road, newest first; each opens its own page. */
	let {
		found,
		onleave
	}: {
		/** Null while the lines are searched. */
		found: Result<readonly ActivityOnRoad[]> | null;
		/** Called when an activity is opened. */
		onleave: () => void;
	} = $props();

	/** The road past the front door has thousands; nobody scrolls through those at once. */
	const FIRST = 50;
	/** Whether all are shown. */
	let all = $state(false);
	/** The rows on the page. */
	const rows = $derived(found?.ok ? (all ? found.value : found.value.slice(0, FIRST)) : []);

	/** The address of an activity. */
	const page = (row: ActivityOnRoad) =>
		row.page === 'activity'
			? resolve('/activity/[id]', { id: row.id })
			: resolve('/tracks/[id]', { id: row.id });
</script>

{#if !found}
	<p role="status">{m.looking}</p>
{:else if !found.ok}
	<p role="alert">{phrase(found.error)}</p>
{:else if !found.value.length}
	<p role="status">{m.no_activities_here}</p>
{:else}
	<p class="count" role="status">
		{m.activities_count(found.value.length)}
	</p>
	<ul>
		{#each rows as row (row.id)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
				<a href={page(row)} onclick={onleave}>
					<span>
						{row.name ?? sportName(row.sport, SPORTS[row.sport]?.label ?? row.sport)}
						<small>{formatDate(row.at)}</small>
					</span>
					<b>{row.distanceM === null ? '--' : `${formatKm(row.distanceM)} km`}</b>
					<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
						<path d="m9 5 7 7-7 7" />
					</svg>
				</a>
			</li>
		{/each}
	</ul>
	{#if rows.length < found.value.length}
		<button type="button" onclick={() => (all = true)}>{m.show_all}</button>
	{/if}
{/if}

<style>
	p {
		margin: 0;
	}
	.count {
		color: var(--color-muted);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		border-bottom: 1px solid var(--color-border);
	}
	a {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 60px;
		color: inherit;
		text-decoration: none;
	}
	a:hover span {
		text-decoration: underline;
	}
	span {
		flex: 1;
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	small {
		display: block;
		color: var(--color-muted);
		font-size: 14px;
		font-weight: 400;
	}
	b {
		font-weight: 700;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	svg {
		flex: none;
		margin-inline-end: -4px;
		fill: none;
		stroke: var(--color-muted);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	button {
		width: 100%;
		margin-top: 1rem;
	}
</style>
