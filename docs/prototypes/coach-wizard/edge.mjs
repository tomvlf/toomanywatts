// SPDX-License-Identifier: Apache-2.0
// The awkward cases: a goal that does not fit the chosen days, a plan without an event, no
// training days at all, keyboard-only use and the text grammar of prototype 10.
import { chromium } from '@playwright/test';
const out = process.argv[2];
if (!out) {
	console.error('Usage: node edge.mjs <folder for screenshots>');
	process.exit(2);
}
const here = new URL('.', import.meta.url);
const names = {
	1: 'one-question',
	2: 'ready-made',
	3: 'posters',
	4: 'your-week',
	5: 'calendar',
	6: 'one-sentence',
	7: 'the-climb',
	8: 'three-plans',
	9: 'checkout',
	10: 'just-type',
	11: 'poster-climb'
};
const at = (days) => {
	const d = new Date();
	d.setHours(12, 0, 0, 0);
	d.setDate(d.getDate() + days);
	return d;
};
const iso = (d) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const browser = await chromium.launch();
const log = [];
async function open(n, width = 390) {
	const context = await browser.newContext({
		viewport: { width, height: 844 },
		reducedMotion: 'reduce'
	});
	const page = await context.newPage();
	page.setDefaultTimeout(4000);
	page.on('pageerror', (e) => log.push(`${n} error ${e.message}`));
	await page.goto(new URL(`${n}-${names[n]}.html`, here).href);
	return page;
}
const click = async (page, selector) => {
	await page.locator(selector).filter({ visible: true }).first().click();
	await page.waitForTimeout(200);
};
async function date(page, days) {
	const day = page.locator(`[data-date="${iso(at(days))}"]`).filter({ visible: true });
	const shown = page.locator('.cal-grid [data-date]').filter({ visible: true }).first();
	for (let i = 0; i < 8 && !(await day.count()); i++)
		await click(
			page,
			(await shown.getAttribute('data-date')) > iso(at(days)) ? '[data-go="-1"]' : '[data-go="1"]'
		);
	await click(page, `[data-date="${iso(at(days))}"]`);
}
async function setup(n, goal, days, width) {
	const page = await open(n, width);
	const pick = `[data-goal="${goal}"]`;
	if (n === 2) await click(page, '[data-row="goal"]');
	if (n === 4) await click(page, '.primary');
	if (n === 5) await click(page, '#goal');
	if (n === 6) await click(page, '[data-blank="goal"]');
	if (n === 10) {
		await page.fill(
			'#line',
			`${goal === 'fitness' ? 'get fitter' : 'mountain stage race'} in ${days / 7} weeks`
		);
		return page;
	}
	await click(page, pick);
	if (n === 2 && goal === 'fitness') await click(page, '[data-row="date"]');
	await date(page, days);
	if (n === 1) {
		await click(page, '.primary');
		if (goal !== 'fitness') await click(page, '.primary');
	}
	if (n === 2 && goal === 'fitness') await click(page, '[data-row="days"]');
	return page;
}
const jobs = [];
for (const n of Object.keys(names).map(Number)) {
	jobs.push(async () => {
		const page = await setup(n, 'mountain-stage-5', 112);
		const text = await page.locator('body').innerText();
		if (n !== 8 && !/asks for|short/.test(text)) log.push(`${n} gap not shown`);
		await page.screenshot({ path: `${out}/${n}-gap.png` });
		const fix = page.locator('[data-fix], #fix, .gap button').filter({ visible: true });
		if (await fix.count()) {
			await fix.first().click();
			await page.waitForTimeout(200);
			if (/This goal asks for/.test(await page.locator('body').innerText()))
				log.push(`${n} suggested day did not close the gap`);
		} else if (n !== 8) log.push(`${n} no suggested fix`);
		await page.context().close();
	});
	jobs.push(async () => {
		const page = await setup(n, 'fitness', 84);
		await page.screenshot({ path: `${out}/${n}-fit.png` });
		await page.context().close();
	});
	jobs.push(async () => {
		const page = await setup(n, 'marathon', 140, 320).catch(
			(e) => (log.push(`${n} at 320 px: ${e.message.split('\n')[0]}`), null)
		);
		if (!page) return;
		const wide = await page.evaluate(() => document.documentElement.scrollWidth);
		if (wide > 321) log.push(`${n} overflows a 320 px phone: ${wide}`);
		await page.screenshot({ path: `${out}/${n}-320.png` });
		await page.context().close();
	});
}
for (const n of [9, 11])
	jobs.push(async () => {
		// Keyboard only: goal, date and create with Tab, Enter and Escape.
		const page = await open(n);
		await page.locator('[data-goal="century"]').focus();
		await page.keyboard.press('Enter');
		await page.locator('[data-go="1"]').focus();
		await page.keyboard.press('Enter');
		await page.locator('.cal-grid button:not(:disabled)').first().focus();
		await page.keyboard.press('Enter');
		await page.locator('#more').focus();
		await page.keyboard.press('Enter');
		await page.locator('dialog[open]').waitFor();
		await page.keyboard.press('Escape');
		if (await page.locator('dialog[open]').count())
			log.push(`${n} Escape does not close the sheet`);
		await page.locator('#go').focus();
		await page.keyboard.press('Enter');
		await page
			.locator('.finish[open]')
			.waitFor()
			.catch(() => log.push(`${n} keyboard flow failed`));
		await page.context().close();
	});
jobs.push(async () => {
	const page = await open(10);
	const y = new Date().getFullYear();
	const cases = [
		['half marathon 12 oct tue-thu sat', 'Half marathon|12 Oct|Tue, Wed, Thu, Sat'],
		['marathon sunday 11 april weekends', 'Marathon|11 Apr|Sat, Sun'],
		['fondo april 25th every day not mon', 'Gran fondo|25 Apr|Tue, Wed, Thu, Fri, Sat, Sun'],
		['get fitter in 12 weeks weekdays', `Get fitter|${at(84).getDate()} |Mon, Tue, Wed, Thu, Fri`],
		['100 km 5/6 monday wednesday fridays', '100 km ride|5 Jun|Mon, Wed, Fri'],
		['trail 31 feb', 'Trail stage race||Tue, Thu, Sat, Sun'],
		['sportive tomorrow', 'Gran fondo||Tue, Thu, Sat, Sun'],
		['', '||Tue, Thu, Sat, Sun']
	];
	for (const [text, want] of cases) {
		await page.fill('#line', text);
		const got = await page.locator('.got b').allInnerTexts();
		want.split('|').forEach((w, i) => {
			if (w ? !got[i].includes(w) : i < 2 && got[i])
				log.push(`10 "${text}" gave ${got.join('|')}, wanted ${want}`);
		});
	}
	await page.context().close();
	log.push(`grammar: ${cases.length} phrases tried (${y})`);
});
await Promise.all(
	Array.from({ length: 8 }, async () => {
		for (let job; (job = jobs.shift());)
			await job().catch((e) =>
				log.push(`job failed: ${e.message.split('\n').slice(0, 3).join(' ')}`)
			);
	})
);
await browser.close();
console.log(log.join('\n'));
