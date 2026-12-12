import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { deleteDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import type { BackupV3 } from '../domain/model';
import { backupStores } from '../domain/model';
import { browserBackupStore } from './backup';
import { withTrainingDB } from './db';
import { encodeBackup } from './workers/backup.codec.worker';

const exportedAt = '2026-01-01T00:00:00.000Z';
afterEach(async () => deleteDB('tmw'));

it('exports all stores, base64-encodes snapshot bytes and excludes nested credentials', async () => {
	const conversation = {
		id: 'chat',
		messages: [{ role: 'user', text: 'Question', 'tmw.ai-chat.api-key': 'never-export-this' }]
	};
	await withTrainingDB(async (db) => {
		await db.put('ai-chat.conversations', conversation);
		await db.put('persistence.snapshots', {
			id: 'snapshot',
			at: exportedAt,
			bytes: Uint8Array.of(5, 9),
			sha256: 'example',
			reason: 'manual'
		});
	});

	let saved = '';
	const save = vi.fn(async (content: Response) => {
		saved = gunzipSync(await content.arrayBuffer()).toString();
		return null;
	});
	const result = await browserBackupStore({ encode: encodeBackup, save }).exportBackup(exportedAt);
	expect(result).toMatchObject({ ok: true, value: { records: 12, savedToFile: false } });
	expect(save).toHaveBeenCalledOnce();
	expect(saved).not.toContain('never-export-this');
	const { checksum, ...backup }: BackupV3 = JSON.parse(saved);
	expect(backup).toMatchObject({
		version: 3,
		exportedAt,
		stores: {
			'ai-chat.conversations': [{ id: 'chat', messages: [{ role: 'user', text: 'Question' }] }],
			'persistence.snapshots': [{ id: 'snapshot', bytes: 'BQk=' }]
		}
	});
	expect(Object.keys(backup.stores).sort()).toEqual([...backupStores].sort());
	expect(checksum).toBe(createHash('sha256').update(JSON.stringify(backup)).digest('hex'));
});
