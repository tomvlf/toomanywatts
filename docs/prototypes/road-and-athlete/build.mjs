// SPDX-License-Identifier: Apache-2.0
// Makes index.html, one file with everything in it. Usage: node docs/prototypes/road-and-athlete/build.mjs
import { rolldown } from 'rolldown';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const bundle = await rolldown({
	input: here('main.js'),
	resolve: { alias: { $lib: here('../../../src/lib') } }
});
const { output } = await bundle.generate({ format: 'es' });
const font = readFileSync(here('../home/figtree.woff2')).toString('base64');
/** The people, drawn by ../figures-3d/bake.mjs: two who move, four sports that stand still, and the cat. */
const frames = ['cyclist', 'runner', 'ride', 'run', 'swim', 'row']
	.flatMap((figure) => [`${figure}-man`, `${figure}-woman`])
	.concat('cat-sits', 'tail-sits')
	.map((name) => {
		const bytes = readFileSync(here(`../figures-3d/${name}.webp`)).toString('base64');
		return `<script type="text/plain" id="${name}">data:image/webp;base64,${bytes}</script>`;
	})
	.join('\n');
const page = readFileSync(here('page.html'), 'utf8')
	.replace('FONT', () => `data:font/woff2;base64,${font}`)
	.replace('FRAMES', () => frames)
	.replace('SCRIPT', () => output[0].code.replaceAll('</script', '<\\/script'));
writeFileSync(here('index.html'), page);
console.log(`index.html ${Math.round(page.length / 1024)} KB`);
