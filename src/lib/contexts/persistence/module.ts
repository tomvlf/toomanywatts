import { ExportBackup } from './application/use-cases/ExportBackup';
import { GetStorageQuota } from './application/use-cases/GetStorageQuota';
import { browserBackupStore } from './infrastructure/backup';
import { browserStorageQuota } from './infrastructure/quota';

export { register } from './infrastructure/module';

export const storageQuota = () => GetStorageQuota(browserStorageQuota());
export const exportBackup = () => ExportBackup(browserBackupStore(), { now: Date.now });
