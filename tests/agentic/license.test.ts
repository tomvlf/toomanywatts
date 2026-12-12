import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('allows only explicitly approved permissive licenses for runtime dependencies', () => {
	const lock: {
		packages: Record<string, { dev?: boolean; license?: string }>;
	} = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
	const allowed = new Set(['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC']);
	const violations = Object.entries(lock.packages)
		.filter(([path, entry]) => path && !entry.dev && !allowed.has(entry.license ?? ''))
		.map(([path, entry]) => `${path}: ${entry.license ?? 'missing license'}`);
	expect(violations).toEqual([]);
});
