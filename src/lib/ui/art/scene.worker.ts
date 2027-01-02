// SPDX-License-Identifier: Apache-2.0
/**
 * @file Paints whole landscapes away from the page, because one takes longer than a page may wait. It
 * knows nothing about the athlete: only the name of a place, sizes, and the address of a picture.
 */
import { EMPTYLANDS, type EmptyScene } from './empty-lands.js';
import { GOALSCENE, type CardScene } from './goal-scene.js';
import { GOALSEASON, type SeasonScene } from './goal-season.js';
import { POOLLANE, type LaneScene } from './pool-lane.js';
import { ROUTELAND, type RouteScene } from './route-land.js';
import { SCENE, type DayScene, type HedgeScene, type MiniScene, type SlideScene } from './scene.js';
import type { TimeScene } from './time.js';
import { TURNTABLE, type DeckScene, type LabelScene } from './turntable.js';

/** What the page asks for. */
export type SceneAsks =
	| Readonly<{ id: number; kind: 'day'; scene: DayScene; bike: string | null }>
	| Readonly<{ id: number; kind: 'card'; scene: CardScene; you: string }>
	| Readonly<{ id: number; kind: 'season'; scene: SeasonScene }>
	| Readonly<{ id: number; kind: 'deck'; scene: DeckScene }>
	| Readonly<{ id: number; kind: 'label'; scene: LabelScene; you: string }>
	| Readonly<{ id: number; kind: 'lane'; scene: LaneScene }>
	| Readonly<{ id: number; kind: 'empty'; scene: EmptyScene; figures: readonly string[] }>
	| Readonly<{ id: number; kind: 'route'; scene: RouteScene }>
	| Readonly<{ id: number; kind: 'hedge'; scene: HedgeScene }>
	| Readonly<{ id: number; kind: 'mini'; scene: MiniScene }>
	| Readonly<{ id: number; kind: 'slide'; scene: SlideScene }>
	| Readonly<{ id: number; kind: 'time'; scene: TimeScene }>;
/** What it gets back: the pictures, or why there are none. */
export type SceneAnswers = Readonly<{ id: number; pictures?: ImageBitmap[]; error?: string }>;

/** Reads a picture file; without it the landscape is complete too, so a failure is no problem. */
async function read(url: string): Promise<ImageBitmap | null> {
	try {
		const answer = await fetch(url);
		return answer.ok ? await createImageBitmap(await answer.blob()) : null;
	} catch {
		return null;
	}
}

/** Paints what is asked. */
async function paint(ask: SceneAsks): Promise<OffscreenCanvas[]> {
	if (ask.kind === 'card') return [GOALSCENE.card(ask.scene, await read(ask.you))];
	if (ask.kind === 'season') return GOALSEASON.paint(ask.scene);
	if (ask.kind === 'deck') return [TURNTABLE.deck(ask.scene)];
	if (ask.kind === 'label') return [TURNTABLE.over(ask.scene, await read(ask.you))];
	if (ask.kind === 'lane') return [POOLLANE.lane(ask.scene)];
	if (ask.kind === 'empty')
		return [EMPTYLANDS.paint(ask.scene, await Promise.all(ask.figures.map(read)))];
	if (ask.kind === 'route') return ROUTELAND.paint(ask.scene);
	if (ask.kind === 'hedge') return [SCENE.hedge(ask.scene)];
	if (ask.kind === 'mini') return [SCENE.mini(ask.scene)];
	if (ask.kind === 'slide') return SCENE.slide(ask.scene);
	if (ask.kind === 'time') return SCENE.time(ask.scene);
	return SCENE.day(ask.scene, ask.bike === null ? null : await read(ask.bike));
}

/** Sends the answer, handing the pictures over instead of copying them. */
const answer = (message: SceneAnswers) =>
	(self as unknown as Worker).postMessage(message, message.pictures ?? []);

self.onmessage = async ({ data }: MessageEvent<SceneAsks>) => {
	const { id } = data;
	try {
		answer({ id, pictures: (await paint(data)).map((canvas) => canvas.transferToImageBitmap()) });
	} catch (error) {
		answer({ id, error: String(error) });
	}
};
