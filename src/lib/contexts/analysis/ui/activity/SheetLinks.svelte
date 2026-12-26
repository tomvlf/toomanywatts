<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
Links from an activity to the pages it belongs to, such as its workout or its climbs.
-->
<script lang="ts" module>
	/** One page something belongs to: what it is, its value there, and where a tap goes. */
	export type SheetLink = Readonly<{ name: string; value: string | null; href: string }>;
</script>

<script lang="ts">
	/** Rows that open the pages an activity belongs to (DESIGN.md "Getting around"). */
	let { label, links }: { label: string; links: readonly SheetLink[] } = $props();
</script>

<ul aria-label={label}>
	{#each links as { name, value, href } (href)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
			<a {href}>
				<span>{name}</span>
				{#if value}<b>{value}</b>{/if}
				<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
					<path d="m9 5 7 7-7 7" />
				</svg>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0 0 0.5rem;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--color-border);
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
		font-weight: 550;
		overflow-wrap: anywhere;
	}
	b {
		font-weight: 700;
		white-space: nowrap;
	}
	svg {
		flex: none;
		margin-inline: -4px;
		fill: none;
		stroke: var(--color-muted);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
