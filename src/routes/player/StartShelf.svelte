<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { showUsedSports, shownSports } from '$lib/composition';
	import { sportName } from '$lib/shared-kernel/sports';
	import { waterDrawing, type WaterDrawings } from '$lib/ui/art/water-load';
	import type { TrainWorld } from '$lib/ui/art/train.js';
	import { messages } from '$lib/contexts/riding/ui/messages';
	import RecordDisc from '$lib/contexts/riding/ui/record/RecordDisc.svelte';
	import Icon from '$lib/contexts/riding/ui/record/Icon.svelte';
	import type { RideDisc } from '$lib/contexts/riding/ui/record/ride-pieces';
	import type { ShelfRecord } from './shelf';
	import ShelfDisc from './ShelfDisc.svelte';

	/**
	 * The start shelf: "Up next" with the Ride/Run radios, the records on offer — each a disc at
	 * rest on its turntable, with a play button in its label, its name and one line — and the button
	 * that opens the sensors and options sheet, naming what is connected. Phones show one record and
	 * swipe; from 900 px, or on a phone on its side, they stand side by side; more than three scroll
	 * sideways with the next one peeking in, and the arrow keys move between the play buttons.
	 * While a start is busy every play button is disabled. The sizes are the prototype's
	 * (docs/prototypes/ride/p07-record.js, px / 16). The root is the size container, so what
	 * the queries change sits on `.stage` inside it: an element cannot query itself.
	 * The root also carries the `record` class, so base.css lets it fill the bleed cell.
	 * Each record's picture is ShelfDisc: the turntable and the arm are TRAIN of src/lib/ui/art.
	 */
	let {
		records,
		busy,
		loading = false,
		sport = $bindable(),
		showSport,
		optionsLabel,
		onplay,
		onoptions,
		above
	}: {
		/** The records to show. */
		records: readonly ShelfRecord[];
		/** True while a ride is being started; the buttons are then off. */
		busy: boolean;
		/** True while the shelf's records are still loading; shows a placeholder disc. */
		loading?: boolean;
		/** The chosen sport. */
		sport: string;
		/** The radios hide when a planned session was opened. */
		showSport: boolean;
		/** What is connected: "KICKR Core, Heart rate", "Simulator" or "No sensors". */
		optionsLabel: string;
		/** Starts a record. */
		onplay: (record: ShelfRecord) => void;
		/** Opens the sensors and options. */
		onoptions: () => void;
		/** Unsaved rides and messages, over the shelf. */
		above?: Snippet;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** The row of records on the page. */
	let shelf = $state<HTMLDivElement | null>(null);
	/** The width of the whole shelf; the wide layout starts at 900 px, as in the CSS. */
	let rootW = $state(0);
	/** How far the play buttons are scaled down to the drawn ones. */
	const scale = $derived(rootW >= 900 ? 0.66 : 0.8);
	/** What the label of a record shows, from what its play button starts. */
	const worldOf = (kind: ShelfRecord['kind']): TrainWorld | null => {
		// A row has its own worlds; they are fetched for a rower only.
		if (sport === 'row')
			return water?.[kind === 'free' ? 'machine' : kind === 'outside' ? 'river' : 'lake'] ?? null;
		return kind === 'workout' || kind === 'course' ? 'hills' : kind === 'free' ? 'room' : 'outside';
	};
	/** The drawings of the rowing worlds; null until they are read. */
	let water = $state.raw<WaterDrawings['train'] | null>(null);
	$effect(() => {
		if (sport === 'row') void waterDrawing(sport, 'train').then((read) => (water = read));
	});
	onMount(() => void showUsedSports());
	/** A new first record is what is up next: show it, wherever the shelf was scrolled. */
	const first = $derived(records[0]?.id);
	$effect(() => {
		if (first && shelf) shelf.scrollLeft = 0;
	});

	/** The sports this phone or trainer can record. */
	const recorded = $derived(shownSports.list.filter(({ records }) => records));
	/** The empty record: vinyl only. */
	const EMPTY: RideDisc = { pieces: [], total: 3600, at: null };

	/** Arrow keys move between the play buttons, as the shelf scrolls sideways. */
	function move(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const shelf = (event.currentTarget as HTMLElement).closest('.shelf');
		const buttons = [...(shelf?.querySelectorAll<HTMLButtonElement>('.hit') ?? [])].filter(
			(button) => !button.disabled
		);
		const at = buttons.indexOf(event.currentTarget as HTMLButtonElement);
		if (at < 0) return;
		const next = buttons[at + (event.key === 'ArrowRight' ? 1 : -1)];
		if (!next) return;
		event.preventDefault();
		next.focus();
	}
</script>

<div class="record start" bind:clientWidth={rootW}>
	<div class="stage">
		<div class="above">{@render above?.()}</div>
		<div class="head">
			<h2>{m.up_next}</h2>
			{#if showSport}
				<div class="sports" role="radiogroup" aria-label={m.sport}>
					{#each recorded as option (option.id)}
						<label class="sport">
							<input
								type="radio"
								name="sport"
								value={option.id}
								checked={sport === option.id}
								onchange={() => (sport = option.id)}
							/>
							<span>{sportName(option.id, option.label)}</span>
						</label>
					{/each}
				</div>
			{/if}
		</div>
		<div class={['shelf', { many: records.length > 3 }]} role="list" bind:this={shelf}>
			{#each records as record (record.id)}
				<div class="album" role="listitem">
					<ShelfDisc
						disc={record.disc}
						road={record.road ?? false}
						world={worldOf(record.kind)}
						name={record.name}
						{scale}
						disabled={busy || !!record.reason}
						onplay={() => onplay(record)}
						onkeydown={move}
					/>
					<p class="meta">
						<b title={record.name}>{record.name}</b>
						<span>{record.line}</span>
					</p>
					{#if record.reason}<p class="reason" role="alert">{phrase(record.reason)}</p>{/if}
				</div>
			{:else}
				{#if loading}
					<div class="album" role="listitem" aria-busy="true" aria-label={m.loading_rides}>
						<div class="art">
							<RecordDisc
								disc={EMPTY}
								road={false}
								ring={false}
								reading={null}
								label={{ value: '', sub: '' }}
								history={[]}
								count={0}
								flush
							/>
						</div>
						<p class="meta">
							<b class="loading-text">{m.loading}</b>
							<span></span>
						</p>
					</div>
				{/if}
			{/each}
		</div>
		<button
			type="button"
			class="setup"
			aria-label={m.sensors_options_label(optionsLabel)}
			onclick={onoptions}
		>
			<Icon name="tune" />
			<span>{optionsLabel}</span>
		</button>
	</div>
</div>

<style>
	.start {
		container: start / size;
		overflow-y: auto;
		background: var(--color-record-bg);
		color: var(--color-record-ink);
		font-variant-numeric: tabular-nums;
		line-height: 1.5;
		/* The app's own components read these tokens; the record repaints them for itself. */
		--color-text: var(--color-record-ink);
		--color-text-strong: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--color-surface: var(--color-record-panel);
		--color-border: var(--color-record-soft);
		--color-warn-soft: var(--color-record-panel);
		--color-warn-border: var(--color-record-soft);
		--color-warn-text: var(--color-record-ink);
		--color-danger: var(--color-record-bad);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	.stage {
		box-sizing: border-box;
		min-height: 100%;
		height: 100%;
		display: grid;
		grid-template:
			'above' auto
			'head' auto
			'shelf' minmax(0, 1fr)
			'setup' auto / minmax(0, 1fr);
		padding-bottom: 0.375rem;
	}
	/* An unsaved ride needs its room: the page scrolls rather than squeezing the records away. */
	.stage:has(.above > :global(section)) {
		height: auto;
		grid-template-rows: auto auto minmax(20rem, 1fr) auto;
	}
	.above {
		grid-area: above;
		min-width: 0;
		padding-inline: 1.375rem;
	}
	.head {
		grid-area: head;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.125rem 1.375rem 0;
	}
	.head h2 {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 650;
		letter-spacing: normal;
	}
	.sports {
		display: flex;
		background: var(--color-record-key);
		border-radius: 1.5rem;
	}
	.sport {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 3rem;
		padding: 0 1.125rem;
		border-radius: 1.5rem;
		color: var(--color-record-muted);
		font-size: 1.0625rem;
		font-weight: 600;
		cursor: pointer;
	}
	.sport input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.sport:has(input:checked) {
		background: var(--color-record-ink);
		color: var(--color-record-bg);
	}
	.sport:has(input:focus-visible) {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 2px;
	}
	/* The records share their rows, so a long name never makes one disc smaller than the next. */
	.shelf {
		grid-area: shelf;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 100%;
		grid-template-rows: minmax(0, 1fr) auto auto;
		column-gap: 0.625rem;
		padding: 0.5rem 8%;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}
	.album {
		grid-row: span 3;
		display: grid;
		grid-template-rows: subgrid;
		min-width: 0;
		scroll-snap-align: center;
		text-align: center;
	}
	.art {
		position: relative;
		min-height: 0;
	}
	.meta {
		margin: 0;
		max-width: none;
	}
	.meta b {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		padding-bottom: 0.1em;
		margin-bottom: -0.1em;
		font-size: 2.25rem;
		line-height: 1.05;
		font-weight: 700;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	.meta span {
		display: block;
		margin: 0.375rem 0 0.25rem;
		font-size: 1.1875rem;
		color: var(--color-record-muted);
	}
	.loading-text {
		opacity: 0.5;
	}
	@media (prefers-reduced-motion: no-preference) {
		.loading-text {
			animation: pulse 1.5s ease-in-out infinite;
		}
		@keyframes pulse {
			0%,
			100% {
				opacity: 0.5;
			}
			50% {
				opacity: 0.25;
			}
		}
	}
	.reason {
		margin: 0 auto;
		max-width: 24rem;
		font-size: 1rem;
		line-height: 1.3;
		color: var(--color-record-bad);
	}
	.setup {
		grid-area: setup;
		width: 100%;
		min-width: 0;
		min-height: 3.75rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.625rem;
		border: 0;
		background: none;
		color: var(--color-record-muted);
		font: inherit;
		font-size: 1.0625rem;
		cursor: pointer;
	}
	.setup span {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.setup:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: -3px;
	}
	@container start (min-width: 900px) {
		.stage {
			padding: 2rem 2.5rem 1rem;
		}
		.above,
		.head {
			padding: 0;
		}
		.shelf {
			grid-auto-columns: minmax(0, 1fr);
			column-gap: 2rem;
			padding: 0;
		}
		/* Three and a piece of the next one, so that it is seen to go on. */
		.shelf.many {
			grid-auto-columns: calc((100% - 6rem) / 3.25);
			scroll-snap-type: x proximity;
			scrollbar-width: thin;
			scrollbar-color: var(--color-record-soft) transparent;
		}
		.many .album {
			scroll-snap-align: start;
		}
		.meta b {
			font-size: clamp(2rem, 3.2cqw, 3.25rem);
		}
		.meta span {
			font-size: 1.375rem;
		}
	}
	/* The prototype has no heading here: the discs get the height, Ride and Run stand in the corner. */
	@container start (min-width: 900px) and (min-height: 600px) {
		.head {
			grid-area: shelf;
			z-index: 1;
			place-self: start end;
		}
		.head h2 {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	/* Three sports fill the line in every language: the records need the height more than the heading. */
	@container start (max-width: 28rem) {
		.head:has(.sport:nth-of-type(3)) {
			justify-content: center;
		}
		.head:has(.sport:nth-of-type(3)) h2 {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.sport {
			padding-inline: 1rem;
		}
	}
	/* A phone on its side: no heading, and Ride and Run beside the sensors. */
	@container start (max-height: 480px) {
		.stage {
			grid-template:
				'above above above' auto
				'shelf shelf shelf' minmax(0, 1fr)
				'head setup .' auto / 1fr minmax(0, auto) 1fr;
			padding: 0 0 0.375rem;
		}
		.stage:has(.above > :global(section)) {
			grid-template-rows: auto minmax(14rem, 1fr) auto;
		}
		.head {
			padding: 0 0 0 1.25rem;
		}
		.head h2 {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.shelf {
			grid-auto-columns: minmax(0, 1fr);
			column-gap: 0.625rem;
			padding: 0.25rem 1.25rem;
		}
		.shelf.many {
			grid-auto-columns: calc((100% - 1.875rem) / 3.25);
			scroll-snap-type: x proximity;
		}
		.meta b {
			font-size: 1.375rem;
		}
		.meta span {
			margin: 0;
			font-size: 1rem;
		}
		.setup {
			min-height: 3rem;
			padding-block: 0;
		}
	}
</style>
