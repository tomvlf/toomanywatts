// SPDX-License-Identifier: Apache-2.0
// Makes index.html, one file with everything in it. Usage: node docs/prototypes/water-road/build.mjs
import { rolldown } from 'rolldown';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const bundle = await rolldown({
	input: here('main.js'),
	resolve: { alias: { $lib: here('../../../src/lib') } },
	plugins: [
		{
			// The app's rower knows two poses; the preview gives it every pose between them.
			name: 'poses-between',
			transform(code, id) {
				if (!id.endsWith('art/behind.js')) return;
				const swap = (from, to) => {
					if (!code.includes(from)) throw new Error(`behind.js changed: ${from}`);
					code = code.replace(from, to);
				};
				swap(
					'const s = SEAT[pose];',
					"const s = SEAT[pose] ?? pose; if (s === pose) pose = s.way < 0.5 ? 'catch' : 'finish';"
				);
				swap(
					"pose === 'catch' ? [22.4 * k, (from[1] + to[1]) / 2 - 1] : [26.5 * k, s.shoulder + 27]",
					"mix([22.4 * k, (from[1] + to[1]) / 2 - 1], [26.5 * k, s.shoulder + 27], s.way ?? (pose === 'catch' ? 0 : 1))"
				);
				return code;
			}
		}
	]
});
const { output } = await bundle.generate({ format: 'es' });
const font = readFileSync(here('../home/figtree.woff2')).toString('base64');
/** The frames of a swimmer, drawn by body/bake.mjs. */
const frames = (who) =>
	`data:image/webp;base64,${readFileSync(here(`swimmer-${who}.webp`)).toString('base64')}`;
const page = readFileSync(here('page.html'), 'utf8')
	.replace('FONT', () => `data:font/woff2;base64,${font}`)
	.replace('WOMANFRAMES', () => frames('woman'))
	.replace('MANFRAMES', () => frames('man'))
	.replace('SCRIPT', () => output[0].code.replaceAll('</script', '<\\/script'));
writeFileSync(here('index.html'), page);
console.log(`index.html ${Math.round(page.length / 1024)} KB`);
