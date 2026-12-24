<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The Athlete hero of docs/prototypes/athlete/9-the-bottle.html: a bottle whose height is
	// fitness and whose fill is form, a shelf of the last twelve month-ends as a slider, and a
	// hand-drawn scene behind (a forest road for a ride, a track for a run). The bottle always
	// counts every sport's load; the sport switch drives the scene and the thresholds below.
	import { onMount } from 'svelte';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { PmcPoint } from '../../application/queries/progress';
	import Bottle from './Bottle.svelte';
	import {
		bottleFill,
		bottleSize,
		fittestEnd,
		forestScene,
		formStatus,
		monthEnds,
		shelfIndex,
		showNumber,
		trackScene,
		whenLabel,
		type ScenePart
	} from './bottle';

	let {
		days,
		today,
		sport,
		sports,
		onSport,
		error = null
	}: {
		/** The all-sports PMC days; null while the read is still running. */
		days: readonly PmcPoint[] | null;
		/** Today as a UTC day number. */
		today: number;
		sport: SportId;
		sports: readonly { id: SportId; label: string }[];
		onSport: (id: SportId) => void;
		error?: string | null;
	} = $props();

	const DAY = 86_400_000;
	const dateOf = (day: number) => new Date(day * DAY);
	const monthLong = (day: number) =>
		dateOf(day).toLocaleDateString(undefined, { month: 'long', timeZone: 'UTC' });
	const dayLabel = (day: number) =>
		dateOf(day).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});

	/* ---- the shelf and the selected month ---- */
	const ends = $derived(days ? monthEnds(days, today) : []);
	/** The picked month end; null follows the newest one, also as new data arrives. */
	let picked = $state<number | null>(null);
	const selIndex = $derived.by(() => {
		const at = picked === null ? -1 : ends.findIndex((d) => d.day === picked);
		return at < 0 ? ends.length - 1 : at;
	});
	const sel = $derived(selIndex >= 0 ? (ends[selIndex] ?? null) : null);
	const most = $derived(fittestEnd(ends));
	const status = $derived(formStatus(sel));
	const size = $derived(bottleSize(sel, most));
	const fill = $derived(bottleFill(sel));
	const when = $derived(whenLabel(sel, today, monthLong));

	function select(i: number) {
		if (!ends.length) return;
		const at = Math.min(Math.max(i, 0), ends.length - 1);
		picked = at === ends.length - 1 ? null : ends[at]!.day;
	}

	/* ---- the scene and the shelf geometry, measured from the DOM ---- */
	let tableEl = $state<HTMLElement>();
	let shelfSvgEl = $state<SVGElement>();
	let wide = $state(false);
	let sceneW = $state(0);
	let sceneH = $state(0);
	let shelfW = $state(0);
	const shelfH = $derived(wide ? 120 : 84);

	/** The scene ends where the shelf's bottles stand, or fills the hero while there is no shelf. */
	function measure() {
		if (!tableEl) return;
		const box = tableEl.getBoundingClientRect();
		const shelf = shelfSvgEl?.getBoundingClientRect();
		sceneW = tableEl.clientWidth;
		sceneH = shelf ? shelf.bottom - box.top + tableEl.scrollTop : box.height;
		shelfW = shelf?.width ?? 0;
	}

	// Follows the hero's own size and, once there is data, the shelf's: a resize, app notices
	// above the page and the arriving series all change one of the two.
	$effect(() => {
		const observer = new ResizeObserver(measure);
		if (tableEl) observer.observe(tableEl);
		if (shelfSvgEl) observer.observe(shelfSvgEl);
		return () => observer.disconnect();
	});

	onMount(() => {
		const mq = matchMedia('(min-width: 900px)');
		const onChange = () => (wide = mq.matches);
		mq.addEventListener('change', onChange);
		onChange();
		return () => mq.removeEventListener('change', onChange);
	});

	const world = $derived(sport === 'ride' ? 'ride' : sport === 'run' ? 'run' : null);
	const heroBg = $derived(world ? `var(--athlete-hero-${world})` : 'var(--color-surface)');
	const ink = $derived(world ? 'var(--athlete-ink)' : 'var(--color-text)');

	const sceneTokens: Record<string, Record<string, string>> = {
		ride: {
			hill: '--athlete-ride-hill',
			far: '--athlete-ride-far',
			ground: '--athlete-ride-ground',
			road: '--athlete-ride-road',
			marking: '--athlete-marking',
			trunk: '--athlete-ride-trunk',
			near: '--athlete-ride-near'
		},
		run: {
			sky: '--athlete-run-sky',
			ground: '--athlete-run-ground',
			track: '--athlete-run-track',
			lane: '--athlete-marking'
		}
	};
	const sceneParts = $derived(
		world && sceneW > 0 && sceneH > 0
			? world === 'ride'
				? forestScene(sceneW, sceneH)
				: trackScene(sceneW, sceneH)
			: []
	);
	const sceneFill = (part: ScenePart) =>
		world ? `var(${sceneTokens[world]![part.role]})` : 'none';

	/* ---- the shelf as one slider ---- */
	const step = $derived(ends.length ? shelfW / ends.length : 0);
	const shelfScale = (d: PmcPoint) =>
		Math.min((shelfH - 6) / 232, (step * 1.02) / 76) * bottleSize(d, most);
	const shelfLabel = (day: number) =>
		dateOf(day).toLocaleDateString(undefined, {
			month: step >= 44 ? 'short' : 'narrow',
			timeZone: 'UTC'
		});

	function move(event: PointerEvent) {
		const box = shelfSvgEl?.getBoundingClientRect();
		if (box) select(shelfIndex(event.clientX - box.left, box.width, ends.length));
	}
	function pointerdown(event: PointerEvent) {
		if (event.button !== 0) return;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		move(event);
	}
	function pointermove(event: PointerEvent) {
		if (event.buttons & 1) move(event);
	}
	function keydown(event: KeyboardEvent) {
		const count = ends.length;
		if (!count) return;
		const by: Record<string, number> = {
			ArrowLeft: -1,
			ArrowDown: -1,
			ArrowRight: 1,
			ArrowUp: 1,
			PageDown: -3,
			PageUp: 3
		};
		const to: Record<string, number> = { Home: 0, End: count - 1 };
		const months = by[event.key];
		const target = to[event.key] ?? (months === undefined ? undefined : selIndex + months);
		if (target === undefined) return;
		event.preventDefault();
		select(target);
	}
</script>

<section
	class="table"
	bind:this={tableEl}
	style:--hero-bg={heroBg}
	style:--hero-ink={ink}
	aria-label="Fitness, fatigue and form"
>
	<svg
		class="scene"
		aria-hidden="true"
		viewBox="0 0 {sceneW} {sceneH}"
		preserveAspectRatio="none"
		style:height="{sceneH}px"
	>
		{#each sceneParts as part, i (i)}
			<path d={part.d} fill={sceneFill(part)} />
		{/each}
	</svg>
	<div class="stage">
		<header class="top">
			<h1><span class="visually-hidden">Athlete: </span>{when}</h1>
			<fieldset class="sport">
				<legend class="visually-hidden">Sport</legend>
				{#each sports as option (option.id)}
					<label>
						<input
							type="radio"
							name="athlete-sport"
							value={option.id}
							checked={sport === option.id}
							onchange={() => onSport(option.id)}
							aria-label={option.label}
						/>
						<span>
							{#if option.id === 'ride'}
								<svg
									viewBox="0 0 24 24"
									width="22"
									height="22"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<circle cx="5.5" cy="16.5" r="3.5" /><circle cx="18.5" cy="16.5" r="3.5" /><path
										d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5h-6.5M14 6h2.5L15 9"
									/>
								</svg>
							{:else if option.id === 'run'}
								<svg
									viewBox="0 0 24 24"
									width="22"
									height="22"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<circle cx="14.5" cy="4.5" r="1.8" /><path
										d="M8 9.5 12 8l3 2.5 3 .5M12 8l-1.5 5.5 3.5 2.5-1 5M10.5 13.5 9 17l-4 .5"
									/>
								</svg>
							{:else}
								{option.label}
							{/if}
						</span>
					</label>
				{/each}
			</fieldset>
		</header>
		{#if error}
			<p class="state" role="alert">{error}</p>
		{:else if days === null}
			<p class="state" role="status">Loading…</p>
		{:else}
			<div class="show">
				<div class="says">
					<h2>{status.word}</h2>
					<p class="line">{status.line}</p>
					<dl>
						<div>
							<dt>Fitness</dt>
							<dd>{showNumber(sel?.ctl)}</dd>
						</div>
						<div>
							<dt>Fatigue</dt>
							<dd>{showNumber(sel?.atl)}</dd>
						</div>
						<div>
							<dt>Form</dt>
							<dd>{showNumber(sel?.tsb)}</dd>
						</div>
					</dl>
					{#if sel}
						<p class="as-of">{dayLabel(sel.day)} · not medical advice</p>
					{/if}
				</div>
				<svg
					class="bottle"
					viewBox="0 0 120 234"
					preserveAspectRatio="xMidYMax meet"
					aria-hidden="true"
				>
					<ellipse
						cx="60"
						cy="231"
						rx="50"
						ry="3.5"
						fill={ink}
						opacity=".18"
						style:transform="scaleX({size})"
					/>
					<g style:transform="scale({size})">
						<Bottle {fill} wave clipId="hero-bottle" />
					</g>
				</svg>
			</div>
			{#if ends.length}
				<div
					class="shelf"
					role="slider"
					tabindex="0"
					aria-label="Month"
					aria-valuemin={0}
					aria-valuemax={ends.length - 1}
					aria-valuenow={selIndex}
					aria-valuetext="{when}: {status.word}"
					onkeydown={keydown}
					onpointerdown={pointerdown}
					onpointermove={pointermove}
				>
					<svg bind:this={shelfSvgEl} viewBox="0 0 {shelfW} {shelfH}" aria-hidden="true">
						{#each ends as d, i (d.day)}
							{@const s = shelfScale(d)}
							<g transform="translate({step * (i + 0.5) - 60 * s} {shelfH - 232 * s}) scale({s})">
								<Bottle fill={bottleFill(d)} clipId="shelf-bottle-{i}" />
							</g>
						{/each}
					</svg>
					<p aria-hidden="true">
						{#each ends as d, i (d.day)}
							<span class:active={i === selIndex}>{shelfLabel(d.day)}</span>
						{/each}
					</p>
				</div>
			{/if}
		{/if}
	</div>
	{#if ends.length && !error}
		<details
			class="data"
			ontoggle={({ currentTarget }) => currentTarget.open && currentTarget.scrollIntoView()}
		>
			<summary>Table ({ends.length})</summary>
			<table>
				<caption>Fitness, fatigue and form at each month end, every sport's load added up</caption>
				<thead>
					<tr>
						<th scope="col">Month</th>
						<th scope="col">Fitness</th>
						<th scope="col">Fatigue</th>
						<th scope="col">Form</th>
					</tr>
				</thead>
				<tbody>
					{#each ends as d (d.day)}
						<tr>
							<th scope="row">{dayLabel(d.day)}</th>
							<td>{showNumber(d.ctl)}</td>
							<td>{showNumber(d.atl)}</td>
							<td>{showNumber(d.tsb)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</details>
	{/if}
</section>

<style>
	.table {
		--pad: 1.25rem;
		--shelf-h: 84px;
		position: relative;
		padding: 0.6rem var(--pad) 0;
		color: var(--hero-ink);
		background: var(--hero-bg);
		overflow-x: clip;
		isolation: isolate;
		transition: background-color 0.3s;
	}
	.stage {
		display: flex;
		flex-direction: column;
	}
	.scene {
		position: absolute;
		z-index: -1;
		inset: 0 0 auto;
		width: 100%;
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		min-height: 48px;
	}
	.top h1 {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		letter-spacing: 0;
	}
	.state {
		margin: 2rem 0;
		font-size: 1.0625rem;
	}
	/* The sport switch: round icon buttons, the checked one inked in. */
	.sport {
		display: flex;
		gap: 2px;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 99px;
		background: color-mix(in srgb, var(--athlete-glass) 55%, transparent);
	}
	.sport label {
		position: relative;
		display: flex;
	}
	.sport input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.sport span {
		display: grid;
		place-items: center;
		min-width: 44px;
		height: 44px;
		padding: 0 0.6rem;
		border-radius: 99px;
		font-weight: 600;
		color: var(--hero-ink);
	}
	.sport input:checked + span {
		background: var(--hero-ink);
		color: var(--athlete-glass);
	}
	.sport input:focus-visible + span {
		outline: 3px solid var(--hero-ink);
		outline-offset: 2px;
	}
	.show {
		position: relative;
		display: grid;
		grid-template-columns: 1fr 46%;
		height: 348px;
	}
	.says {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
	}
	.says h2 {
		margin: 0;
		font-size: 2.625rem;
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.04em;
	}
	.says .line {
		margin: 0.5rem 0 0;
		font-size: 1.0625rem;
	}
	.says dl {
		display: grid;
		gap: 0.35rem;
		margin: auto 0 0;
		padding-bottom: 1.25rem;
	}
	.says dl div {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
	}
	.says dd {
		order: -1;
		min-width: 3.25rem;
		margin: 0;
		font-size: 1.75rem;
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}
	.says dt {
		font-size: 1rem;
	}
	.as-of {
		margin: 0 0 0.75rem;
		font-size: 0.9rem;
		opacity: 0.85;
	}
	.bottle {
		align-self: end;
		justify-self: center;
		width: 100%;
		height: 100%;
		min-height: 0;
	}
	/* It grows and shrinks from where it stands; Bottle.svelte moves the drink along. */
	.bottle ellipse,
	.bottle g {
		transform-origin: 60px 232px;
		transition: transform 0.35s ease-out;
	}
	/* The shelf: bottles on the scene, month names on the page background below. */
	.shelf {
		position: relative;
		margin-inline: calc(var(--pad) * -1);
		padding: 0 0.75rem;
		background: linear-gradient(transparent 0 var(--shelf-h), var(--color-bg) var(--shelf-h));
		cursor: ew-resize;
		touch-action: pan-y;
	}
	.shelf:focus-visible {
		outline: 3px solid var(--hero-ink);
		outline-offset: -3px;
	}
	.shelf svg {
		display: block;
		width: 100%;
		height: var(--shelf-h);
		overflow: visible;
	}
	.shelf p {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		max-width: none;
		margin: 0;
		padding-block: 0.4rem 0.2rem;
		text-align: center;
		font-size: 0.875rem;
		font-weight: 500;
	}
	.shelf .active {
		font-weight: 750;
		text-decoration: underline;
		text-decoration-thickness: 3px;
		text-underline-offset: 5px;
		text-decoration-color: var(--athlete-drink);
	}
	/* The shelf's own numbers, one disclosure down (DESIGN.md "The bottle"). */
	.data {
		margin-inline: calc(var(--pad) * -1);
		padding: 0 var(--pad) 1rem;
		background: var(--color-bg);
		color: var(--color-text);
	}
	.data summary {
		box-sizing: border-box;
		min-height: 48px;
		padding-block: 0.75rem;
		line-height: 1.5rem;
		font-weight: 650;
		color: var(--action);
		cursor: pointer;
	}
	.data summary:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 3px;
	}
	.data table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	.data caption {
		text-align: start;
		font-weight: 650;
		padding-bottom: 0.5rem;
	}
	.data th,
	.data td {
		text-align: start;
		padding: 0.5rem 1rem 0.5rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	@media (min-width: 900px) {
		.table {
			--pad: 2rem;
			--shelf-h: 120px;
			padding-top: 1.5rem;
			overflow-y: auto;
			scroll-behavior: smooth;
		}
		/* The first screen, less the table's summary line; the opened table scrolls in below it. */
		.stage {
			min-height: calc(100% - 4rem);
		}
		.show {
			flex: 1 0 auto;
			height: auto;
			min-height: 20rem;
		}
		/* The words set the least height; the bottle takes what there is without asking for more. */
		.bottle {
			height: 0;
			min-height: 100%;
		}
		.says h2 {
			font-size: 4.5rem;
		}
		.says .line {
			font-size: 1.375rem;
		}
		.says dd {
			min-width: 5.5rem;
			font-size: 3rem;
		}
		.says dt {
			font-size: 1.25rem;
		}
		.shelf p {
			font-size: 1rem;
		}
	}
	@media (max-height: 720px) and (min-width: 900px) {
		.says h2 {
			font-size: 3rem;
		}
		.says .line,
		.says dt {
			font-size: 1.0625rem;
		}
		.says dd {
			min-width: 4rem;
			font-size: 2rem;
		}
	}
	@media (max-height: 700px) and (max-width: 899px) {
		.show {
			height: 288px;
		}
		.says h2 {
			font-size: 2.125rem;
		}
	}
</style>
