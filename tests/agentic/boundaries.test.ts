// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { files, root } from './files';
it('keeps layers, shared code, workers and subdomains isolated', () => {
	const violations: string[] = [];
	for (const { file, source, imports } of files) {
		if (/\+server\.|\.server\.|\/server\//.test(file)) violations.push(file);
		if (!file.startsWith(root + '/')) {
			if (
				/^src\/lib\/(formats|shared-kernel)\//.test(file) &&
				imports.some((path) => path.startsWith(root))
			)
				violations.push(file);
			continue;
		}
		const [name, layer] = file.slice(root.length + 1).split('/');
		const sub = file.match(/\/(terrain|performance)\//)?.[1];
		const base = `${root}/${name}/`;
		const worker = file.endsWith('.worker.ts');
		if (
			(layer === 'domain' || worker) &&
			/\b(navigator|document|window|indexedDB|fetch)\b/.test(source)
		)
			violations.push(file);
		for (const path of imports) {
			const local = path.startsWith(base) ? path.slice(base.length) : '';
			const shared = path.startsWith('src/lib/shared-kernel/');
			const codec = path.startsWith('src/lib/formats');
			const foreign = path.startsWith(root + '/') && !local;
			const exposed =
				/^src\/lib\/contexts\/[^/]+\/(domain\/ports(?:\.ts)?$|application\/(dto(?:\.ts)?$|queries\/))/.test(
					path
				);
			if (
				(foreign && !exposed) ||
				(layer === 'domain' && !shared && !local.startsWith('domain/')) ||
				(worker &&
					!shared &&
					!local.startsWith('domain/') &&
					!(codec && file.endsWith('codec.worker.ts'))) ||
				(codec && !worker && !file.includes('/infrastructure/acl/')) ||
				(layer === 'ui' &&
					(/^(domain|infrastructure)\//.test(local) || path.includes('/domain/'))) ||
				(layer === 'application' && /^(ui|infrastructure)\//.test(local)) ||
				(layer === 'infrastructure' && /^(ui|application)\//.test(local)) ||
				(sub && /\/(terrain|performance)\//.test(local) && !local.includes(`/${sub}/`)) ||
				(path === 'src/lib/composition' &&
					!file.endsWith('/infrastructure/module.ts') &&
					layer !== 'ui')
			)
				violations.push(`${file} -> ${path}`);
		}
	}
	expect(violations).toEqual([]);
});

it('runs full-buffer FIT/ZIP codecs only in codec workers, never on the main thread', () => {
	// parseFit/readZip/unzipEntries need the whole buffer in memory, so the fit/zip
	// modules (and the barrel that re-exports them) may only be imported by codec
	// workers. The formats library itself is exempt as the re-exporter.
	const offenders = files.flatMap(({ file, imports }) =>
		file.startsWith('src/lib/formats/') || file.endsWith('codec.worker.ts')
			? []
			: imports
					.filter(
						(path) =>
							/^src\/lib\/formats(\/index)?$/.test(path) ||
							/^src\/lib\/formats\/(fit|zip)$/.test(path)
					)
					.map((path) => `${file} -> ${path}`)
	);
	expect(offenders).toEqual([]);
});
