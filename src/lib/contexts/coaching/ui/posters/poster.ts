// SPDX-License-Identifier: Apache-2.0
/**
 * @file The list of posters: which goal has which drawing, name and colors. The names and
 * sizes on screen follow the active locale; read them with `posterName()` and `posterSize()`
 * inside a component or function, never at module top level.
 */

import type { GoalTemplate, PlanningMode } from '../../application/dto';
import type { PosterName } from '$lib/ui/art/posters.js';
import type { WaterGoal } from '$lib/ui/art/water.js';
import type { Paint } from '$lib/ui/poster/shapes';
import { messages } from '../messages';

/**
 * The goals that have a poster of their own. `gpx-route` is a road of the athlete's own, and `fitness` is
 * training without an event; the others are approved templates.
 */
export type PosterId =
	| 'gpx-route'
	| 'gran-fondo'
	| 'century'
	| 'holiday-rides'
	| 'mountain-stage-5'
	| 'half-marathon'
	| 'marathon'
	| 'trail-stage-5'
	| 'swim-1500'
	| 'open-water-3'
	| 'open-water-5'
	| 'fitness';

/** What is known about one poster's drawing. */
type Poster = Readonly<{
	/** The start of this poster's `--poster-*` tokens, and the name its drawing knows. */
	palette: PosterName | WaterGoal;
}>;

/** Adding a goal takes its art, a landscape and its colors; a test asks for all of them. */
export const POSTERS: Readonly<Record<PosterId, Poster>> = {
	'gpx-route': { palette: 'route' },
	'gran-fondo': { palette: 'fondo' },
	century: { palette: 'century' },
	'holiday-rides': { palette: 'holiday' },
	'mountain-stage-5': { palette: 'mountain' },
	'half-marathon': { palette: 'half' },
	marathon: { palette: 'marathon' },
	'trail-stage-5': { palette: 'trail' },
	'swim-1500': { palette: 'swim1500' },
	'open-water-3': { palette: 'open3' },
	'open-water-5': { palette: 'open5' },
	fitness: { palette: 'fitness' }
};

/** The catalog key of each poster's name and size on screen. */
const POSTER_KEY = {
	'gpx-route': 'poster_route',
	'gran-fondo': 'poster_fondo',
	century: 'poster_century',
	'holiday-rides': 'poster_holiday',
	'mountain-stage-5': 'poster_mountain',
	'half-marathon': 'poster_half',
	marathon: 'poster_marathon',
	'trail-stage-5': 'poster_trail',
	'swim-1500': 'goal_swim_1500',
	'open-water-3': 'goal_open_water_3',
	'open-water-5': 'goal_open_water_5',
	fitness: 'poster_fitness'
} as const;

/** The name of the goal a poster stands for, in the active locale. */
export function posterName(art: PosterId): string {
	const m = messages();
	const key = POSTER_KEY[art];
	return m[`${key}_name`];
}

/** How big the goal is, in words, in the active locale. */
export function posterSize(art: PosterId): string {
	const m = messages();
	const key = POSTER_KEY[art];
	return m[`${key}_size`];
}

/** Templates that are another aim for the same event, offered as an option of its poster. */
const FASTER: Readonly<Record<string, string>> = { 'gran-fondo': 'gran-fondo-perform' };

const TEMPLATE_WORDS = {
	'swim-1500': 'goal_swim_1500',
	'open-water-3': 'goal_open_water_3',
	'open-water-5': 'goal_open_water_5'
} as const;

/** Read a swimming goal's localized name and size, or keep its authored template name. */
function templateWords(template: GoalTemplate): { name: string; size: string } {
	const key = TEMPLATE_WORDS[template.id as keyof typeof TEMPLATE_WORDS];
	if (!key) return { name: template.name, size: '' };
	const m = messages();
	return { name: m[`${key}_name`], size: m[`${key}_size`] };
}

/** One poster to choose, with the templates it stands for. */
export type PosterGoal = Readonly<{
	/** The unique name of the goal. */
	id: string;
	/** Its drawing. */
	art: PosterId;
	/** Its name on screen. */
	name: string;
	/** How big it is, in words. */
	size: string;
	/** The template that plans this goal; null for the athlete's own road and without an event. */
	template: GoalTemplate | null;
	/** The same event with a finishing time in mind, when there is such a template. */
	faster: GoalTemplate | null;
}>;

/** Whether a name belongs to one of the posters. */
const isPoster = (id: string): id is PosterId => Object.hasOwn(POSTERS, id);

/**
 * The posters for the approved templates, in poster order: the athlete's own road first and training
 * without an event last.
 * A template without art of its own still gets a poster, under its own name, so a new goal is
 * never missing from the setup.
 */
export function posterGoals(templates: readonly GoalTemplate[]): PosterGoal[] {
	const byId = new Map(templates.map((template) => [template.id, template]));
	const variants = new Set(Object.values(FASTER));
	const order = Object.keys(POSTERS);
	/** The place of a goal in the row of posters; unknown goals come last. */
	const place = (id: string) => (isPoster(id) ? order.indexOf(id) : order.length);
	const events = templates
		.filter((template) => !variants.has(template.id) || !byId.has(baseOf(template.id)))
		.sort((a, b) => place(a.id) - place(b.id))
		.map((template): PosterGoal => {
			const art = isPoster(template.id) ? template.id : 'gran-fondo';
			const words = isPoster(template.id)
				? { name: posterName(template.id), size: posterSize(template.id) }
				: templateWords(template);
			return {
				id: template.id,
				art,
				name: words.name,
				size: words.size,
				template,
				faster: byId.get(FASTER[template.id] ?? '') ?? null
			};
		});
	return [untemplated('gpx-route'), ...events, untemplated('fitness')];
}

/** A poster that stands for no approved template. */
const untemplated = (art: 'gpx-route' | 'fitness'): PosterGoal => ({
	id: art,
	art,
	name: posterName(art),
	size: posterSize(art),
	template: null,
	faster: null
});

/** The normal goal that a faster version belongs to. */
const baseOf = (id: string) => Object.keys(FASTER).find((base) => FASTER[base] === id) ?? '';

/** The poster a saved plan's template belongs to; undefined when it no longer exists. */
export const posterFor = (goals: readonly PosterGoal[], templateId: string) =>
	goals.find(
		(goal) =>
			goal.template?.id === templateId ||
			goal.faster?.id === templateId ||
			(goal.id === 'gpx-route' && goal.id === templateId)
	);

/** The art of a saved plan: its goal's poster, else the one for its kind of plan. */
export const planArt = (
	templates: readonly GoalTemplate[],
	/** The parts of the plan that tell which goal it has. */
	plan: Readonly<{ goalTemplateId?: string; planningMode?: PlanningMode }>
): PosterId =>
	posterFor(posterGoals(templates), plan.goalTemplateId ?? '')?.art ??
	(plan.planningMode === 'goal-directed' ? 'gran-fondo' : 'fitness');

/** A color of one poster, by role. */
export const tone = (art: PosterId, role: string): Paint => `${POSTERS[art].palette}-${role}`;
