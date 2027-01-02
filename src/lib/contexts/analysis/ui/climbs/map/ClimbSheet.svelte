<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import { formatDate, formatNumber } from '$lib/shared-kernel/format';
	import { formatMetres } from '$lib/shared-kernel/units';
	import type { Result } from '$lib/shared-kernel/types';
	import Sheet from '$lib/ui/Sheet.svelte';
	import {
		ATHLETE_CLIMB_NAME_MAX,
		type AtlasClimb,
		type ClimbRoad,
		type ClimbTime
	} from '../../../application/dto';
	import { clock, percent } from '../palette';
	import Hill from './Hill.svelte';
	import HillSlider from './HillSlider.svelte';
	import { nameOf } from './words';
	import { messages } from '../../messages';

	/** The page's words. */
	const m = messages();

	/** One climb: its hill, its numbers, a name if it has none, and every time up it. */
	let {
		climb,
		onclose,
		onnamed,
		onwished,
		onstart
	}: {
		/** The climb. */
		climb: AtlasClimb;
		/** Closes the sheet. */
		onclose: () => void;
		/** Called after the name changed. */
		onnamed: () => Promise<void>;
		/** The climb is now on the athlete's list, or off it. */
		onwished: (wished: boolean) => void;
		/** Opens the Train page on this climb. */
		onstart: (road: ClimbRoad) => unknown;
	} = $props();

	/** Every time up this climb; null while it is read. */
	let times = $state.raw<Result<readonly ClimbTime[]> | null>(null);
	/** Heights measured on the athlete's own ride; null while they are read, or without any. */
	let measured = $state.raw<Int16Array | null>(null);
	/** The names of this climb in the storage. */
	const { id, climbId } = $derived(climb);
	$effect(() => {
		const [asked, ascent] = [id, climbId];
		let current = true;
		void (async () => {
			try {
				const app = await application();
				const [history, heights] = await Promise.all([
					app.climbAtlas.times(asked),
					ascent ? app.climbAtlas.heights(ascent) : null
				]);
				if (!current) return;
				times = history;
				measured = heights?.ok ? heights.value : null;
			} catch (cause) {
				if (current) times = { ok: false, error: String(cause) };
			}
		})();
		return () => (current = false);
	});
	/** The heights to draw: published ones, unless they come from a coarse grid of satellite heights. */
	const heights = $derived(
		climb.heights && !(climb.gainSampled && measured) ? climb.heights : measured
	);
	/**
	 * The road Start rides: the athlete's own ascent when its heights were measured, else the known
	 * climb. Null without any heights, and until the own ascent was looked for; then no button.
	 */
	const road = $derived.by((): ClimbRoad | null => {
		if (climbId && measured) return { kind: 'climb', id: climbId };
		return times && climb.heights ? { kind: 'catalog-climb', id } : null;
	});
	/** Whole metres with the unit. */
	const metres = (value: number) => `${formatNumber(Math.round(value))} m`;

	/** The times to show. */
	const list = $derived(times?.ok ? times.value : []);
	/** The longest time; its bar is the longest. */
	const slowest = $derived(Math.max(1, ...list.map(({ ms, late }) => (late ? 0 : (ms ?? 0)))));
	/** As the clock shows it: two equal best times are both the best. */
	const seconds = (ms: number) => Math.round(ms / 1000);
	/** Whether this is the best time. */
	const isBest = ({ ms, late }: ClimbTime) =>
		!late && ms !== null && climb.bestMs !== null && seconds(ms) === seconds(climb.bestMs);

	/* ---- a name of the athlete's own, or a place on the list ---- */
	let draft = $derived(climb.name ?? '');
	/** True while something is saved; the buttons are then off. */
	let saving = $state(false);
	/** What went wrong, in words. */
	let failed = $state('');
	/** Saves a change, and tells what went wrong. */
	async function run(change: () => Promise<Result<unknown>>, done: () => unknown) {
		if (saving) return;
		saving = true;
		failed = '';
		try {
			const saved = await change();
			if (saved.ok) await done();
			else failed = saved.error;
		} catch (cause) {
			failed = String(cause);
		} finally {
			saving = false;
		}
	}
	/** Changes the name. */
	const rename = (change: (climbId: string) => Promise<Result<unknown>>) =>
		climbId && run(() => change(climbId), onnamed);
	/** Puts the climb on the list, or takes it off. */
	function wish() {
		const wanted = !climb.wished;
		return run(
			async () => (await application()).climbAtlas.wish(id, wanted),
			() => onwished(wanted)
		);
	}
</script>

{#snippet row(time: ClimbTime)}
	{const { dateMs, ms, late } = $derived(time)}
	<span>{formatDate(dateMs)}</span>
	<i class={{ gold: isBest(time) }}>
		{#if !late && ms !== null}<s style:width="{(ms / slowest) * 100}%"></s>{/if}
	</i>
	<b>{clock(ms)}</b>
	<small>
		{#if isBest(time)}{m.best}{:else if late}{m.joined_late}{:else if ms !== null && climb.bestMs !== null}+{clock(
				ms - climb.bestMs
			)}{/if}
	</small>
{/snippet}

<Sheet title={nameOf(climb)} open inAddress {onclose}>
	{#if climb.side || climb.area}
		<p class="where">{[climb.side, climb.area?.name].filter(Boolean).join(', ')}</p>
	{/if}
	{#if heights}
		{#key heights}<HillSlider {heights} lengthM={climb.lengthM} />{/key}
	{:else}
		<div class="above"><Hill {climb} width={300} height={150} /></div>
	{/if}
	{#if road}<button class="go start" onclick={() => onstart(road)}>{m.start}</button>{/if}
	<dl class="facts">
		<div>
			<dt>{m.stat_length}</dt>
			<dd>{formatMetres(climb.lengthM)}</dd>
		</div>
		<div>
			<dt>{m.stat_up}</dt>
			<dd>
				{climb.gainM === null
					? '--'
					: climb.gainSampled
						? m.about_x(metres(climb.gainM))
						: metres(climb.gainM)}
			</dd>
		</div>
		<div>
			<dt>{m.stat_average}</dt>
			<dd>{climb.avgGrade === null ? '--' : percent(climb.avgGrade)}</dd>
		</div>
		<div>
			<dt>{m.stat_steepest}</dt>
			<dd>{climb.maxGrade === null ? '--' : percent(climb.maxGrade)}</dd>
		</div>
	</dl>
	{#if climb.own}
		<form
			onsubmit={(event) => {
				event.preventDefault();
				void rename(async (own) => (await application()).nameClimb(own, draft));
			}}
		>
			<label>
				{m.stat_name}
				<input
					autocomplete="off"
					required
					maxlength={ATHLETE_CLIMB_NAME_MAX}
					aria-describedby={failed ? 'climb-name-error' : undefined}
					bind:value={draft}
				/>
			</label>
			{#if failed}<p id="climb-name-error" role="alert">
					{phrase(m.couldnt_save_name(failed))}
				</p>{/if}
			<button class="go quiet" disabled={saving || !draft.trim() || draft.trim() === climb.name}>
				{m.save_name}
			</button>
			{#if climb.name}
				<button
					type="button"
					class="go quiet"
					disabled={saving}
					onclick={() => rename(async (own) => (await application()).removeClimbName(own))}
				>
					{m.remove_name}
				</button>
			{/if}
		</form>
	{:else if !climb.rides}
		<button class="go quiet wish" aria-pressed={climb.wished} aria-disabled={saving} onclick={wish}>
			{climb.wished ? m.on_your_list : m.want_to_ride}
		</button>
		{#if failed}<p class="failed" role="alert">{phrase(failed)}</p>{/if}
	{/if}
	{#if climb.rides}
		<dl class="duo">
			<div>
				<dt>{m.your_best}</dt>
				<dd>{clock(climb.bestMs)}</dd>
			</div>
			<div>
				<dt>{m.last_ride}</dt>
				<dd>{clock(list[0]?.ms ?? null)}</dd>
			</div>
		</dl>
		<h3>{m.your_times}</h3>
		{#if times && !times.ok}<p role="alert">{phrase(times.error)}</p>{/if}
		<ol class="times">
			{#each list as time (time.id)}
				{const { activityId } = $derived(time)}
				<li>
					{#if activityId}
						<a class="time" href={resolve('/activity/[id]', { id: activityId })}>
							{@render row(time)}
						</a>
					{:else}
						<div class="time">{@render row(time)}</div>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}
	{#if climbId}
		<a class="numbers" href={resolve('/climbs/[id]', { id: climbId })}>{m.all_numbers}</a>
	{:else if !climb.own}
		<a class="numbers" href={resolve('/named-climbs/[id]', { id })}>{m.all_numbers}</a>
	{/if}
</Sheet>

<style>
	.where {
		margin: 0;
		color: var(--color-muted);
	}
	.above {
		display: grid;
		place-items: center;
		margin-top: 1rem;
		border-radius: 18px;
		background: var(--color-climbs-land);
	}
	.above :global(svg) {
		max-width: 100%;
	}
	dl,
	dd,
	ol {
		margin: 0;
		padding: 0;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		margin-top: 1rem;
	}
	dt {
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	.facts dd {
		font-size: 1.1875rem;
		font-weight: 700;
		line-height: 1.25;
		white-space: nowrap;
	}
	dd,
	.time {
		font-variant-numeric: tabular-nums;
	}
	form {
		display: grid;
		gap: 0.75rem;
		margin-top: 1.25rem;
	}
	label {
		display: grid;
		gap: 0.25rem;
		font-weight: 600;
	}
	input {
		min-height: 50px;
		border-radius: 14px;
	}
	form p,
	.failed {
		margin: 0;
		color: var(--color-danger);
	}
	.start,
	.wish {
		width: 100%;
		margin-top: 1.25rem;
	}
	.wish[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.failed {
		margin-top: 0.75rem;
	}
	.duo {
		display: grid;
		grid-template-columns: 1fr 1fr;
		margin-top: 1.25rem;
		border-radius: 18px;
		background: var(--color-surface-sunken);
	}
	.duo div {
		padding: 0.8rem 1rem;
	}
	.duo dt {
		font-size: 1rem;
	}
	.duo dd {
		font-size: 1.75rem;
		font-weight: 750;
		line-height: 1.15;
		letter-spacing: -0.02em;
	}
	h3 {
		margin: 1.75rem 0 0.25rem;
		font-size: 1.125rem;
	}
	ol {
		list-style: none;
	}
	.time {
		display: grid;
		grid-template-columns: 6.5rem 1fr auto 4.2rem;
		align-items: center;
		gap: 0.6rem;
		min-height: 46px;
		color: var(--color-text);
		text-decoration: none;
		font-weight: 500;
	}
	i {
		height: 8px;
	}
	s {
		display: block;
		height: 100%;
		border-radius: 9px;
		background: var(--color-border-strong);
	}
	.gold s {
		background: var(--color-climbs-ridden);
	}
	small {
		color: var(--color-muted);
		font-size: 0.9375rem;
		font-weight: 600;
		text-align: end;
	}
	.numbers {
		margin-top: 1rem;
	}
</style>
