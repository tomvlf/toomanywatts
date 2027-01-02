<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { resolve } from '$app/paths';
	// The Athlete page "Your body" (docs/prototypes/time-machine/a1-your-body.html): what the
	// athlete's body can do today and nothing about the past. The picture stands first with the
	// day's form in words; the three labels on the figure open the threshold sheets, and a
	// label's mark accepts the app's suggestion in one tap. The panel under the picture on a
	// phone and to its right on a wide screen holds the zones table. The figure's switch changes
	// the drawing and nothing else.
	import { formatNumber } from '$lib/shared-kernel/format';
	import { getSport, sportName, type Sport, type SportId } from '$lib/shared-kernel/sports';
	import { formatPace } from '$lib/shared-kernel/units';
	import type { Result } from '$lib/shared-kernel/types';
	import type { HeartLimits } from '../../application/queries/heart-limits';
	import type { CombinedFormDto } from '../../application/queries/progress';
	import type { SportZones, ThresholdOverview } from '../../application/dto';
	import { suggestionMark } from './accept-suggestion';
	import { bottleFill, formStatus } from './bottle';
	import type { Body } from './body';
	import type { LabelField } from './body-layout';
	import BodyScene from './BodyScene.svelte';
	import SportIcon from '$lib/ui/SportIcon.svelte';
	import ZonesBoth from './ZonesBoth.svelte';
	import { messages } from '../messages';

	/** The page's words. */
	const m = messages();

	let {
		sports,
		sport,
		onSport,
		who,
		onWho,
		form,
		limits,
		overview,
		zones,
		weight,
		onField,
		onAccept,
		accepting = false
	}: {
		/** The sports to choose from. */
		sports: readonly Sport[];
		/** The chosen sport. */
		sport: SportId;
		/** Called when another sport is chosen. */
		onSport: (id: SportId) => void;
		/** The chosen figure; the route defaults to the man until one is chosen. */
		who: Body;
		/** Called when another figure is chosen. */
		onWho: (who: Body) => void;
		/** Null while the page still reads them, like the next four. */
		form: Result<CombinedFormDto | null> | null;
		/** The resting and highest heart rate. */
		limits: Result<HeartLimits> | null;
		/** The thresholds in use. */
		overview: Result<ThresholdOverview> | null;
		/** The training zones. */
		zones: Result<SportZones> | null;
		/** The weight in kilograms. */
		weight: Result<number | null> | null;
		/** Open the sheet for one label: the main threshold, heart rate or weight. */
		onField: (field: LabelField) => void;
		/** Accept the suggestion on one label's mark in one tap. */
		onAccept: (field: LabelField) => void;
		/** True while a suggestion is being saved; the marks are then off. */
		accepting?: boolean;
	} = $props();

	/** What the app knows about this sport. */
	const descriptor = $derived(getSport(sport));
	/** Whether this sport is measured in watts. */
	const ride = $derived(descriptor.ok && descriptor.value.unit === 'watts');
	/** Whether this sport uses a heart rate sensor. */
	const usesHr = $derived(descriptor.ok && descriptor.value.outdoorSensors.includes('hr'));

	/** Today's form in words; null while the read is still running. */
	const status = $derived(
		form === null ? null : form.ok ? formStatus(form.value) : { word: '--', line: '' }
	);
	/** Recent activities without a training load: today's numbers are too low without them. */
	const leftOut = $derived(form?.ok ? (form.value?.leftOut ?? 0) : 0);
	/** The weight in kilograms; null when unknown. */
	const kg = $derived(weight?.ok ? weight.value : null);
	/** The water in the bottle on the floor: the newest day's form, empty while unknown. */
	const full = $derived(form === null ? 0 : form.ok ? bottleFill(form.value) : 0);

	/** The main threshold as text. */
	const showMain = (value: number) =>
		ride
			? `${value} W`
			: descriptor.ok
				? formatPace(value, descriptor.value.paceMetres ?? 1000).replace(' min/', ' /')
				: '--';
	/** The name of the main threshold. */
	const mainName = $derived(ride ? m.ftp : m.threshold_pace);

	/**
	 * The three labels' text. A value stays empty while its read runs; `--` means the read is
	 * done and the value is missing. A sport without a heart rate sensor has no heart label.
	 * A suggestion worth accepting marks the label with a pill that saves it in one tap.
	 */
	const labels = $derived.by(() => {
		const view = overview?.ok ? overview.value : null;
		const primary = view?.primary ?? null;
		// Watts per kilo say how somebody climbs; a rower's boat or machine carries the weight.
		const perKg =
			sport === 'ride' && primary && kg !== null ? formatNumber(primary.value / kg, 2, true) : null;
		return {
			...(usesHr
				? {
						hr: {
							name: m.threshold_heart_rate,
							big: overview === null ? '' : view?.hr ? `${view.hr.value} bpm` : '--',
							small:
								limits === null
									? ''
									: limits.ok
										? m.rest_highest(
												`${limits.value.resting ?? '--'}`,
												`${limits.value.highest ?? '--'}`
											)
										: '--',
							mark: view ? suggestionMark(view, 'hr') : null
						}
					}
				: {}),
			main: {
				name: mainName,
				big: overview === null ? '' : primary ? showMain(primary.value) : '--',
				small: overview === null ? '' : perKg ? m.ftp_per_kg(perKg) : mainName,
				mark: view ? suggestionMark(view, 'main') : null
			},
			kg: {
				name: m.weight,
				big:
					weight === null
						? ''
						: weight.ok && weight.value !== null
							? `${formatNumber(weight.value, 1, true)} kg`
							: '--',
				small: m.weight,
				mark: null
			}
		};
	});

	/** The words' height, so the labels on the figure start below them. */
	let wordsHeight = $state(0);
	/** The prototype's icons for the figure switch. */
	const WHO = {
		woman: 'M17.5 8.5a5.5 5.5 0 1 1-11 0a5.5 5.5 0 1 1 11 0M12 14v7.5M8.5 18h7',
		man: 'M15.5 14a5.5 5.5 0 1 1-11 0a5.5 5.5 0 1 1 11 0M14 10l6-6M15 4h5v5'
	} as const;
</script>

{#snippet switchIcon(d: string)}
	<svg
		viewBox="0 0 24 24"
		width="22"
		height="22"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path {d} />
	</svg>
{/snippet}

<div class="athlete">
	<div class="frame">
		<div
			class="art"
			data-body={who}
			style:color="var(--body-ink)"
			style:background="var(--body-sky)"
		>
			<div class="says" bind:clientHeight={wordsHeight}>
				<p class="line">{m.today}</p>
				{#if status}
					<h1><span class="visually-hidden">{m.athlete_colon}</span>{status.word}</h1>
					<p class="more">
						{status.line}
						{#if leftOut}
							<a
								class="left-out"
								href={resolve('/activities')}
								aria-label={m.without_load(leftOut)}
							>
								+{leftOut} ?
							</a>
						{/if}
					</p>
				{:else}
					<p class="more" role="status">{m.loading}</p>
				{/if}
			</div>
			<fieldset class="switch sport">
				<legend class="visually-hidden">{m.sport}</legend>
				{#each sports as option (option.id)}
					<label>
						<input
							type="radio"
							name="athlete-sport"
							value={option.id}
							checked={sport === option.id}
							onchange={() => onSport(option.id)}
							aria-label={sportName(option.id, option.label)}
						/>
						<span>
							<SportIcon sport={option.id} label={sportName(option.id, option.label)} decorative />
						</span>
					</label>
				{/each}
			</fieldset>
			<fieldset class="switch who">
				<legend class="visually-hidden">{m.body}</legend>
				{#each Object.entries(WHO) as [id, d] (id)}
					<label>
						<input
							type="radio"
							name="athlete-body"
							value={id}
							checked={who === id}
							onchange={() => onWho(id as Body)}
							aria-label={id === 'woman' ? m.woman : m.man}
						/>
						<span>{@render switchIcon(d)}</span>
					</label>
				{/each}
			</fieldset>
			<BodyScene
				{who}
				{ride}
				{sport}
				{kg}
				{full}
				{labels}
				{wordsHeight}
				onLabel={onField}
				{onAccept}
				{accepting}
			/>
		</div>
		<div class="panel">
			{#if form && !form.ok}<p role="alert">{phrase(form.error)}</p>{/if}
			{#if limits && !limits.ok}<p role="alert">{phrase(limits.error)}</p>{/if}
			{#if overview && !overview.ok}<p role="alert">{phrase(overview.error)}</p>{/if}
			{#if weight && !weight.ok}<p role="alert">{phrase(weight.error)}</p>{/if}
			<ZonesBoth {sport} {zones} {usesHr} />
		</div>
	</div>
</div>

<style>
	.athlete {
		--pad: 1.25rem;
		container: athlete / inline-size;
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		margin-inline: 0;
		background: var(--color-bg);
		color: var(--color-text);
		line-height: 1.4;
	}
	.athlete {
		box-sizing: border-box;
		min-width: 0;
	}
	/* A reset, not an override: :global keeps the descendant rule at one class of specificity,
	 * so a component's own minimum still wins. At the old specificity it beat the labels'
	 * 7rem pills and shrank them to their content. */
	:global(.athlete *) {
		box-sizing: border-box;
		min-width: 0;
	}
	.athlete :global(button) {
		touch-action: manipulation;
	}
	.frame {
		flex: 1;
		display: grid;
		grid-template: 'art auto' 'panel auto' / minmax(0, 1fr);
	}
	.art {
		grid-area: art;
		position: relative;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		/* The picture's own width drives its words, as in the prototype. */
		container: art / inline-size;
		/* A share of the height between the page switch and the tab bar. The minimum keeps the
		 * picture at least 520px tall: that is where the label mapping (body-layout.ts) reaches
		 * the cap its geometry is calibrated at, and the room draws the figure at a fixed scale,
		 * so on a shorter picture the figure would rise into the words instead of shrinking. */
		height: max(32.5rem, calc((100dvh - var(--switch-height) - 3.5rem - 1px) * 0.74));
	}
	.says {
		position: relative;
		z-index: 1;
		padding: 0.6rem var(--pad) 0;
		pointer-events: none;
	}
	/* No margins on the words: base.css gives h1 a bottom margin and the browser gives p its
	 * own, and those pushed the heading down over the figure's head. */
	.says .line {
		display: flex;
		align-items: center;
		min-height: 44px;
		margin: 0;
		padding-right: 100px;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.2;
	}
	.says h1 {
		max-width: 62%;
		margin: 0;
		font-size: clamp(2.1rem, 11cqw, 2.75rem);
		font-weight: 750;
		line-height: 1;
		letter-spacing: -0.04em;
		text-wrap: balance;
	}
	.says .more {
		max-width: 9rem;
		margin: 0.4rem 0 0;
		font-size: 1.0625rem;
	}
	.left-out {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: inherit;
		font-weight: 700;
		pointer-events: auto;
	}
	.switch {
		position: absolute;
		z-index: 2;
		right: var(--pad);
		display: flex;
		gap: 2px;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 99px;
		background: color-mix(in srgb, var(--poster-paper) 60%, transparent);
	}
	.sport {
		top: 0.6rem;
	}
	.who {
		/* Directly under the sport switch. */
		top: calc(0.6rem + 52px);
	}
	.switch label {
		position: relative;
		display: flex;
	}
	.switch input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.switch span {
		display: grid;
		place-items: center;
		min-width: 44px;
		height: 44px;
		padding: 0 0.6rem;
		border-radius: 99px;
		color: var(--body-ink);
		font-weight: 600;
	}
	.switch input:checked + span {
		background: var(--body-ink);
		color: var(--poster-paper);
	}
	.switch input:focus-visible + span {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.panel {
		grid-area: panel;
		display: grid;
		align-content: start;
		gap: 0.9rem;
		padding: 0.9rem var(--pad) 1.25rem;
	}
	@container athlete (min-width: 43.25rem) {
		.frame {
			grid-template: 'art panel' minmax(0, 1fr) / minmax(0, 1fr) clamp(22rem, 46%, 26rem);
		}
		.art {
			height: auto;
			min-height: 440px;
		}
		.panel {
			max-height: 100dvh;
			overflow-y: auto;
			padding: 1.5rem 1.5rem 2rem;
			gap: 1.25rem;
		}
		.says {
			padding: 1.5rem 2rem 0;
		}
		.says h1 {
			/* Wrap left of the centered figure, so the words never cross its head. */
			max-width: 50%;
			font-size: clamp(2.1rem, 9.8cqw, 4.5rem);
		}
		.says .more {
			max-width: 42%;
			font-size: 1.375rem;
		}
		.sport {
			top: 1.5rem;
			right: 2rem;
		}
		.who {
			top: calc(1.5rem + 52px);
			right: 2rem;
		}
	}
	/* Low landscape phones: the picture takes its minimum height and the page scrolls; the
	 * words stay left of the centered figure so nothing overlaps. */
	@media (max-height: 480px) {
		.art {
			height: 560px;
		}
		.says h1 {
			max-width: 40%;
			font-size: 2rem;
		}
	}
	/* Up to 500 px of picture the line under the heading stays narrow, as in the prototype;
	 * last so it also wins on a wide page whose picture column is narrow. */
	@container art (max-width: 500px) {
		.says .more {
			max-width: 8.2rem;
		}
	}
</style>
