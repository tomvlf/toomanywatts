<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { CardState } from './live-values';
	import SettingIcon, { type SettingIconName } from './SettingIcon.svelte';

	/**
	 * One source or destination on the Settings map. The card is a link to its panel, so
	 * nothing is sent, fetched or changed from the map itself; `control` holds the one
	 * exception, a device's own switch. FlowMap reads `data-wire` to draw the line.
	 */
	let {
		icon,
		title,
		panel,
		state,
		action,
		control
	}: {
		/** The picture on the card. */
		icon: SettingIconName;
		/** The name on the card. */
		title: string;
		/** The id of the panel the card opens. */
		panel: string;
		/** What the card says about its state. */
		state: CardState;
		/** The verb shown on the card. */
		action?: string;
		/** A switch on the card itself. */
		control?: Snippet;
	} = $props();
</script>

<li class={['card', { on: state.on }]} data-wire={state.on ? 'on' : 'off'}>
	<a href="#{panel}" aria-haspopup="dialog">
		<SettingIcon name={icon} />
		<span class="what">
			<span class="title">{title}</span>
			<span class={['text', { problem: state.problem }]}>{state.text}</span>
		</span>
		{#if action}<span class="action">{action}</span>{/if}
	</a>
	{#if control}{@render control()}{/if}
</li>

<style>
	.card {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 76px;
		min-width: 0;
		border-radius: 1rem;
		background: var(--color-surface);
		box-shadow: 0 0 0 1px var(--color-border);
	}
	.on {
		box-shadow: 0 0 0 2px var(--action);
	}
	a {
		flex: 1;
		flex-wrap: wrap;
		align-self: stretch;
		gap: 0.8rem;
		min-width: 0;
		padding: 0.6rem 0.6rem 0.6rem 1rem;
		border-radius: inherit;
		color: var(--color-muted);
		font-weight: 400;
		text-decoration: none;
	}
	.on a {
		color: var(--action);
	}
	a:hover .title {
		text-decoration: underline;
	}
	.what {
		flex: 1 1 7rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.title {
		display: block;
		color: var(--color-text);
		font-weight: 700;
		line-height: 1.3;
	}
	.text {
		display: block;
		color: var(--color-muted);
		font-size: 0.9rem;
		line-height: 1.35;
	}
	.problem {
		color: var(--color-danger);
		font-weight: 600;
	}
	.action {
		flex: none;
		display: grid;
		place-items: center;
		min-height: 44px;
		padding-inline: 0.9rem;
		border-radius: 99px;
		background: var(--color-action-soft);
		color: var(--color-action-strong);
		font-weight: 650;
	}
</style>
