// SPDX-License-Identifier: Apache-2.0
import { application } from '$lib/composition';
import { ok } from '$lib/shared-kernel/types';

/** A workout under the title the library gives it; a stored one keeps its own name. */
export async function namedWorkout(id: string) {
	const app = await application();
	const found = await app.get(id);
	if (!found.ok) return found;
	const catalog = await app.listCatalog({ sport: found.value.sport }).catch(() => null);
	const entry = catalog?.ok
		? catalog.value.items.find((item) => item.id === id && item.source === 'library')
		: undefined;
	return ok({ name: entry?.title ?? found.value.name, sport: found.value.sport });
}
