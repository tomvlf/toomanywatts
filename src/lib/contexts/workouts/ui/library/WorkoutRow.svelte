<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
One row in a list of workouts.
-->
<script lang="ts">
	import { libraryName } from '$lib/shared-kernel/library-name';
	import { hours } from '$lib/shared-kernel/format';
	import { resolve } from '$app/paths';
	import type { LibraryWorkoutDto } from '../../application/dto';
	import { effortLabel } from '../emphasis';
	import EffortShape from '$lib/ui/effort/EffortShape.svelte';
	import { blocksOf } from '../viz/outline';

	/** One workout in every library list: drawing, name, effort and time. Two workouts often
	 * share a name and a length, so the effort is what tells them apart. */
	let {
		item,
		note,
		large = false
	}: { item: LibraryWorkoutDto; note?: string; large?: boolean } = $props();
	/** The name as it is shown. */
	const name = $derived(libraryName(item.id, item.name));
	/** The effort and the remark in words. */
	const effort = $derived(`${effortLabel(item)}${note ? `, ${note}` : ''}`);
	/** The length in words. */
	const time = $derived(hours(item.minutes));
</script>

<li>
	<a
		class={['row', { large }]}
		href={resolve('/workout/[id]', { id: item.id })}
		aria-label="{name}, {effort}, {time}"
	>
		<span class="shape"><EffortShape blocks={blocksOf(item)} width={96} height={44} /></span>
		<span><b>{name}</b><small>{effort}</small></span>
		<em>{time}</em>
	</a>
</li>

<style>
	.row {
		display: grid;
		grid-template-columns: 72px minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 66px;
		border-top: 1px solid var(--line);
		font-weight: 400;
	}
	.shape {
		height: 40px;
	}
	b {
		display: block;
		font-weight: 650;
		line-height: 1.25;
	}
	small {
		color: var(--muted);
	}
	em {
		font-weight: 600;
		white-space: nowrap;
	}
	/* The search's rows, from prototype 9. */
	.large {
		grid-template-columns: 104px minmax(0, 1fr) auto;
		min-height: 84px;
	}
	.large .shape {
		height: 56px;
	}
	.large b {
		font-size: 1.1875rem;
		letter-spacing: -0.01em;
	}
	@media (hover: hover) {
		.row:hover {
			text-decoration: none;
		}
		.row:hover b {
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}
</style>
