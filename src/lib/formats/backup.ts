import { gzipSync, strFromU8 } from 'fflate';

export const gzipBackup = (bytes: Uint8Array) => gzipSync(bytes, { mtime: 0 });
export const encodeBackupBytes = (bytes: Uint8Array) => btoa(strFromU8(bytes, true));
