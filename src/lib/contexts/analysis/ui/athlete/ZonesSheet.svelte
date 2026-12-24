<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	// The zones sheet of the Athlete page: the sport's zone sets behind a segmented control,
	// with a button into the threshold sheet that derives them. Reads only.
	import { onMount } from 'svelte';
	import { bus } from '$lib/composition';
	import { getSport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { Result } from '$lib/shared-kernel/types';
	import type { SportZones } from '../../application/dto';
	import Sheet from './Sheet.svelte';
	import ZoneTable from './ZoneTable.svelte';

	let {
		sport,
		open = $bindable(false),
		zones,
		onField
	}: {
		sport: SportId;
		open?: boolean;
		zones: (sport: SportId) => Promise<Result<SportZones>>;
		/** Open the threshold sheet for the kind shown: the main threshold or heart rate. */
		onField: (field: 'main' | 'hr') => void;
	} = $props();

	const descriptor = $derived(getSport(sport));
	const label = $derived(descriptor.ok ? descriptor.value.label : sport);
	const pace = $derived(descriptor.ok && descriptor.value.unit === 'pace');
	const usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));

	type Kind = 'power' | 'pace' | 'heartRate';
	const kinds = $derived<Kind[]>([pace ? 'pace' : 'power', ...(usesHr ? ['heartRate' as Kind] : [])]);
	let kind = $state<Kind>('power');
	$effect(() => {
		if (!kinds.includes(kind)) kind = kinds[0]!;
	});
	const kindName: Record<Kind, string> = { power: 'Power', pace: 'Pace', heartRate: 'Heart rate' };

	let result = $state.raw<Result<SportZones> | null>(null);

	async function load(id: SportId) {
		const next = await zones(id);
		if (id === sport) result = next;
	}

	$effect(() => {
		if (open) {
			const id = sport;
			result = null;
			void load(id);
		}
	});

	onMount(() =>
		bus.on('ThresholdsChanged', (event) => {
			if (open && event.sport === sport) void load(sport);
		})
	);

	/** The threshold the shown zones derive from, as a button into its sheet. */
	const thresholdInfo = $derived.by(() => {
		if (!result?.ok) return null;
		const z = result.value;
		if (kind === 'heartRate')
			return z.heartRate ? { field: 'hr' as const, text: `${z.heartRate.threshold} bpm` } : null;
		if (pace) return z.pace ? { field: 'main' as const, text: formatPace(z.pace.threshold) } : null;
		return z.power ? { field: 'main' as const, text: `${z.power.threshold} W` } : null;
	});
</script>

<Sheet bind:open title="Zones">
	{#if !result}
		<p role="status">Loading…</p>
	{:else if !result.ok}
		<p role="alert">{result.error}</p>
	{:else}
		{#if kinds.length > 1}
			<div class="seg" role="group" aria-label="Zones by">
				{#each kinds as k (k)}
					<button type="button" aria-pressed={kind === k} onclick={() => (kind = k)}>{kindName[k]}</button>
				{/each}
			</div>
		{/if}
		<ZoneTable {label} {kind} zones={result.value} />
		{#if thresholdInfo}
			<button type="button" class="go quiet" onclick={() => onField(thresholdInfo.field)}>
				{kind === 'heartRate' ? 'Threshold heart rate' : pace ? 'Threshold pace' : 'FTP'}
				{thresholdInfo.text}
			</button>
		{/if}
	{/if}
</Sheet>

<style>
	.seg {
		display: flex;
		padding: 4px;
		margin-bottom: 1rem;
		border-radius: 99px;
		background: var(--color-surface-sunken);
	}
	.seg button {
		flex: 1;
		min-height: 44px;
		border: 0;
		border-radius: 99px;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.seg button[aria-pressed='true'] {
		background: var(--action);
		color: var(--color-on-action);
	}
	.go {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		width: 100%;
		min-height: 54px;
		margin-top: 1rem;
		padding: 0 1.25rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font: inherit;
		font-size: 1.0625rem;
		font-weight: 700;
		cursor: pointer;
	}
	button:focus-visible {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
</style>
