// SPDX-License-Identifier: Apache-2.0
/**
 * @file The list of posters: which goal has which drawing, name and colors.
 */

import type { GoalTemplate, PlanningMode } from '../../application/dto';
import type { Paint } from '$lib/ui/poster/shapes';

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
	| 'fitness';

/** What is known about one poster. */
type Poster = Readonly<{
	/** The name of the goal. */
	name: string;
	/** How big the goal is, in words. */
	size: string;
	/** The start of this poster's `--poster-*` tokens. */
	palette: string;
	/** Share of the art above the button's top edge, so the subject shows below the title. */
	crop: number;
}>;

/** Adding a goal takes a name, its art, a landscape and its colors; a test asks for all four. */
export const POSTERS: Readonly<Record<PosterId, Poster>> = {
	'gpx-route': { name: 'Your route', size: 'GPX', palette: 'route', crop: 0.287 },
	'gran-fondo': { name: 'Gran fondo', size: '120 km', palette: 'fondo', crop: 0.287 },
	century: { name: '100 km ride', size: 'One day', palette: 'century', crop: 0.22 },
	'holiday-rides': { name: 'Holiday rides', size: '60 km a day', palette: 'holiday', crop: 0.287 },
	'mountain-stage-5': {
		name: 'Mountain stage race',
		size: '5 days',
		palette: 'mountain',
		crop: 0.17
	},
	'half-marathon': { name: 'Half marathon', size: '21 km', palette: 'half', crop: 0.287 },
	marathon: { name: 'Marathon', size: '42 km', palette: 'marathon', crop: 0.22 },
	'trail-stage-5': { name: 'Trail stage race', size: '5 days', palette: 'trail', crop: 0.287 },
	fitness: { name: 'Get fitter', size: 'No event', palette: 'fitness', crop: 0.287 }
};

/** Templates that are another aim for the same event, offered as an option of its poster. */
const FASTER: Readonly<Record<string, string>> = { 'gran-fondo': 'gran-fondo-perform' };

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
			const known = isPoster(template.id) ? POSTERS[template.id] : null;
			return {
				id: template.id,
				art,
				name: known?.name ?? template.name,
				size: known?.size ?? '',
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
	name: POSTERS[art].name,
	size: POSTERS[art].size,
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
