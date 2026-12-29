// SPDX-License-Identifier: Apache-2.0
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from '../../../../e2e/fixtures/coach-season';
import { recordings, seedAthlete, thresholds, TODAY } from '../../../../e2e/fixtures/athlete-year';

const here = fileURLToPath(new URL('./', import.meta.url));
const SIZES = { phone: [390, 844], desk: [1392, 850] } as const;
type Size = keyof typeof SIZES;
mkdirSync(`${here}css`, { recursive: true });
copyFileSync(`${here}../../../../static/icons/192.png`, `${here}icon.png`);

/** Which drawings belong to which pages; see the scripts of these names. */
const DRAWINGS: [RegExp, string[]][] = [
	[/^coach$/, ['coach']],
	[/^goal/, ['posters']],
	[/^library/, ['library']],
	[/^athlete/, ['athlete']],
	[/^(time-(?!new)|climb-|race-)/, ['worlds', 'time']],
	[/^routes/, ['routes']],
	[/^train$/, ['train']],
	[/^(time|activities|heatmap)-new$|^error$/, ['empty']]
];
const scripts = (name: string) => [
	...['drawings', 'figures', 'places', 'people', 'lands'].map((kit) => `../${kit}.js`),
	'art.js',
	...(DRAWINGS.find(([test]) => test.test(name))?.[1] ?? []).map((own) => `${own}.js`)
];

/** The page as it stands: no scripts, canvases as pictures, values of inputs as attributes. */
const still = () => {
	for (const canvas of document.querySelectorAll('canvas')) {
		const image = new Image();
		image.src = canvas.toDataURL('image/webp', 0.8);
		image.className = canvas.className;
		image.style.cssText = `${canvas.style.cssText};width:${canvas.clientWidth}px;height:${canvas.clientHeight}px`;
		image.alt = '';
		canvas.replaceWith(image);
	}
	for (const input of document.querySelectorAll('input')) {
		input.setAttribute('value', input.value);
		input.toggleAttribute('checked', input.checked);
	}
	const css = [...document.querySelectorAll('style')].map((el) => [
		(el.dataset.viteDevId ?? 'page').split('/src/').pop()!.split('?')[0]!,
		el.textContent ?? ''
	]);
	const body = document.body.cloneNode(true) as HTMLElement;
	body.querySelectorAll('script, style, link, vite-error-overlay').forEach((el) => el.remove());
	const root = document.documentElement;
	return {
		css,
		attrs: [...root.attributes].map((a) => `${a.name}="${a.value}"`).join(' '),
		body: body.innerHTML.replace(/<!--.*?-->/gs, ''),
		bodyClass: document.body.className
	};
};

/** Every style of the pages, once, in the order in which the app loads them. */
const styles = new Map<string, string>();
async function open(browser: Browser, size: Size, day = '2027-02-04') {
	const [width, height] = SIZES[size];
	const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
	// The test server's certificate does not allow a service worker; the page would say so.
	await page.addInitScript(() => {
		localStorage.setItem('tmw.welcome', 'seen');
		Object.defineProperty(navigator.serviceWorker, 'register', {
			value: async () => Object.assign(new EventTarget(), { waiting: null })
		});
	});
	await installCoachClock(page, day);
	const freeze = async (name: string, wait = 700) => {
		await page.waitForTimeout(wait);
		const { css, attrs, body, bodyClass } = await page.evaluate(still);
		for (const [id, text] of css) styles.set(id!, text!);
		const names = css.map(([id]) => id);
		writeFileSync(
			`${here}${size}-${name}.html`,
			`<!doctype html>\n<!-- SPDX-License-Identifier: Apache-2.0. Written by freeze.spec.ts. -->\n<html ${attrs}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title><!-- ${names.length} styles --><link rel="stylesheet" href="css/app.css"></head><body class="${bodyClass}" data-page="${name}" data-size="${size}">${body.replaceAll('/icons/192.png', 'icon.png')}${scripts(
				name
			)
				.map((src) => `<script src="${src}"></script>`)
				.join('')}</body></html>\n`
		);
		// One file of styles for all pages; every worker writes its own, joined after the run.
		writeFileSync(
			`${here}css/${size}-${name}.json`,
			JSON.stringify(css.map(([id, text]) => [id, text]))
		);
	};
	const visit = async (path: string, name: string, wait?: number) => {
		await page.goto(path);
		await expect(page.locator('main h1').first()).toBeAttached({ timeout: 40_000 });
		await page.waitForLoadState('networkidle');
		await freeze(name, wait);
	};
	return { page, freeze, visit };
}
const press = (page: Page, name: string) =>
	page
		.getByRole('radio', { name, exact: true })
		.or(page.getByRole('tab', { name, exact: true }))
		.or(page.getByRole('button', { name, exact: true }))
		.first()
		.click({ force: true });

for (const size of Object.keys(SIZES) as Size[]) {
	test(`${size} season`, async ({ browser }) => {
		const { page, freeze, visit } = await open(browser, size);
		await seedCoachSeason(page);
		await visit('/', 'home', 1200);
		await visit('/coach', 'coach');
		await visit('/player', 'train');
		await visit('/library', 'library-medium');
		for (const [effort, name] of [
			['Easy', 'easy'],
			['Hard', 'hard'],
			['All out', 'all-out']
		] as const) {
			await press(page, effort);
			await freeze(`library-${name}`);
		}
	});
	test(`${size} rest day`, async ({ browser }) => {
		const { page, visit } = await open(browser, size, '2027-02-05');
		await seedCoachSeason(page);
		await visit('/', 'home-rest', 1200);
	});
	test(`${size} first visit`, async ({ browser }) => {
		const { page, freeze, visit } = await open(browser, size);
		await visit('/coach', 'goals');
		await page.locator('main button').filter({ hasText: /fondo/i }).first().click();
		await freeze('goal-fondo');
		await visit('/time-machine', 'time-new');
		await visit('/routes', 'routes-new');
		await visit('/activities', 'activities-new');
		await visit('/heatmap', 'heatmap-new', 2000);
		await page.goto('/no-such-page');
		await freeze('error', 1500);
	});
	test(`${size} body`, async ({ browser }) => {
		const { page, freeze, visit } = await open(browser, size, TODAY);
		await page.goto('/athlete');
		await expect(page.locator('main h1').first()).toBeAttached({ timeout: 40_000 });
		await seedAthlete(page, { recordings: recordings(), thresholds: thresholds() });
		await visit('/athlete', 'athlete', 1200);
		await press(page, 'Woman');
		await freeze('athlete-woman');
		await press(page, 'Run');
		await freeze('athlete-woman-run');
		await press(page, 'Man');
		await freeze('athlete-run');
		await press(page, 'Ride');
		await visit('/time-machine', 'time-numbers', 1200);
		for (const tab of ['Power', 'Bottles', 'Climbs']) {
			await press(page, tab);
			await freeze(`time-${tab.toLowerCase()}`, 900);
		}
		for (const [label, name] of [
			["Alpe d'Huez", 'alpe'],
			['Col du Galibier', 'galibier'],
			['Mur de Huy', 'huy'],
			['40 km flat', 'flat']
		] as const) {
			await page.getByRole('button', { name: label }).first().click({ force: true });
			await freeze(`climb-${name}`);
		}
		await press(page, 'Run');
		await page.waitForTimeout(400);
		const races = await page
			.locator('main button')
			.filter({ hasText: /\d:\d\d/ })
			.allTextContents();
		console.log(size, 'RACES', races.join(' | '));
		for (const [i] of races.entries()) {
			await page
				.locator('main button')
				.filter({ hasText: /\d:\d\d/ })
				.nth(i)
				.click({ force: true });
			await freeze(`race-${i + 1}`);
		}
		for (const tab of ['Numbers', 'Pace', 'Bottles']) {
			await press(page, tab);
			await freeze(`time-run-${tab.toLowerCase()}`, 900);
		}
	});
	test(`${size} routes`, async ({ browser }) => {
		const { page, freeze, visit } = await open(browser, size);
		await visit('/routes', 'routes-new');
		// A hilly loop, made up: 62 km with four climbs.
		const up = (km: number) =>
			24 +
			[
				[11, 3.2, 112],
				[23, 2.4, 86],
				[36, 4.4, 158],
				[49, 2.6, 121]
			].reduce((sum, [at, wide, high]) => sum + high! * Math.exp(-(((km - at!) / wide!) ** 2)), 0) +
			4 * Math.sin(km * 1.7);
		const points = Array.from({ length: 621 }, (_, i) => {
			const turn = (i / 620) * 2 * Math.PI;
			return `<trkpt lat="${(50.78 + 0.075 * Math.sin(turn)).toFixed(6)}" lon="${(2.8 + 0.13 * Math.cos(turn)).toFixed(6)}"><ele>${up(i / 10).toFixed(1)}</ele></trkpt>`;
		});
		await page.getByLabel('Add GPX').setInputFiles({
			name: 'route.gpx',
			mimeType: 'application/gpx+xml',
			buffer: Buffer.from(
				`<?xml version="1.0"?><gpx version="1.1" creator="freeze"><trk><name>Heuvelland loop</name><trkseg>${points.join('')}</trkseg></trk></gpx>`
			)
		});
		await freeze('routes', 1500);
	});
}
