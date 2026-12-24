<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import '@fontsource-variable/gabarito';
	import { SPORTS } from '$lib/shared-kernel/sports';
	import RecordDisc from '$lib/contexts/riding/ui/record/RecordDisc.svelte';
	import Icon from '$lib/contexts/riding/ui/record/Icon.svelte';
	import type { RideDisc } from '$lib/contexts/riding/ui/record/ride-pieces';
	import type { ShelfRecord } from './shelf';

	/**
	 * The start shelf: "Up next" with the Ride/Run radios, the records on offer — each a disc at
	 * rest with a play button in its label, its name and one line — and the button that opens the
	 * sensors and options sheet, naming what is connected. Phones show one record and swipe;
	 * from 900 px they stand side by side; more than three scroll sideways, and the arrow keys
	 * move between the play buttons. While a start is busy every play button is disabled.
	 * The root also carries the `record` class, so base.css lets it fill the bleed cell.
	 */
	let {
		records,
		busy,
		sport = $bindable(),
		showSport,
		optionsLabel,
		onplay,
		onoptions
	}: {
		records: readonly ShelfRecord[];
		busy: boolean;
		sport: string;
		/** The radios hide when a planned session was opened. */
		showSport: boolean;
		/** What is connected: "KICKR Core, Heart rate", "Simulator" or "No sensors". */
		optionsLabel: string;
		onplay: (record: ShelfRecord) => void;
		onoptions: () => void;
	} = $props();

	/** The empty record: vinyl only. */
	const EMPTY: RideDisc = { pieces: [], total: 3600, at: null };

	/** Arrow keys move between the play buttons, as the shelf scrolls sideways. */
	function move(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const shelf = (event.currentTarget as HTMLElement).closest('.shelf');
		const buttons = [
			...(shelf?.querySelectorAll<HTMLButtonElement>('.hit') ?? [])
		].filter((button) => !button.disabled);
		const at = buttons.indexOf(event.currentTarget as HTMLButtonElement);
		if (at < 0) return;
		const next = buttons[at + (event.key === 'ArrowRight' ? 1 : -1)];
		if (!next) return;
		event.preventDefault();
		next.focus();
	}
</script>

<div class="record start">
	<div class="head">
		<h2>Up next</h2>
		{#if showSport}
			<div class="sports" role="radiogroup" aria-label="Sport">
				{#each Object.values(SPORTS) as option (option.id)}
					<label class="sport">
						<input
							type="radio"
							name="sport"
							value={option.id}
							checked={sport === option.id}
							onchange={() => (sport = option.id)}
						/>
						<span>{option.label}</span>
					</label>
				{/each}
			</div>
		{/if}
	</div>
	<div class="shelf" role="list">
		{#each records as record (record.id)}
			<div class="album" role="listitem">
				<div class="art">
					<RecordDisc
						disc={record.disc ?? EMPTY}
						road={record.road ?? false}
						ring={false}
						reading={null}
						label={{ value: '', sub: '' }}
						history={[]}
						count={0}
					/>
					<button
						type="button"
						class="hit"
						aria-label={`Start ${record.name}`}
						disabled={busy || !!record.reason}
						onclick={() => onplay(record)}
						onkeydown={move}
					>
						<Icon name="play" size={48} />
					</button>
				</div>
				<p class="meta">
					<b>{record.name}</b>
					<span>{record.line}</span>
				</p>
				{#if record.reason}<p class="reason" role="alert">{record.reason}</p>{/if}
			</div>
		{/each}
	</div>
	<button
		type="button"
		class="setup"
		aria-label={`Sensors and options: ${optionsLabel}`}
		onclick={onoptions}
	>
		<Icon name="tune" size={20} />
		{optionsLabel}
	</button>
</div>

<style>
	.start {
		container: start / size;
		height: 100%;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		padding: 0 0 0.375rem;
		background: var(--color-record-bg);
		color: var(--color-record-ink);
		font-family: 'Gabarito Variable', system-ui, sans-serif;
		font-variant-numeric: tabular-nums;
		/* The app's own components read these tokens; the record repaints them for itself. */
		--color-text: var(--color-record-ink);
		--color-text-strong: var(--color-record-ink);
		--color-muted: var(--color-record-muted);
		--color-surface: var(--color-record-panel);
		--color-border: var(--color-record-soft);
		--action: var(--color-record-ink);
		--color-on-action: var(--color-record-bg);
		--color-focus: var(--color-record-mark);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.125rem 1.375rem 0;
	}
	.head h2 {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 650;
	}
	.sports {
		display: flex;
		gap: 0.25rem;
		padding: 0.25rem;
		background: var(--color-record-key);
		border-radius: 0.875rem;
	}
	.sport {
		position: relative;
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0 1rem;
		border-radius: 0.625rem;
		color: var(--color-record-muted);
		font-size: 1rem;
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
	.shelf {
		display: flex;
		gap: 0.625rem;
		padding: 0.5rem 8%;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
	}
	.shelf::-webkit-scrollbar {
		display: none;
	}
	.album {
		flex: 0 0 100%;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto auto;
		scroll-snap-align: center;
		text-align: center;
		min-width: 0;
	}
	.art {
		position: relative;
		min-height: 0;
	}
	.hit {
		position: absolute;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		width: 6.5rem;
		height: 6.5rem;
		margin-top: 0.375rem;
		display: grid;
		place-items: center;
		border: 0;
		border-radius: 50%;
		background: var(--color-record-ink);
		color: var(--color-record-bg);
		cursor: pointer;
	}
	.hit:active:not(:disabled) {
		background: var(--color-record-muted);
	}
	.hit:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.hit:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: 3px;
	}
	.meta {
		margin: 0.375rem 0 0.25rem;
	}
	.meta b {
		display: block;
		font-size: 2.25rem;
		line-height: 1.05;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.meta span {
		display: block;
		margin-top: 0.375rem;
		font-size: 1.1875rem;
		color: var(--color-record-muted);
	}
	.reason {
		margin: 0 auto;
		max-width: 24rem;
		font-size: 1rem;
		color: var(--color-record-bad);
	}
	.setup {
		width: 100%;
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
	.setup:focus-visible {
		outline: 3px solid var(--color-record-mark);
		outline-offset: -3px;
	}
	@container start (min-width: 900px) {
		.start {
			padding: 2rem 2.5rem 1rem;
		}
		.shelf {
			padding: 0;
			gap: 2rem;
		}
		.album {
			flex: 1 1 0;
		}
		.meta b {
			font-size: clamp(2rem, 3.2cqw, 3.25rem);
		}
		.meta span {
			font-size: 1.375rem;
		}
		.hit {
			width: 8.25rem;
			height: 8.25rem;
		}
	}
	@container start (max-width: 380px) {
		.meta b {
			font-size: 1.75rem;
		}
		.meta span {
			font-size: 1rem;
		}
		.hit {
			width: 5rem;
			height: 5rem;
		}
	}
	@container start (max-height: 480px) {
		.head {
			padding-top: 0.25rem;
		}
		.head h2 {
			font-size: 1.125rem;
		}
		.shelf {
			padding: 0.25rem 1.25rem;
		}
		.album {
			flex: 1 1 0;
		}
		.meta b {
			font-size: 1.375rem;
		}
		.meta span {
			font-size: 0.9375rem;
			margin-top: 0;
		}
		.hit {
			width: 3.75rem;
			height: 3.75rem;
		}
		.setup {
			min-height: 2.75rem;
		}
	}
</style>
