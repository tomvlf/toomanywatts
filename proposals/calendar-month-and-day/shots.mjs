// SPDX-License-Identifier: Apache-2.0
// Photographs prototype 1 in every state the page must match, on three screens: as the owner
// picked it, and with the planned bars' edge and the two color sets of colors.css laid over it.
// Usage: node proposals/calendar-month-and-day/shots.mjs <out folder>
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Usage: node proposals/calendar-month-and-day/shots.mjs <out folder>');
mkdirSync(out, { recursive: true });
const proto = new URL('../../docs/prototypes/calendar/1-month-and-day.html', import.meta.url).href;
const colors = readFileSync(new URL('colors.css', import.meta.url), 'utf8');
/** The prototype's own variables, filled from the page's tokens. */
const token = (name) => `var(--color-calendar-${name})`;
const overlay = `${colors}
:root { --bg: ${token('surface')}; --text: ${token('ink')}; --muted: ${token('muted')};
	--focus: ${token('focus')}; --easy: ${token('easy')}; --long: ${token('long')};
	--hard: ${token('hard')}; --other: ${token('other')}; --soft: ${token('selected')};
	--line: ${token('selected')}; --accent: ${token('ink')}; --on-accent: ${token('surface')}; }
.day.off { color: ${token('muted')}; }
.day.today .n { color: ${token('surface')}; }
.day.sel { background: ${token('selected')}; }
.day .bar { background: color-mix(in srgb, var(--kind) 34%, ${token('surface')}); }
.day .bar.planned { border: 1.5px solid var(--kind); }
.day .bar.missed { border-color: ${token('line')}; }
.day .bar.planned em { padding: 0 5.5px; color: ${token('ink')}; }
.day .bar.done em { color: ${token('on-bar')}; }
.day .bar.done.k-long em { color: ${token('on-long')}; }
.day .bar.missed em { color: ${token('muted')}; padding: 0 5.5px; }
.day.off .bar { opacity: 1; }
.day.off .bar.done, .day.off .bar.done.k-long { background: color-mix(in srgb, var(--kind) 45%, ${token('surface')}); opacity: 1; }
.day.off .bar.planned { background: color-mix(in srgb, var(--kind) 14%, ${token('surface')}); border-color: color-mix(in srgb, var(--kind) 55%, ${token('surface')}); }
.day.off .bar.k-easy em, .day.off .bar.k-long em, .day.off .bar.k-hard em, .day.off .bar.k-other em { color: ${token('ink')}; }
.sheet { background: ${token('surface')}; --text: ${token('ink')}; --muted: ${token('muted')};
	--soft: ${token('selected')}; --line: ${token('selected')}; }
.sheet > .card { background: none; color: inherit; }
.rows span small { color: ${token('warn')}; }
.rows em { background: ${token('ink')}; color: ${token('surface')}; }
.month { background: ${token('surface')}; }
.card { background: ${token('card')}; color: ${token('card-ink')}; --dim: ${token('card-muted')};
	--tool: ${token('card-tool')}; --on-tool: ${token('card-ink')}; --accent: ${token('card-ink')};
	--on-accent: ${token('card')}; --long: ${token('card-long')}; --other: ${token('card-other')}; }`;
const SCREENS = [
	['phone', 390, 844],
	['small', 360, 640],
	['desktop', 1360, 850]
];
const LOOKS = ['picked', 'light', 'dark'];
let count = 0;
const browser = await chromium.launch();
await Promise.all(
	SCREENS.map(async ([screen, width, height]) => {
		for (const look of LOOKS) {
			const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
			const open = async (state) => {
				await page.goto(`${proto}?state=${state}`);
				if (look !== 'picked') await page.addStyleTag({ content: overlay });
				if (look === 'dark')
					await page.evaluate(() => (document.documentElement.dataset.dark = ''));
			};
			const shot = async (name) => {
				await page.waitForTimeout(150);
				await page.screenshot({ path: join(out, `${look}-${screen}-${name}.png`) });
				count++;
			};
			await open('normal');
			await shot('today');
			await page.click('[data-day="2026-12-22"]');
			await shot('done');
			await page.click('[data-day="2026-12-26"]');
			await shot('planned');
			await page.click('[data-move]');
			await shot('move');
			await page.click('dialog [data-to="2026-12-25"]');
			await shot('moved');
			await page.click('[data-undo]');
			await page.click('[data-step="-1"]');
			await page.click('[data-day="2026-11-29"]');
			await shot('missed');
			await page.click('[data-goal]');
			await shot('goal');
			for (const state of ['done', 'rest', 'noplan', 'new']) {
				await open(state);
				await shot(`state-${state}`);
			}
			await open('rest');
			await page.click('[data-day="2026-12-25"]');
			if (await page.locator('[data-add]').count()) {
				await page.click('[data-add]');
				await shot('add');
			}
			await page.close();
		}
	})
);
await browser.close();
console.log(`${count} pictures in ${out}`);
