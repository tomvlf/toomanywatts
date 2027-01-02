// SPDX-License-Identifier: Apache-2.0
/** @file The page's side of the landscapes: asks the worker for them and waits. */
import type { EmptyName, EmptyScene } from './empty-lands.js';
import { figureUrl, type Person } from './figure-files';
import { goalPose } from './goal-names';
import type { CardScene } from './goal-scene.js';
import type { SeasonScene } from './goal-season.js';
import type { LaneScene } from './pool-lane.js';
import type { RouteScene } from './route-land.js';
import type { DayScene, HedgeScene, MiniScene, SlideScene } from './scene.js';
import type { SceneAnswers, SceneAsks } from './scene.worker';
import type { TimeScene } from './time.js';
import type { DeckScene, LabelScene } from './turntable.js';
import { workerLine } from './worker-line';

/** Sends one question to the worker. */
const ask = workerLine<SceneAsks, SceneAnswers>(
	() => new Worker(new URL('./scene.worker.ts', import.meta.url), { type: 'module' })
);

/** The land of a day on Home in three layers; `bike` is the address of the picture of the bike. */
export const paintDay = async (scene: DayScene, bike: string | null): Promise<ImageBitmap[]> =>
	(await ask({ kind: 'day', scene, bike })).pictures!;
/** The land of the Library in two layers: behind you, and in front of you. */
export const paintSlide = async (scene: SlideScene): Promise<ImageBitmap[]> =>
	(await ask({ kind: 'slide', scene })).pictures!;
/** The land of one picture of the Time machine, in the layers that TIME copies. */
export const paintTime = async (scene: TimeScene): Promise<ImageBitmap[]> =>
	(await ask({ kind: 'time', scene })).pictures!;
/** The bushes that hide the place where two days meet. */
export const paintHedge = async (scene: HedgeScene): Promise<ImageBitmap> =>
	(await ask({ kind: 'hedge', scene })).pictures![0]!;

/** The season of a goal in two layers: the land behind, and the hill. */
export const paintSeason = async (scene: SeasonScene): Promise<ImageBitmap[]> =>
	(await ask({ kind: 'season', scene })).pictures!;

/**
 * Keeps the last pictures in memory, because a page shows the same few again and again. What it gives
 * back finds a picture by its name; `paint` makes it when it is not there.
 */
function keeper(kept: number) {
	const pictures = new Map<string, Promise<ImageBitmap>>();
	return (name: string, paint: () => Promise<SceneAnswers>): Promise<ImageBitmap> => {
		const known = pictures.get(name);
		if (known) return known;
		const made = paint().then((answer) => answer.pictures![0]!);
		pictures.set(name, made);
		// A picture that failed is tried again next time.
		made.catch(() => pictures.delete(name));
		const [oldest] = pictures.keys();
		if (pictures.size > kept && oldest !== undefined) pictures.delete(oldest);
		return made;
	};
}
/** The small pictures, and the large ones of the Train page. */
const [small, table] = [keeper(60), keeper(8)];
/** A small picture of a place. */
export const paintMini = (scene: MiniScene): Promise<ImageBitmap> =>
	small(JSON.stringify(scene), () => ask({ kind: 'mini', scene }));
/** The water of one lane on the pool page. */
export const paintLane = async (scene: LaneScene): Promise<ImageBitmap> =>
	(await ask({ kind: 'lane', scene })).pictures![0]!;
/** The card of a goal with you in it. */
export function paintCard(card: Omit<CardScene, 'pose'>, who: Person): Promise<ImageBitmap> {
	const scene = { ...card, pose: goalPose(card.goal) };
	return small(JSON.stringify([who, scene]), () =>
		ask({ kind: 'card', scene, you: figureUrl(`side-${scene.pose}-${who}`) })
	);
}
/** The turntable of the Train page; the records beside each other share one. */
export const paintDeck = (scene: DeckScene): Promise<ImageBitmap> =>
	table(JSON.stringify(scene), () => ask({ kind: 'deck', scene }));
/** The light, the label with you in its world, and the arm over a record. */
export const paintLabel = (scene: LabelScene, who: Person): Promise<ImageBitmap> =>
	table(JSON.stringify([who, scene]), () =>
		ask({ kind: 'label', scene, you: figureUrl(`side-${scene.pose}-${who}`) })
	);

/** The pictures in each landscape of a page with nothing to show; a runner has other ones. */
const EMPTY_FIGURES: Readonly<
	Record<EmptyName, (who: Person, runs: boolean) => readonly string[]>
> = {
	room: (who) => [`side-bike-${who}`, 'cat'],
	night: (who, runs) => [`side-${runs ? 'run' : 'steady'}-${who}`],
	meeting: (who, runs) =>
		(runs ? ['run', 'stands'] : ['steady', 'wait']).map((pose) => `side-${pose}-${who}`),
	ending: (who) => [`side-wait-${who}`],
	crossing: (who) => [`side-wait-${who}`]
};
/** The picture of a page with nothing to show, with you in it. */
export const paintEmpty = async (scene: EmptyScene, who: Person): Promise<ImageBitmap> =>
	(
		await ask({
			kind: 'empty',
			scene,
			figures: EMPTY_FIGURES[scene.name](who, scene.sport === 'run').map(figureUrl)
		})
	).pictures![0]!;
/** The land of a route on two sheets: behind you, and in front of you. */
export const paintRoute = async (scene: RouteScene): Promise<ImageBitmap[]> =>
	(await ask({ kind: 'route', scene })).pictures!;
