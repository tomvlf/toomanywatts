<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { MeasuredSummary } from '../../application/queries/activity-streams';

	/**
	 * What the sensors measured over the whole activity, read from the samples when the page
	 * opens. A sensor that recorded nothing hides its row group only when the sport has no use
	 * for it; otherwise its value shows `--`.
	 */
	let { measured, watts }: { measured: MeasuredSummary; watts: boolean } = $props();

	const whole = (value: number | null, unit: string) =>
		value === null ? '--' : `${Math.round(value)} ${unit}`;
	const fixed = (value: number | null, digits: number) =>
		value === null ? '--' : value.toFixed(digits);

	const items = $derived(
		[
			watts && { label: 'Average power', value: whole(measured.avgPower, 'W') },
			watts && { label: 'Normalized power', value: whole(measured.normalizedPower, 'W') },
			watts && { label: 'Max power', value: whole(measured.maxPower, 'W') },
			watts && { label: 'Intensity factor', value: fixed(measured.intensity, 2) },
			watts && { label: 'Variability index', value: fixed(measured.variability, 2) },
			watts && { label: 'Work', value: whole(measured.workKj, 'kJ') },
			{ label: 'Average heart rate', value: whole(measured.avgHr, 'bpm') },
			{ label: 'Max heart rate', value: whole(measured.maxHr, 'bpm') },
			measured.avgCadence !== null && {
				label: 'Average cadence',
				value: whole(measured.avgCadence, 'rpm')
			},
			measured.maxSpeed !== null && {
				label: 'Max speed',
				value: `${fixed(measured.maxSpeed, 1)} km/h`
			}
		].filter((item): item is { label: string; value: string } => !!item)
	);
</script>

<section aria-labelledby="measured-heading">
	<h2 id="measured-heading">Measured</h2>
	<dl aria-label="Measured over the whole activity">
		{#each items as item (item.label)}
			<div>
				<dt>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		{/each}
	</dl>
	{#if watts}
		<p class="note">
			Normalized power weights hard surges more than steady riding; it needs at least 30 seconds of
			continuous power and shows -- otherwise. Intensity factor divides it by the FTP the analysis
			used.
		</p>
	{/if}
</section>

<style>
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: 0.75rem 1rem;
		margin: 0;
	}
	dt {
		font-size: 0.875rem;
		color: var(--color-muted);
	}
	dd {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
	}
	.note {
		margin-top: 0.75rem;
		max-width: 62ch;
		font-size: 0.875rem;
		color: var(--color-muted);
	}
</style>
