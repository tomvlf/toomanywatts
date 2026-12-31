<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { AtlasClimb } from '../../../application/dto';
	import { clock } from '../palette';
	import Hill from './Hill.svelte';
	import { factsOf, nameOf } from './words';
	import { messages } from '../../messages';

	/** The rows' words. */
	const m = messages();

	/** Climbs as rows: the hill, the name and the best time; more come as the end comes near. */
	let {
		climbs,
		of,
		label,
		onopen,
		onpoint
	}: {
		/** The climbs to show. */
		climbs: readonly AtlasClimb[];
		/** What the list shows, such as the search: another one starts at its first page. */
		of: unknown;
		/** What the list is, for people who hear the page. */
		label: string;
		/** Called to open a climb. */
		onopen: (climb: AtlasClimb) => void;
		/** Pointed at or focused, and null after that. */
		onpoint?: (climb: AtlasClimb | null) => void;
	} = $props();

	/** A screenful: more at once is a long task on a slow phone. */
	const PAGE = 10;
	/** How many rows are on the page now. */
	let shown = $derived.by(() => {
		void of;
		return PAGE;
	});
	/** Adds rows when the end of the list comes in view. */
	const end: Attachment = (node) => {
		const observer = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting) shown += PAGE;
		});
		observer.observe(node);
		return () => observer.disconnect();
	};
</script>

<ul aria-label={label}>
	{#each climbs.slice(0, shown) as climb (climb.id)}
		<li>
			<button
				type="button"
				data-climb={climb.id}
				onclick={() => onopen(climb)}
				onpointerenter={(event) => event.pointerType === 'mouse' && onpoint?.(climb)}
				onpointerleave={() => onpoint?.(null)}
				onfocus={() => onpoint?.(climb)}
				onblur={() => onpoint?.(null)}
			>
				<Hill {climb} />
				<span>
					<strong>{nameOf(climb)}</strong>
					<small>{factsOf(climb)}</small>
				</span>
				{#if climb.rides}
					<b><span class="visually-hidden">{m.best}</span> {clock(climb.bestMs)}</b>
				{:else if climb.wished}
					<svg
						viewBox="0 0 24 24"
						width="22"
						height="22"
						fill="currentColor"
						role="img"
						aria-label={m.on_your_list}
					>
						<path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4.5L6 21V4a1 1 0 0 1 1-1z" />
					</svg>
				{/if}
			</button>
		</li>
	{/each}
	{#if climbs.length > shown}
		{#key shown}<li class="end" {@attach end} aria-hidden="true"></li>{/key}
	{/if}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Reaches up over the last rows, so the next ones are there before the end is. */
	.end {
		height: 20rem;
		margin-top: -20rem;
		pointer-events: none;
	}
	button {
		display: grid;
		grid-template-columns: 64px 1fr auto;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 68px;
		padding: 0.25rem 0;
		border: 0;
		border-top: 1px solid var(--color-border);
		border-radius: 0;
		background: none;
		color: var(--color-text);
		font-weight: 500;
		text-align: start;
	}
	li:first-child button {
		border-top: 0;
	}
	button:focus-visible {
		outline-offset: -3px;
		border-radius: 12px;
	}
	span {
		min-width: 0;
	}
	strong {
		display: block;
		font-weight: 650;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	small {
		display: block;
		color: var(--color-muted);
		font-size: 0.9375rem;
		line-height: 1.35;
	}
	b {
		color: var(--color-climbs-ridden);
		font-size: 1.125rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
