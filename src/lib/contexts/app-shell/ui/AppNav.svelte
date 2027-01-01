<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import type { Result } from '$lib/shared-kernel/types';
	import type { TrainToday } from '../application/queries/train-today';
	import { messages } from './messages';
	import NavIcon from './NavIcon.svelte';
	import PageSwitch from './PageSwitch.svelte';
	import TrainSheet from './TrainSheet.svelte';
	import { NAV_FOOTER, NAV_GROUPS, PAGES, holds, isCurrent, type PageId } from './nav';

	/**
	 * Five tabs: a bar at the bottom of a phone, a rail on the left from 700 px. The large Train
	 * button in the middle opens a sheet; the pages of a tab stand in a switch above the page.
	 * From 1100 px a sidebar links every page instead. Only one of the two is ever displayed, so
	 * each link exists once in the accessibility tree.
	 */
	let {
		pathname,
		freeRide,
		readToday
	}: {
		/** The address of the page on screen. */
		pathname: string;
		/** The sport a ride without a plan would be, and its name. */
		freeRide: () => Readonly<{ label: string; sport: string }>;
		/** Asks the coach for today's session. */
		readToday: () => Promise<Result<TrainToday | null>>;
	} = $props();
	/** The active language's words; the layout re-mounts the navigation on a switch. */
	const m = messages();
	/** Whether the Train sheet is open. */
	let training = $state(false);
</script>

{#snippet link(id: PageId)}
	<a href={resolve(PAGES[id].href)} aria-current={isCurrent(pathname, id) ? 'page' : undefined}>
		<NavIcon name={id} /><span>{m.pages[id]}</span>
	</a>
{/snippet}

<nav class="sidebar" aria-label={m.nav_main}>
	<a class="brand" href={resolve('/')} aria-label={m.nav_start_page}>
		<img src={asset('icons/192.png')} alt="" width="36" height="36" />
	</a>
	{#each NAV_GROUPS as { pages, side } (pages[0])}
		<ul>
			{#each [...pages, ...side.filter((id) => id !== 'settings')] as id (id)}
				<li>{@render link(id)}</li>
			{/each}
		</ul>
	{/each}
	<ul class="footer">
		{#each NAV_FOOTER as id (id)}<li>{@render link(id)}</li>{/each}
	</ul>
</nav>

<nav class="tabs" aria-label={m.nav_main}>
	<ul>
		{#each NAV_GROUPS as group (group.pages[0])}
			{const id = $derived(group.pages[0])}
			{const here = $derived(holds(group, pathname))}
			<li>
				{#if id === 'train'}
					<button
						type="button"
						aria-label={m.nav_train}
						aria-haspopup="dialog"
						aria-current={here ? 'true' : undefined}
						onclick={() => (training = true)}
					>
						<NavIcon name="train" />
					</button>
				{:else}
					<a
						href={resolve(PAGES[id].href)}
						aria-current={here ? (PAGES[id].href === pathname ? 'page' : 'true') : undefined}
					>
						<NavIcon name={id} /><span>{m.pages[id]}</span>
					</a>
				{/if}
			</li>
		{/each}
	</ul>
</nav>
<TrainSheet bind:open={training} {freeRide} {readToday} />
<PageSwitch {pathname} />

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	nav {
		position: fixed;
		z-index: 3;
		box-sizing: border-box;
		background: var(--color-sidebar);
		color: var(--color-sidebar-link);
	}
	nav :global(:focus-visible) {
		outline-color: var(--color-sidebar-focus);
	}
	a {
		color: var(--color-sidebar-link);
		font-weight: 650;
		text-decoration: none;
	}
	a:hover {
		color: var(--color-sidebar-strong);
		text-decoration: none;
	}
	a[aria-current] {
		background: var(--color-sidebar-active-bg);
		color: var(--color-sidebar-active-text);
	}

	.tabs {
		inset: auto 0 0 0;
		padding-bottom: env(safe-area-inset-bottom);
		border-top: 1px solid var(--color-sidebar-line);
	}
	.tabs ul {
		display: flex;
	}
	.tabs li {
		flex: 1;
		display: grid;
	}
	.tabs a {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.1rem;
		min-height: 3.5rem;
		/* Five labels share the width, so large text grows only until they would touch. */
		font-size: min(0.75rem, max(12px, 4vw));
	}
	/* Stands out of the bar, in the bar's own strongest color; a ring when you are in Train. */
	.tabs button {
		place-self: center;
		display: grid;
		place-items: center;
		width: 52px;
		height: 52px;
		margin-top: -14px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: var(--color-sidebar-strong);
		color: var(--color-sidebar);
		box-shadow: 0 4px 12px var(--color-lift);
		cursor: pointer;
	}
	.tabs button[aria-current] {
		box-shadow:
			0 0 0 3px var(--color-sidebar),
			0 0 0 6px var(--color-sidebar-strong);
	}
	.tabs button :global(svg) {
		width: 26px;
		height: 26px;
	}
	.sidebar {
		display: none;
	}

	@media (min-width: 700px) {
		.tabs {
			inset: 0 auto 0 0;
			width: var(--sidebar-width);
			padding: 0 0 0 env(safe-area-inset-left);
			overflow-y: auto;
			border-top: 0;
			border-right: 1px solid var(--color-sidebar-line);
		}
		.tabs ul {
			flex-direction: column;
			height: 100%;
			max-height: 30rem;
		}
		.tabs button {
			margin-top: 0;
		}
	}
	@media (min-width: 1100px) {
		.tabs {
			display: none;
		}
		.sidebar {
			inset: 0 auto 0 0;
			display: flex;
			flex-direction: column;
			gap: 1rem;
			width: var(--sidebar-width);
			padding: 1.5rem 1rem;
			overflow-y: auto;
			border-right: 1px solid var(--color-sidebar-line);
		}
		.sidebar a {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			min-height: 44px;
			padding: 0 0.75rem;
			border-radius: 0.6rem;
		}
		.sidebar .brand {
			align-self: start;
			padding: 0;
		}
		.brand img {
			border-radius: 9px;
		}
		.footer {
			margin-top: auto;
			padding-top: 1rem;
			border-top: 1px solid var(--color-sidebar-line);
		}
	}
</style>
