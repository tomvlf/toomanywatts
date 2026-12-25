// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import {
	DEFAULT_AI_MODEL,
	keyHint,
	parseAiKey,
	type AiConnection,
	type StoredAiConnection
} from '../../domain/model';
import type { AiKeyStore, AiModelCatalog, Clock, RideInProgress } from '../../domain/ports';
import '../../domain/events';

/** Strip the key: pages only ever see how the advisor is connected. */
export const withoutKey = ({
	provider,
	model,
	connectedAt,
	keyHint: hint
}: StoredAiConnection): AiConnection => ({ provider, model, connectedAt, keyHint: hint });

type ConnectDeps = Readonly<{
	store: AiKeyStore;
	catalog: AiModelCatalog;
	clock: Clock;
	riding: RideInProgress;
	bus: EventBus;
}>;

/**
 * Check a key with Mistral, then keep it in this browser. Nothing is stored unless Mistral
 * accepted the key and offers the chosen model, so a typo never looks connected.
 */
export const ConnectAiProvider =
	(deps: ConnectDeps) =>
	async (raw: string, model: string = DEFAULT_AI_MODEL): Promise<Result<AiConnection>> => {
		if (deps.riding()) return err('AI waits until the ride ends.');
		const key = parseAiKey(raw);
		if (!key.ok) return key;
		const models = await deps.catalog.list(key.value);
		if (!models.ok) return models;
		if (!models.value.includes(model))
			return err('That model is not available to this key. Pick one Mistral lists.');
		const connection: StoredAiConnection = {
			provider: 'mistral',
			model,
			connectedAt: deps.clock.now(),
			keyHint: keyHint(key.value),
			key: key.value
		};
		const saved = deps.store.write(connection);
		if (!saved.ok) return saved;
		deps.bus.emit('AiConnected', { provider: connection.provider });
		return ok(withoutKey(connection));
	};

/** Forget the key and link in this browser; conversations stay on the device. */
export const DisconnectAiProvider =
	(deps: { store: AiKeyStore; bus: EventBus }) => (): Result<void> => {
		const read = deps.store.read();
		if (!read.ok) return read;
		const cleared = deps.store.clear();
		if (cleared.ok && read.value)
			deps.bus.emit('AiDisconnected', { provider: read.value.provider });
		return cleared;
	};

/** Switch model on an existing link; Mistral must offer it to this key. */
export const ChooseAiModel =
	(deps: ConnectDeps) =>
	async (model: string): Promise<Result<AiConnection>> => {
		if (deps.riding()) return err('AI waits until the ride ends.');
		const read = deps.store.read();
		if (!read.ok) return read;
		if (!read.value) return err('Connect a Mistral key first.');
		const models = await deps.catalog.list(read.value.key);
		if (!models.ok) return models;
		if (!models.value.includes(model))
			return err('That model is not available to this key. Pick one Mistral lists.');
		const connection: StoredAiConnection = { ...read.value, model };
		const saved = deps.store.write(connection);
		if (!saved.ok) return saved;
		return ok(withoutKey(connection));
	};
