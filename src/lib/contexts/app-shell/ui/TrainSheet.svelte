<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Sheet from '$lib/ui/Sheet.svelte';
	import type { Result } from '$lib/shared-kernel/types';
	import type { TrainToday } from '../application/queries/train-today';
	import { messages } from './messages';
	import NavIcon from './NavIcon.svelte';

	/**
	 * What the Train button opens: today's session, a ride without one, the Library and your Routes. Today is
	 * read each time the sheet opens and stands on top, so on a phone, where the sheet grows
	 * upwards, the other rows stay under the thumb when it arrives.
	 */
	let {
		open = $bindable(false),
		freeRide,
		readToday
	}: {
		/** Whether the sheet is open. */
		open?: boolean;
		/** "Free ride" or "Free run", for the sport last looked at: read on opening, it is not reactive. */
		freeRide: () => Readonly<{ label: string; sport: string }>;
		/** Asks the coach for today's session. */
		readToday: () => Promise<Result<TrainToday | null>>;
	} = $props();

	/** The active language's words; the layout re-mounts the sheet on a switch. */
	const m = messages();
	/** The name and sport of a ride without a plan, asked again each time the sheet opens. */
	const free = $derived.by(() => {
		void open;
		return freeRide();
	});
	/** Today's session; null while it is being read. */
	let today = $state.raw<Result<TrainToday | null> | null>(null);
	$effect(() => {
		if (!open) return;
		today = null;
		let live = true;
		void readToday()
			.catch((cause: unknown) => ({ ok: false as const, error: String(cause) }))
			.then((read) => {
				if (live) today = read;
			});
		return () => {
			live = false;
		};
	});

	/** The start screen is told what to show in page state, never in the address. */
	function start(event: MouseEvent, state: App.PageState, swimId: string | null = null) {
		event.preventDefault();
		open = false;
		void goto(swimId ? resolve('/pool/[id]', { id: swimId }) : resolve('/player'), { state });
	}
</script>

{#snippet row(icon: 'calendar' | 'free' | 'library' | 'routes', name: string, value = '')}
	<NavIcon name={icon} />
	<span class="name">{name}</span>
	<span class="value">{value}</span>
	<svg class="chevron" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
		<path d="M9 5l7 7-7 7" />
	</svg>
{/snippet}

<Sheet title={m.pages.train} bind:open>
	{#if today && !today.ok}
		<p role="alert">{phrase(m.train_read_fail(today.error))}</p>
	{/if}
	<ul>
		{#if today === null}
			<li aria-busy="true">
				<span class="row-loading">
					{@render row('calendar', m.day_today, '…')}
				</span>
			</li>
		{:else if today.ok && today.value}
			{const { line, planId, plannedSessionId, swimId } = $derived(today.value)}
			<li>
				<a
					href={swimId ? resolve('/pool/[id]', { id: swimId }) : resolve('/player')}
					onclick={(event) =>
						start(event, { plannedSession: { planId, plannedSessionId } }, swimId)}
				>
					{@render row('calendar', m.day_today, line)}
				</a>
			</li>
		{/if}
		<li>
			<a
				href={resolve('/player')}
				onclick={(event) => start(event, { sport: free.sport, free: true })}
			>
				{@render row('free', free.label)}
			</a>
		</li>
		<li>
			<a href={resolve('/library')} onclick={() => (open = false)}>
				{@render row('library', m.pages.library)}
			</a>
		</li>
		<li>
			<a href={resolve('/routes')} onclick={() => (open = false)}>
				{@render row('routes', m.pages.routes)}
			</a>
		</li>
	</ul>
</Sheet>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--color-border-soft);
	}
	a,
	.row-loading {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 60px;
		color: var(--color-text);
		text-decoration: none;
	}
	.row-loading {
		opacity: 0.5;
		cursor: default;
	}
	a:hover {
		text-decoration: none;
	}
	.name {
		flex: none;
	}
	.value {
		flex: 1;
		min-width: 0;
		text-align: right;
		font-weight: 500;
		color: var(--color-muted);
	}
	.chevron {
		flex: none;
		fill: none;
		stroke: var(--color-muted);
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
