<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	/**
	 * Decorative sport motif behind the page, one per color scheme: a ridge, an interval
	 * profile, speed streaks or topographic rings. Inline SVG, so it needs no request and works
	 * offline; colored by --color-motif at --motif-opacity, both scheme tokens kept faint
	 * enough that text on the page background still meets AA (color-schemes.test.ts).
	 * The ride cockpit hides it, and forced-colors mode and print drop it.
	 */
	let { hidden = false }: { hidden?: boolean } = $props();
</script>

{#if !hidden}
	<div class="backdrop" aria-hidden="true">
		<svg class="ridge" viewBox="0 0 1440 360" preserveAspectRatio="xMidYMax slice">
			<path
				fill-opacity=".34"
				d="M0 230 L140 110 L260 215 L430 40 L600 205 L760 90 L920 225 L1090 110 L1250 215 L1440 130 L1440 360 L0 360 Z"
			/>
			<path
				fill-opacity=".55"
				d="M0 290 L170 170 L330 265 L520 90 L700 275 L880 160 L1060 290 L1240 180 L1440 275 L1440 360 L0 360 Z"
			/>
			<path
				fill-opacity=".75"
				d="M0 335 L200 235 L380 320 L560 195 L760 325 L960 245 L1160 335 L1440 290 L1440 360 L0 360 Z"
			/>
		</svg>
		<svg class="profile" viewBox="0 0 1440 300" preserveAspectRatio="none">
			<path
				fill-opacity=".10"
				d="M0 220 L120 220 L120 150 L300 150 L300 240 L430 240 L430 90 L610 90 L610 200 L760 200 L760 130 L940 130 L940 230 L1100 230 L1100 60 L1280 60 L1280 210 L1440 210 L1440 300 L0 300 Z"
			/>
			<path
				fill="none"
				stroke="currentColor"
				stroke-width="7"
				stroke-opacity=".95"
				vector-effect="non-scaling-stroke"
				d="M0 220 L120 220 L120 150 L300 150 L300 240 L430 240 L430 90 L610 90 L610 200 L760 200 L760 130 L940 130 L940 230 L1100 230 L1100 60 L1280 60 L1280 210 L1440 210"
			/>
		</svg>
		<svg class="streaks" viewBox="0 0 900 520" preserveAspectRatio="xMaxYMin slice">
			<polygon fill-opacity=".5" points="620,0 740,0 320,520 200,520" />
			<polygon fill-opacity=".38" points="500,0 590,0 170,520 80,520" />
			<polygon fill-opacity=".26" points="770,0 830,0 470,520 410,520" />
			<polygon fill-opacity=".16" points="380,0 430,0 10,520 -40,520" />
			<polygon fill-opacity=".1" points="860,0 900,0 560,520 520,520" />
		</svg>
		<svg class="topo" viewBox="0 0 640 640">
			<g transform="translate(450 150)" fill="none" stroke="currentColor" stroke-width="4">
				{#each [[1, 0.95], [1.55, 0.7], [2.1, 0.5], [2.65, 0.34], [3.2, 0.2]] as [scale, opacity] (scale)}
					<polygon
						points="0,-58 50,-29 50,29 0,58 -50,29 -50,-29"
						transform="scale({scale})"
						stroke-opacity={opacity}
					/>
				{/each}
			</g>
		</svg>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: -1;
		overflow: hidden;
		pointer-events: none;
		color: var(--color-motif);
		opacity: var(--motif-opacity);
	}
	svg {
		position: absolute;
		display: none;
		fill: currentColor;
	}
	.ridge {
		inset: auto 0 0 0;
		width: 100%;
		height: clamp(240px, 54vh, 560px);
	}
	.profile {
		inset: auto 0 0 0;
		width: 100%;
		height: clamp(260px, 72vh, 720px);
	}
	.streaks {
		top: 0;
		right: 0;
		width: clamp(320px, 62vw, 900px);
		aspect-ratio: 900 / 520;
	}
	.topo {
		top: 0;
		right: 0;
		width: clamp(280px, 46vw, 640px);
		aspect-ratio: 1;
	}
	:global(:root[data-color-scheme='brand']) .ridge,
	:global(:root[data-color-scheme='paper']) .ridge,
	:global(:root[data-color-scheme='slate']) .profile,
	:global(:root[data-color-scheme='dusk']) .profile,
	:global(:root[data-color-scheme='plum']) .profile,
	:global(:root[data-color-scheme='charcoal']) .streaks,
	:global(:root[data-color-scheme='volt']) .streaks,
	:global(:root[data-color-scheme='sage']) .topo,
	:global(:root[data-color-scheme='graphite']) .topo {
		display: block;
	}
	@media (forced-colors: active), print {
		.backdrop {
			display: none;
		}
	}
</style>
