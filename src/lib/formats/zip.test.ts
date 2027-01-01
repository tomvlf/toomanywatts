// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { strToU8, strFromU8, zipSync, Zip, ZipDeflate } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseFit } from './fit';
import { parseGpx } from './gpx';
import { FORMAT_LIMITS } from './limits';
import { openZip, readZip, unzipEntries, writeZip, zipEntries } from './zip';

const fixture = (name: string) =>
	new Uint8Array(readFileSync(new URL(`__fixtures__/${name}`, import.meta.url)));

describe('bounded ZIP codec', () => {
	it('reads standard compressed archives and round-trips named bytes', () => {
		const result = unzipEntries(fixture('files.zip'));
		if (!result.ok) throw new Error(result.error);
		expect([...result.value.keys()]).toEqual(['route.gpx', 'notes.txt']);
		expect(strFromU8(result.value.get('notes.txt')!)).toContain('Synthetic fixture');
		expect(parseGpx(strFromU8(result.value.get('route.gpx')!)).ok).toBe(true);
		expect(unzipEntries(zipEntries(result.value))).toEqual(result);
		expect(unzipEntries(zipEntries(new Map()))).toEqual({ ok: true, value: new Map() });
	});

	it('opens a Strava-style archive without extracting recursively or guessing data', () => {
		const result = unzipEntries(fixture('strava.zip'));
		if (!result.ok) throw new Error(result.error);
		expect([...result.value.keys()]).toEqual(['activities.csv', 'activities/42.fit']);
		const activity = parseFit(result.value.get('activities/42.fit')!);
		expect(activity).toMatchObject({ ok: true, value: { sport: 'ride' } });
	});

	it('opens a validated directory and inflates only the entries that are read', () => {
		const bytes = zipSync({
			'activities.csv': [strToU8('Filename\nactivities/1.gpx\n'), { level: 0 }],
			'media/photo.jpg': [strToU8('CORRUPT-ME'), { level: 0 }]
		});
		// Damage only the photo's stored data: its checksum no longer matches.
		const at = strFromU8(bytes, true).indexOf('CORRUPT-ME');
		bytes[at] ^= 1;
		const archive = openZip(bytes);
		if (!archive.ok) throw new Error(archive.error);
		expect(archive.value.names).toEqual(['activities.csv', 'media/photo.jpg']);
		expect(archive.value.has('media/photo.jpg')).toBe(true);
		expect(archive.value.read('activities.csv')).toEqual({
			ok: true,
			value: strToU8('Filename\nactivities/1.gpx\n')
		});
		// A corrupt entry fails on its own read; an absent one is not invented.
		expect(archive.value.read('media/photo.jpg')).toEqual({
			ok: false,
			error: expect.stringContaining('checksum mismatch')
		});
		expect(archive.value.read('activities/1.gpx')).toBeUndefined();
		// Extracting everything still rejects the archive as a whole.
		expect(unzipEntries(bytes).ok).toBe(false);
		expect(openZip(bytes.slice(0, 40)).ok).toBe(false);
	});

	it('reads a few files out of a huge archive in parts, whatever else is in it', () => {
		// 9,000 photos and one video of 4 GB, as a long Strava history has them.
		const files: Record<string, Uint8Array> = { 'activities.csv': strToU8('Filename\n') };
		for (let i = 0; i < 9000; i++) files[`media/${i}.jpg`] = strToU8('photo');
		files['media/ride.mp4'] = strToU8('video'.repeat(1000));
		files['activities/1.gpx'] = strToU8('<gpx/>');
		const bytes = zipSync(files, { level: 0 });
		const view = new DataView(bytes.buffer);
		const name = strFromU8(bytes, true).lastIndexOf('media/ride.mp4');
		view.setUint32(name - 46 + 24, 0xf0000000, true);

		const parts: number[] = [];
		const archive = openZip({
			size: bytes.length,
			read(start, end) {
				parts.push(end - start);
				return bytes.slice(start, end);
			}
		});
		if (!archive.ok) throw new Error(archive.error);
		const opening = parts.length;
		expect(archive.value.read('activities/1.gpx')).toEqual({ ok: true, value: strToU8('<gpx/>') });
		// The end and the directory, then one header and one file: nothing is read twice.
		expect(opening).toBe(2);
		expect(parts.length).toBe(4);
		expect(parts.at(-1)).toBeLessThan(100);
		// Only the oversized file itself is refused.
		expect(archive.value.read('media/ride.mp4')).toMatchObject({
			ok: false,
			error: expect.stringContaining('expansion limit')
		});
	});

	it('accepts data descriptors from a streaming ZIP producer', () => {
		const chunks: Uint8Array[] = [];
		const zip = new Zip((error, chunk) => {
			if (error) throw error;
			chunks.push(chunk);
		});
		const file = new ZipDeflate('stream.txt');
		zip.add(file);
		file.push(strToU8('hello '), false);
		file.push(strToU8('world'), true);
		zip.end();
		const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
		let offset = 0;
		for (const chunk of chunks) {
			bytes.set(chunk, offset);
			offset += chunk.length;
		}
		expect(unzipEntries(bytes)).toEqual({
			ok: true,
			value: new Map([['stream.txt', strToU8('hello world')]])
		});
		const damaged = bytes.slice();
		const view = new DataView(damaged.buffer);
		for (let i = 0; i < damaged.length - 16; i++) {
			if (view.getUint32(i, true) === 0x08074b50) {
				damaged[i + 4] ^= 1;
				break;
			}
		}
		expect(unzipEntries(damaged).ok).toBe(false);
	});

	it('rejects missing footers, corrupt payloads, and mismatched local/central headers', () => {
		const stored = zipEntries(new Map([['note.txt', strToU8('hello')]]));
		const damaged = stored.slice();
		damaged[38] ^= 1;
		const localHeader = stored.slice();
		new DataView(localHeader.buffer).setUint32(22, 400, true);
		for (const bytes of [
			stored.subarray(0, -1),
			stored.subarray(0, 43),
			damaged,
			localHeader,
			new Uint8Array(0)
		]) {
			expect(unzipEntries(bytes).ok).toBe(false);
		}
	});

	it('rejects traversal, duplicate names, unsupported encryption and ZIP64', () => {
		expect(unzipEntries(zipSync({ '../outside': strToU8('no') })).ok).toBe(false);
		const duplicate = zipSync({ a: strToU8('a'), b: strToU8('b') }, { level: 0 });
		for (let i = 0; i < duplicate.length; i++) {
			if (duplicate[i] === 98) duplicate[i] = 97;
		}
		expect(unzipEntries(duplicate).ok).toBe(false);
		const encrypted = fixture('files.zip');
		encrypted[6] |= 1;
		expect(unzipEntries(encrypted).ok).toBe(false);
		const zip64 = fixture('files.zip');
		new DataView(zip64.buffer).setUint16(zip64.length - 12, 65535, true);
		expect(unzipEntries(zip64).ok).toBe(false);
	});

	it('enforces count, entry size and expansion-ratio limits before inflating', () => {
		const count = zipSync(
			Object.fromEntries(
				Array.from({ length: FORMAT_LIMITS.zipEntries + 1 }, (_, i) => [`${i}`, new Uint8Array()])
			)
		);
		const bomb = zipSync({ zeros: new Uint8Array(1024 * 1024) });
		const oversized = fixture('files.zip');
		const view = new DataView(oversized.buffer);
		for (let i = 0; i < oversized.length - 46; i++) {
			if (view.getUint32(i, true) === 0x02014b50) {
				view.setUint32(i + 24, FORMAT_LIMITS.entryBytes + 1, true);
				break;
			}
		}
		for (const bytes of [count, bomb, oversized]) expect(unzipEntries(bytes).ok).toBe(false);
	});

	it('checks actual expanded bytes against declared sizes, even when headers lie', () => {
		const bytes = zipSync({ text: strToU8('some text with a little repetition '.repeat(5)) });
		const view = new DataView(bytes.buffer);
		view.setUint32(22, 1, true);
		for (let i = 0; i < bytes.length - 46; i++) {
			if (view.getUint32(i, true) === 0x02014b50) {
				view.setUint32(i + 24, 1, true);
				break;
			}
		}
		expect(unzipEntries(bytes)).toMatchObject({
			ok: false,
			error: expect.stringContaining('expanded data')
		});
	});

	it('reads chunked input, reports read failures and cancels oversized streams', async () => {
		const bytes = fixture('files.zip');
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				for (let i = 0; i < bytes.length; i += 11) controller.enqueue(bytes.subarray(i, i + 11));
				controller.close();
			}
		});
		expect(await readZip(stream)).toEqual(unzipEntries(bytes));
		expect(
			await readZip(
				new ReadableStream({
					start(c) {
						c.error(new Error('read failed'));
					}
				})
			)
		).toMatchObject({ ok: false, error: expect.stringContaining('read failed') });
		let cancelled = false;
		const oversized = new ReadableStream({
			start(c) {
				c.enqueue(new Uint8Array(FORMAT_LIMITS.inputBytes + 1));
			},
			cancel() {
				cancelled = true;
			}
		});
		expect((await readZip(oversized)).ok).toBe(false);
		expect(cancelled).toBe(true);
		const locked = new ReadableStream<Uint8Array>();
		const reader = locked.getReader();
		expect((await readZip(locked)).ok).toBe(false);
		reader.releaseLock();
	});

	it('writes async entries and explicitly reports duplicate or failed input', async () => {
		async function* entries() {
			yield ['hello.txt', strToU8('hello')] as const;
		}
		const result = await writeZip(entries());
		if (!result.ok) throw new Error(result.error);
		expect(unzipEntries(result.value)).toEqual({
			ok: true,
			value: new Map([['hello.txt', strToU8('hello')]])
		});
		async function* duplicates() {
			yield* entries();
			yield* entries();
		}
		expect((await writeZip(duplicates())).ok).toBe(false);
		async function* failed() {
			yield* entries();
			throw new Error('export source failed');
		}
		expect(await writeZip(failed())).toMatchObject({
			ok: false,
			error: expect.stringContaining('export source failed')
		});
		expect(() => zipEntries(new Map([['/root', new Uint8Array()]]))).toThrow(RangeError);
	});
});
