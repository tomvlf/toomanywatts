// SPDX-License-Identifier: Apache-2.0
/**
 * @file Loads the known climbs, but only of the countries where the athlete rode.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	NamedClimbCatalogBBox,
	NamedClimbCatalogEntry,
	NamedClimbCatalogManifest
} from '../../domain/terrain/namedCatalog';
import type { NamedClimbCatalogPort } from '../../domain/ports';
import {
	namedPackIntersects,
	parseNamedClimbManifest,
	parseNamedClimbPack
} from '../acl/named-climb-catalog';
import { forgetOlderClimbFiles } from './climb-files';

/** Downloads a file. */
type FetchFile = (url: string) => Promise<Response>;
/** Same stalled-link timeout and redirect/cache policy as every other outbound call. */
const REQUEST_TIMEOUT_MS = 60_000;
/** Downloads a file from the app's own website. */
const fetchStatic = (url: string) =>
	fetch(url, {
		redirect: 'error',
		cache: 'no-store',
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
/** A larger file is refused, in bytes. */
const MAX_PACK_BYTES = 67_108_864;

/** Unpacks a file and reads what is in it. */
async function readJson(response: Response): Promise<unknown> {
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes.length > MAX_PACK_BYTES) throw Error('Named-climb catalog file is too large.');
	if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
	const text = await new Response(stream).text();
	if (text.length > MAX_PACK_BYTES * 8) throw Error('Named-climb catalog file expands too far.');
	return JSON.parse(text);
}

/**
 * Same-origin named-climb catalog. The manifest is small and cached; only packs whose
 * geographic box intersects the track's box are downloaded, and successful loads are memoized.
 */
export function httpNamedClimbCatalog(
	fetchFile: FetchFile = fetchStatic,
	base = '/climbs/'
): NamedClimbCatalogPort {
	let manifest: Promise<Result<NamedClimbCatalogManifest>> | null = null;
	const packs = new Map<string, Promise<Result<readonly NamedClimbCatalogEntry[]>>>();

	/** Keeps an answer for next time, but forgets a failure so it is tried again. */
	function remember<T>(promise: Promise<Result<T>>, forget: () => void): Promise<Result<T>> {
		void promise.then((result) => result.ok || forget());
		return promise;
	}

	/** The list that says which file holds which region. */
	function loadManifest(): Promise<Result<NamedClimbCatalogManifest>> {
		manifest ??= remember(
			(async () => {
				try {
					const response = await fetchFile(`${base}manifest.json`);
					if (!response.ok) return err(`Named-climb catalog returned HTTP ${response.status}.`);
					const json = await response.json();
					const parsed = parseNamedClimbManifest(json);
					return parsed.ok
						? ok(parsed.value)
						: err(`Named-climb catalog manifest is invalid: ${parsed.error}`);
				} catch (error) {
					return err(
						`Named-climb catalog unavailable (${error instanceof Error ? error.message : String(error)}). Connect once to load it.`
					);
				}
			})(),
			() => (manifest = null)
		);
		return manifest;
	}

	/** Reads and checks the climbs of one region. */
	async function loadPack(file: string): Promise<Result<readonly NamedClimbCatalogEntry[]>> {
		let pack = packs.get(file);
		if (!pack) {
			pack = remember(
				(async () => {
					try {
						let response = await fetchFile(`${base}${file}`);
						// The Android build packs .json.gz assets decompressed under the .json name
						// (AGP mergeAssets); readJson accepts both encodings.
						if (response.status === 404 && file.endsWith('.json.gz'))
							response = await fetchFile(`${base}${file.replace(/\.json\.gz$/, '.json')}`);
						if (!response.ok)
							return err(`Named-climb catalog pack returned HTTP ${response.status}.`);
						const parsed = parseNamedClimbPack(await readJson(response));
						if (!parsed.ok) return err(`Named-climb catalog pack is invalid: ${parsed.error}`);
						await forgetOlderClimbFiles(file).catch(() => undefined);
						return parsed;
					} catch (error) {
						return err(
							`Named-climb catalog unavailable (${error instanceof Error ? error.message : String(error)}). Connect once to load it.`
						);
					}
				})(),
				() => packs.delete(file)
			);
			packs.set(file, pack);
		}
		return pack;
	}

	/** The climbs of only those regions the track passes. */
	async function forTrack(box: NamedClimbCatalogBBox) {
		const found = await loadManifest();
		if (!found.ok) return found;
		const selected = found.value.packs.filter((pack) => namedPackIntersects(box, pack.bbox));
		const entries: NamedClimbCatalogEntry[] = [];
		for (const pack of selected) {
			const loaded = await loadPack(pack.file);
			if (!loaded.ok) return loaded;
			entries.push(...loaded.value);
		}
		return ok(entries);
	}

	return {
		forTrack,
		/** The climbs of all regions. */
		async list() {
			const found = await loadManifest();
			if (!found.ok) return found;
			const entries: NamedClimbCatalogEntry[] = [];
			for (const pack of found.value.packs) {
				const loaded = await loadPack(pack.file);
				if (!loaded.ok) return loaded;
				entries.push(...loaded.value);
			}
			return ok(entries);
		},
		/** Which catalog this install holds, from the manifest; an honest error when offline. */
		async describe() {
			const found = await loadManifest();
			return found.ok
				? ok({
						version: found.value.version,
						count: found.value.count,
						packs: found.value.packs.length
					})
				: found;
		}
	};
}
