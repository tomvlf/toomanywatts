import { GetStorageQuota } from './application/use-cases/GetStorageQuota';
import { browserStorageQuota } from './infrastructure/quota';

export { register } from './infrastructure/module';

export const storageQuota = () => GetStorageQuota(browserStorageQuota());
