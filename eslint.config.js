// SPDX-License-Identifier: Apache-2.0
import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';
import { importX } from 'eslint-plugin-import-x';
import { readdirSync } from 'node:fs';

const root = './src/lib/contexts';
const names = readdirSync(root);
const zones = names.flatMap((name) => {
	const ctx = `${root}/${name}`;
	return [
		{
			target: `${ctx}/domain`,
			from: [`${ctx}/application`, `${ctx}/ui`, `${ctx}/infrastructure`, './src/lib/formats']
		},
		{ target: `${ctx}/application`, from: [`${ctx}/infrastructure`, `${ctx}/ui`] },
		{ target: `${ctx}/ui`, from: [`${ctx}/domain`, `${ctx}/infrastructure`] },
		{ target: `${ctx}/infrastructure`, from: [`${ctx}/application`, `${ctx}/ui`] },
		...names
			.filter((other) => other !== name)
			.map((other) => ({
				target: ctx,
				from: `${root}/${other}`,
				except: [
					'./application/queries',
					'./application/dto.ts',
					...(name === 'ai-chat' ? [] : ['./domain/ports.ts'])
				]
			}))
	];
});

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node }
		},
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off',
			'@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		files: ['src/lib/contexts/**/*.{ts,svelte}'],
		ignores: ['**/*.test.ts'],
		plugins: { 'import-x': importX },
		settings: { 'import-x/resolver': { typescript: true } },
		rules: { 'import-x/no-restricted-paths': ['error', { zones }] }
	}
);
