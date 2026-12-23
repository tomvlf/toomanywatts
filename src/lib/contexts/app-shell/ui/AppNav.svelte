<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { asset, resolve } from '$app/paths';
	import NavIcon from './NavIcon.svelte';
	import { MORE_ITEMS, NAV_FOOTER, NAV_GROUPS, isCurrent, isMoreCurrent } from './nav';

	/**
	 * Desktop: a fixed sidebar with grouped links. Below 700 px the same nav becomes a bottom
	 * tab bar; links that are not tabs move into a modal More sheet, so each link exists once
	 * in the accessibility tree at any width. The native dialog closes on Escape and returns
	 * focus to the More button.
	 */
	let { pathname }: { pathname: string } = $props();
	let sheet = $state<HTMLDialogElement>();

	afterNavigate(() => sheet?.close());
	/** A click on the backdrop lands on the dialog itself, not on its panel. */
	const closeOnBackdrop = (event: MouseEvent) => {
		if (event.target === sheet) sheet?.close();
	};
</script>

<header class="topbar">
	<a class="brand" href={resolve('/')} aria-label="Home">
		<img src={asset('icons/192.png')} alt="" width="32" height="32" />
	</a>
</header>
<aside class="sidebar">
	<a class="brand" href={resolve('/')} aria-label="Home">
		<img src={asset('icons/192.png')} alt="" width="36" height="36" />
	</a>
	<nav aria-label="Main">
		{#each NAV_GROUPS as group (group.label)}
			<p class="group">{group.label}</p>
			<ul>
				{#each group.items as item (item.href)}
					<li class:more-only={!item.tab}>
						<a
							href={resolve(item.href)}
							aria-current={isCurrent(pathname, item.href) ? 'page' : undefined}
						>
							<NavIcon name={item.icon} /><span>{item.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/each}
		<ul class="footer">
			{#each NAV_FOOTER as item (item.href)}
				<li class="more-only">
					<a
						href={resolve(item.href)}
						aria-current={isCurrent(pathname, item.href) ? 'page' : undefined}
					>
						<NavIcon name={item.icon} /><span>{item.label}</span>
					</a>
				</li>
			{/each}
		</ul>
		<button
			type="button"
			class="more"
			class:current={isMoreCurrent(pathname)}
			aria-haspopup="dialog"
			aria-controls="more-sheet"
			onclick={() => sheet?.showModal()}
		>
			<NavIcon name="more" /><span>More</span>
		</button>
	</nav>
</aside>
<dialog
	id="more-sheet"
	class="sheet"
	aria-labelledby="more-title"
	bind:this={sheet}
	onclick={closeOnBackdrop}
>
	<div class="panel">
		<div class="sheet-head">
			<h2 id="more-title">More</h2>
			<button type="button" class="close" onclick={() => sheet?.close()}>Close</button>
		</div>
		<ul>
			{#each MORE_ITEMS as item (item.href)}
				<li>
					<a
						href={resolve(item.href)}
						aria-current={isCurrent(pathname, item.href) ? 'page' : undefined}
					>
						<NavIcon name={item.icon} /><span>{item.label}</span>
					</a>
				</li>
			{/each}
		</ul>
	</div>
</dialog>

<style>
	.brand {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 44px;
		font-weight: 850;
		font-size: 1.15rem;
		letter-spacing: -0.045em;
		text-decoration: none;
	}
	.brand img {
		border-radius: 9px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	nav a,
	.more,
	.sheet a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 44px;
		padding: 0 0.75rem;
		border-radius: 0.6rem;
		text-decoration: none;
		font-weight: 650;
	}
	.sidebar {
		background: var(--color-sidebar);
		color: var(--color-sidebar-link);
	}
	.sidebar :global(:focus-visible),
	.topbar :global(:focus-visible) {
		outline-color: var(--color-sidebar-focus);
	}
	.sidebar .brand,
	.topbar .brand {
		color: var(--color-sidebar-strong);
	}
	.sidebar a,
	.more {
		color: var(--color-sidebar-link);
	}
	.sidebar a:hover {
		color: var(--color-sidebar-strong);
		text-decoration: none;
	}
	.sidebar a[aria-current='page'],
	.more.current {
		background: var(--color-sidebar-active-bg);
		color: var(--color-sidebar-active-text);
	}
	.group {
		margin: 1.25rem 0.75rem 0.35rem;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-sidebar-muted);
	}
	.more {
		display: none;
		border: 0;
		background: transparent;
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}
	.topbar {
		display: none;
	}
	.sheet {
		display: none;
	}
	@media (min-width: 700px) {
		.sidebar {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 2;
			width: var(--sidebar-width);
			box-sizing: border-box;
			display: flex;
			flex-direction: column;
			padding: 1.5rem 1rem;
			overflow-y: auto;
			border-right: 1px solid var(--color-sidebar-line);
		}
		nav {
			display: flex;
			flex-direction: column;
			flex: 1;
		}
		.footer {
			margin-top: auto;
			padding-top: 1rem;
			border-top: 1px solid var(--color-sidebar-line);
		}
	}
	@media (max-width: 699px) {
		.topbar {
			display: flex;
			align-items: center;
			padding: 0.4rem 4%;
			background: var(--color-sidebar);
		}
		.sidebar {
			position: fixed;
			inset: auto 0 0 0;
			z-index: 2;
			padding-bottom: env(safe-area-inset-bottom);
			border-top: 1px solid var(--color-sidebar-line);
		}
		.sidebar > .brand,
		.group,
		.more-only {
			display: none;
		}
		nav {
			display: flex;
		}
		nav ul {
			display: contents;
		}
		nav li {
			flex: 1;
		}
		nav a,
		.more {
			flex: 1;
			flex-direction: column;
			justify-content: center;
			gap: 0.1rem;
			min-height: 3.5rem;
			padding: 0.25rem 0.1rem;
			border-radius: 0;
			font-size: 0.75rem;
		}
		nav li a {
			height: 100%;
			box-sizing: border-box;
		}
		.more {
			display: flex;
		}
		.sheet[open] {
			display: block;
			inset: auto 0 0 0;
			width: 100%;
			max-width: none;
			margin: 0;
			padding: 0;
			border: 0;
			border-radius: 1rem 1rem 0 0;
			background: var(--color-surface);
			color: var(--color-text);
		}
		.sheet::backdrop {
			background: var(--color-shadow);
		}
		.panel {
			padding: 1rem 4% calc(1rem + env(safe-area-inset-bottom));
		}
		.sheet-head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			margin-bottom: 0.5rem;
		}
		.sheet-head h2 {
			font-size: 1.25rem;
		}
		.close {
			background: transparent;
			color: var(--action);
			border-color: var(--color-control-border);
			min-height: 44px;
		}
		.sheet a {
			color: var(--color-text);
		}
		.sheet a[aria-current='page'] {
			background: var(--color-surface-sunken);
			color: var(--action);
		}
	}
</style>
