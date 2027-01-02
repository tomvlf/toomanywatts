// SPDX-License-Identifier: Apache-2.0
/** @file The page's side of the landscapes: asks the worker for them and waits. */
import { figureUrl, type Person } from './figure-files';
import { goalPose } from './goal-names';
import type { CardScene } from './goal-scene.js';
import type { SeasonScene } from './goal-season.js';
import type { DayScene, HedgeScene, MiniScene, SlideScene } from './scene.js';
import type { SceneAnswers, SceneAsks } from './scene.worker';
import type { TimeScene } from './time.js';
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

/** The small pictures that were painted before; a page shows the same few again and again. */
const minis = new Map<string, Promise<ImageBitmap>>();
/** How many small pictures stay in memory. */
const KEPT = 60;
/** A small picture by its name; `paint` makes it when it is not there. */
function small(name: string, paint: () => Promise<SceneAnswers>): Promise<ImageBitmap> {
	const known = minis.get(name);
	if (known) return known;
	const made = paint().then(({ pictures }) => pictures![0]!);
	minis.set(name, made);
	// A picture that failed is tried again next time.
	made.catch(() => minis.delete(name));
	const [oldest] = minis.keys();
	if (minis.size > KEPT && oldest !== undefined) minis.delete(oldest);
	return made;
}
/** A small picture of a place. */
export const paintMini = (scene: MiniScene): Promise<ImageBitmap> =>
	small(JSON.stringify(scene), () => ask({ kind: 'mini', scene }));
/** The card of a goal with you in it. */
export function paintCard(card: Omit<CardScene, 'pose'>, who: Person): Promise<ImageBitmap> {
	const scene = { ...card, pose: goalPose(card.goal) };
	return small(JSON.stringify([who, scene]), () =>
		ask({ kind: 'card', scene, you: figureUrl(`side-${scene.pose}-${who}`) })
	);
}
