<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import BackButton from '$lib/ui/BackButton.svelte';
	import NavIcon from './NavIcon.svelte';
	import { messages } from './messages';
	import { PAGES, switchFor } from './nav';

	/**
	 * Above the page while the tab bar or the rail shows: the pages of this tab as a switch, and
	 * round buttons for what stands beside them. Settings and Privacy are one step deeper and get
	 * a way back. The sidebar of a wide screen links every page, so there this is gone.
	 * Read once at init: the layout re-mounts the pages when the language changes.
	 */
	let { pathname }: { pathname: string } = $props();
	const m = messages();
	/** The pages that belong together with the one on screen. */
	const group = $derived(switchFor(pathname));
</script>

{#if pathname === '/settings'}
	<nav class="page-switch" aria-label={m.page_switch_label(m.pages.settings)}>
		<BackButton href={resolve('/athlete')} />
		<a class="word" href={resolve('/privacy')}>{m.pages.privacy}</a>
	</nav>
{:else if pathname === '/privacy'}
	<nav class="page-switch" aria-label={m.page_switch_label(m.pages.settings)}>
		<BackButton href={resolve('/settings')} />
	</nav>
{:else if group}
	<nav class="page-switch" aria-label={m.page_switch_label(m.pages[group.pages[0]!])}>
		{#if group.pages.length > 1}
			<ul>
				{#each group.pages as id (id)}
					<li>
						<a
							href={resolve(PAGES[id].href)}
							aria-current={PAGES[id].href === pathname ? 'page' : undefined}
						>
							{m.pages[id]}
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#each group.side as id, index (id)}
			<a
				class="round"
				class:first={index === 0}
				href={resolve(PAGES[id].href)}
				aria-label={m.pages[id]}
			>
				<NavIcon name={id} />
			</a>
		{/each}
	</nav>
{/if}

<style>
	.page-switch {
		position: sticky;
		top: 0;
		z-index: 2;
		flex: none;
		display: flex;
		align-items: center;
		gap: 0.25rem;
		box-sizing: border-box;
		height: var(--switch-height);
		padding: 0 0.625rem;
		background: var(--color-bg);
	}
	/* Large text: the pages scroll sideways instead of pushing the buttons off the screen. */
	ul {
		display: flex;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: 99px;
		background: var(--color-surface-sunken);
	}
	a {
		color: var(--color-text);
		text-decoration: none;
	}
	a:hover {
		text-decoration: none;
	}
	ul a {
		padding: 0 0.85rem;
		border-radius: 99px;
		font-size: 0.9375rem;
		white-space: nowrap;
	}
	li,
	.word,
	.round {
		flex: none;
	}
	[aria-current] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	.word,
	.round.first {
		margin-left: auto;
	}
	.word,
	.round {
		background: var(--color-surface);
		border-radius: 99px;
	}
	.word {
		padding: 0 1rem;
	}
	.round {
		justify-content: center;
		width: 44px;
	}
	.page-switch :global(.back) {
		margin: 0;
		box-shadow: none;
	}
	@media (min-width: 1100px) {
		.page-switch {
			display: none;
		}
	}
</style>
