// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { files, root } from './files';
it('keeps provider access inside the gateway and chat imports inside its boundaries', () => {
	// AI writes reach other contexts only as composition-bound command ports (AGENTS.md
	// rule 3, amended for audited writes), never as imports, so the import rules below
	// still hold with full write access.
	const chat = `${root}/ai-chat/`;
	const violations: string[] = [];
	for (const { file, source, imports } of files) {
		if (file.startsWith(chat)) {
			for (const path of imports) {
				if (
					path.startsWith(root + '/') &&
					!path.startsWith(chat) &&
					!/^src\/lib\/contexts\/[^/]+\/application\/(dto(?:\.ts)?$|queries\/)/.test(path)
				)
					violations.push(`${file} -> ${path}`);
			}
			if (
				imports.some((path) => path.startsWith('src/lib/composition')) &&
				!/^\/\/[^\n]*\n\s*import type \{ Container \} from ['"]\$lib\/composition['"];\s*export function register/.test(
					source
				)
			)
				violations.push(file);
		}
		if (
			!file.startsWith(chat + 'infrastructure/gateways/') &&
			(/api\.(openai|anthropic)|generativelanguage\.googleapis|@ai-sdk|new (OpenAI|Anthropic)\b/i.test(
				source
			) ||
				(file.startsWith(chat) && /\b(fetch|XMLHttpRequest|WebSocket)\s*\(/.test(source)) ||
				imports.some((path) => /^(openai|@anthropic-ai|@google\/genai)/.test(path)))
		)
			violations.push(file);
	}
	expect(violations).toEqual([]);
});
