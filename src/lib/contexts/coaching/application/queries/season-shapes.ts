// SPDX-License-Identifier: Apache-2.0
import type { Periodization, Phase } from '../../domain/model';
import {
	PERIODIZATION_TEMPLATES,
	phaseOfFocus,
	type Focus
} from '../../domain/services/phase-policy';

/**
 * How each periodization template splits the calendar before the taper, for the create
 * form. Shares partition time, not minutes or intensity: the templates choose each stage's
 * purpose, while volume follows the ramp, tier and availability rules for every template.
 */
export type SeasonShapeStage = Readonly<{
	focus: Focus;
	phase: Exclude<Phase, 'taper' | 'recovery'>;
	/** Share of the pre-taper calendar, 0 to 1. */
	share: number;
}>;

export type SeasonShape = Readonly<{ id: Periodization; stages: readonly SeasonShapeStage[] }>;

const ORDER: readonly Periodization[] = [
	'linear',
	'block',
	'reverse-linear',
	'polarized',
	'pyramidal'
];

export function seasonShapes(): readonly SeasonShape[] {
	return ORDER.map((id) => ({
		id,
		stages: PERIODIZATION_TEMPLATES[id].map((stage) => ({
			focus: stage.focus,
			phase: phaseOfFocus(stage.focus),
			share: stage.share
		}))
	}));
}
