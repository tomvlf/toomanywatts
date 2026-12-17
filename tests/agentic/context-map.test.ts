// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { contexts, root } from './files';
it('documents and registers every context', () => {
	expect(contexts).toHaveLength(10);
	for (const name of contexts) {
		for (const map of ['AGENTS.md', 'docs/architecture.md'])
			expect(readFileSync(map, 'utf8')).toContain(name);
		const dir = `${root}/${name}`;
		expect(readFileSync(`${dir}/CONTEXT.md`, 'utf8')).toContain('## Do not');
		expect(readFileSync(`${dir}/domain/events.ts`, 'utf8')).toContain('interface EventMap');
		expect(readFileSync(`${dir}/module.ts`, 'utf8')).toContain('register');
	}
});
