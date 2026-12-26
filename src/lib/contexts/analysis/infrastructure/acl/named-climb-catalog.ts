// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the files with known climbs, and checks them first.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	catalogBoxesIntersect,
	parseClimbCatalogEntries,
	type ClimbCatalogManifest
} from '$lib/formats/climb-catalog';
import type {
	NamedClimbCatalogEntry,
	NamedClimbCatalogManifest
} from '../../domain/terrain/namedCatalog';

/** Parse a generated pack through the shared pure format, then expose only domain rows. */
export function parseNamedClimbPack(value: unknown): Result<readonly NamedClimbCatalogEntry[]> {
	const parsed = parseClimbCatalogEntries(value);
	return parsed.ok ? ok(parsed.value) : err(parsed.error);
}

/** Validate the generated manifest and translate it to domain types. */
export function parseNamedClimbManifest(
	value: unknown
): { ok: true; value: NamedClimbCatalogManifest } | { ok: false; error: string } {
	if (!value || typeof value !== 'object') return { ok: false, error: 'manifest is not an object' };
	const manifest = value as Partial<ClimbCatalogManifest>;
	if (manifest.format !== 1 || typeof manifest.version !== 'string') {
		return { ok: false, error: 'manifest format or version is invalid' };
	}
	if (!Array.isArray(manifest.packs)) return { ok: false, error: 'manifest packs are missing' };
	for (const pack of manifest.packs) {
		if (
			!pack ||
			typeof pack.country !== 'string' ||
			typeof pack.file !== 'string' ||
			typeof pack.hash !== 'string' ||
			typeof pack.bytes !== 'number' ||
			typeof pack.count !== 'number' ||
			!pack.bbox ||
			typeof pack.bbox.south !== 'number' ||
			typeof pack.bbox.west !== 'number' ||
			typeof pack.bbox.north !== 'number' ||
			typeof pack.bbox.east !== 'number'
		)
			return { ok: false, error: 'manifest pack is invalid' };
	}
	return { ok: true, value: manifest as NamedClimbCatalogManifest };
}

/** Reuse the format's geographic intersection for a track against a pack box. */
export function namedPackIntersects(
	/** The first part of the map. */
	a: { south: number; west: number; north: number; east: number },
	/** The second part of the map. */
	b: { south: number; west: number; north: number; east: number }
): boolean {
	return catalogBoxesIntersect(a, b);
}
