// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "is the chat connected?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { AiConnection } from '../../domain/model';
import type { AiKeyStore } from '../../domain/ports';
import { withoutKey } from '../use-cases/ConnectAiProvider';

export type { AiConnection } from '../../domain/model';

/** How the advisor is connected, without the key; null when this browser holds no link. */
export const readAiConnection = (store: AiKeyStore) => (): Result<AiConnection | null> => {
	const read = store.read();
	if (!read.ok) return read;
	return ok(read.value && withoutKey(read.value));
};
