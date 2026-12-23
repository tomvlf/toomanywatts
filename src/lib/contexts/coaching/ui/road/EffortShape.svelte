<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * EffortShape: the workout as blocks. Minutes across, share of threshold up.
	 * Full strength from 80% for more than 2 minutes, else half.
	 */
	let {
		blocks,
		label
	}: {
		blocks: readonly { minutes: number; from: number; to: number }[];
		label?: string;
	} = $props();

	const total = $derived(blocks.reduce((sum, b) => sum + b.minutes, 0) || 1);
	const y = (p: number) => 56 - ((p - 25) / 75) * 54;

	const bars = $derived(
		(() => {
			let x = 0;
			return blocks.map((b) => {
				const from = (x / total) * 300;
				x += b.minutes;
				const to = (x / total) * 300 - (b.minutes > 2 ? 2 : 0.4);
				const opacity = Math.max(b.from, b.to) >= 80 && b.minutes > 2 ? 1 : 0.5;
				return {
					d: `M${from.toFixed(1)} 56V${y(b.from).toFixed(1)}L${to.toFixed(1)} ${y(b.to).toFixed(1)}V56z`,
					opacity
				};
			});
		})()
	);
</script>

<svg
	class="shape"
	viewBox="0 0 300 56"
	preserveAspectRatio="none"
	role="img"
	aria-label="Effort: {label ?? 'workout'}"
>
	{#each bars as bar, i (i)}
		<path d={bar.d} fill="var(--action)" fill-opacity={bar.opacity} />
	{/each}
</svg>

<style>
	.shape {
		display: block;
		width: 100%;
		height: 56px;
	}
</style>
