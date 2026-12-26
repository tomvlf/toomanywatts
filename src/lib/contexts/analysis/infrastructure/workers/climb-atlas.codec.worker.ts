// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs in the background and unpacks the files of the climbs page.
 */

import { decodeClimbGround, decodeClimbMap, type MapClimb } from '$lib/formats/climb-map';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { shapeClimb, type AtlasGround, type CatalogClimb } from '../../domain/terrain/atlas';
import { mercator } from '../../domain/terrain/mercator';
import type { ClimbCategory } from '../../domain/terrain/stats';

/** A gzipped file of the climbs page, to unpack and prepare away from the page. */
export type AtlasMessage = Readonly<{ kind: 'climbs' | 'ground'; bytes: ArrayBuffer }>;

/** The weight of a climb, in the words the app uses. */
const categoryOf = ({ category }: MapClimb): ClimbCategory =>
	category === null || category === 'HC' ? category : `Cat ${category}`;

/** Makes one climb ready for the page. */
const prepare = (climb: MapClimb): CatalogClimb =>
	shapeClimb({
		...climb,
		category: categoryOf(climb),
		heights: climb.heights && Int16Array.from(climb.heights)
	});

/** Longitude and latitude in turn to the world square. */
function worldLine(line: readonly number[]): Float64Array {
	const world = new Float64Array(line.length);
	for (let i = 0; i < line.length; i += 2) world.set(mercator(line[i + 1], line[i]), i);
	return world;
}

/** Unpacks a file and reads what is in it. */
async function unpack(bytes: ArrayBuffer): Promise<unknown> {
	const head = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
	// A server may already have unpacked it on the way here.
	if (head[0] !== 0x1f || head[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
	return JSON.parse(await new Response(stream).text());
}

/** Does what was asked: the climbs, or the ground under them. */
async function answer({
	kind,
	bytes
}: AtlasMessage): Promise<Result<readonly CatalogClimb[] | AtlasGround>> {
	const value = await unpack(bytes);
	if (kind === 'climbs') {
		const climbs = decodeClimbMap(value);
		return climbs.ok ? ok(climbs.value.map(prepare)) : climbs;
	}
	const ground = decodeClimbGround(value);
	if (!ground.ok) return ground;
	return ok({
		land: ground.value.land.map(worldLine),
		rivers: ground.value.rivers.map(worldLine),
		towns: ground.value.towns.map(({ name, lat, lng, big }) => {
			const [x, y] = mercator(lat, lng);
			return { name, x, y, big };
		})
	});
}

self.onmessage = async ({ data }: MessageEvent<AtlasMessage>): Promise<void> => {
	const result = await answer(data).catch((error: unknown) =>
		err(`The climb file cannot be read: ${String(error)}`)
	);
	self.postMessage(result);
};
