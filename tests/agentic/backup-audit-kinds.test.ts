// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The backup schema must accept every AuditEntry kind. `formats` may not import the coaching
 * domain (boundaries test), so instead of restating the kinds here, the two sources are compared:
 * a new audit kind in the domain fails this test until the backup schema lists it too.
 */
it('keeps the backup audit-kind enum in sync with the coaching AuditEntry kinds', () => {
	// Without its comments, which may stand between the parts this looks for.
	const model = readFileSync('src/lib/contexts/coaching/domain/model.ts', 'utf8').replace(
		/\/\*[\s\S]*?\*\//g,
		''
	);
	const entries = model.slice(
		model.indexOf('type AuditEntryBase'),
		model.indexOf('export type AuditEntry')
	);
	const declared = new Set(
		Array.from(entries.matchAll(/Readonly<\{\s*kind: '([a-z-]+)'/g), (match) => match[1])
	);
	// The AI source discriminator on PlanAdaptedAuditEntry is not an entry kind.
	declared.delete('ai');
	expect(declared.size).toBeGreaterThan(0);

	const backup = readFileSync('src/lib/formats/backup.ts', 'utf8');
	const section = backup.slice(backup.indexOf("'coaching.audit'"));
	const enumBody = section.match(/kind: z\.enum\(\[([^\]]*)\]\)/)?.[1] ?? '';
	const accepted = new Set(Array.from(enumBody.matchAll(/'([a-z-]+)'/g), (match) => match[1]));
	expect(accepted).toEqual(declared);
});
