// SPDX-License-Identifier: Apache-2.0
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from '../../../e2e/fixtures/coach-season';

const out = fileURLToPath(new URL('./shots/', import.meta.url));
/** The room a page keeps beside the navigation: under a switch, without one, beside a rail. */
const SIZES = {
	phone: { width: 390, height: 735, scale: 1.5, tall: 1500 },
	full: { width: 390, height: 787, scale: 1.5, tall: 1500 },
	side: { width: 772, height: 338, scale: 1, tall: 900 },
	desk: { width: 1152, height: 850, scale: 1, tall: 850 }
} as const;

/** A hilly loop near Oudenaarde. The hills are made up; the shape differs per number. */
function loop(number: number) {
	const day = `2027-01-${String(5 + number * 4).padStart(2, '0')}`;
	const points = Array.from({ length: 900 }, (_, i) => {
		const turn = (i / 900) * 2 * Math.PI;
		const far = 0.05 + 0.012 * Math.sin(3 * turn + number) + 0.004 * number;
		const lat = 50.82 + far * Math.sin(turn + number) + 0.004 * Math.sin(9 * turn);
		const lon = 3.62 + 1.5 * far * Math.cos(turn + number) + 0.005 * Math.cos(11 * turn);
		const ele = 20 + 95 * Math.max(0, Math.sin(4 * turn + number)) ** 2;
		const watts = Math.round(180 + 90 * Math.max(0, Math.cos(4 * turn + number)));
		const time = new Date(Date.parse(`${day}T09:00:00Z`) + i * 6000).toISOString();
		return `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele.toFixed(1)}</ele><time>${time}</time><extensions><power>${watts}</power><h:TrackPointExtension><h:hr>${Math.round(100 + watts / 4)}</h:hr><h:cad>86</h:cad></h:TrackPointExtension></extensions></trkpt>`;
	});
	return `<?xml version="1.0"?><gpx version="1.1" creator="shots" xmlns:h="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>Hills ${number}</name><type>cycling</type><trkseg>${points.join('')}</trkseg></trk></gpx>`;
}

/** Which page of the prototype an address of the app opens; the rest stays a picture. */
const PAGES: readonly (readonly [RegExp, string])[] = [
	[/^\/$/, 'home'],
	[/^\/player$/, 'train'],
	[/^\/workout\//, 'workout'],
	[/^\/activity\//, 'activity'],
	[/^\/(library|coach|calendar|athlete|activities|climbs|heatmap|settings|chat|privacy)$/, '']
];
type Spot = [page: string, label: string, x: number, y: number, width: number, height: number];
/** Where the links of a page are, so the picture can be clicked. */
async function spots(page: Page, high: number): Promise<Spot[]> {
	const links = await page.locator('main :is(a[href], button)').evaluateAll((all) =>
		all.map((el) => {
			const box = el.getBoundingClientRect();
			const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
			const known = { Start: '/player', Change: '/library' }[name] ?? '';
			const path = el instanceof HTMLAnchorElement ? el.pathname : known;
			const at = [box.x, box.y + scrollY, box.width, box.height].map(Math.round);
			return { name: name.replace(/\s+/g, ' ').slice(0, 40), path, at };
		})
	);
	return links
		.map(({ name, path, at }): Spot => {
			const [, id] = PAGES.find(([pattern]) => pattern.test(path)) ?? [];
			const to = name === 'Back' ? 'back' : id === '' ? path.slice(1) : (id ?? '');
			return [to, name, at[0], at[1], at[2], at[3]];
		})
		.filter(([to, , , y, width, height]) => to && width && y + height <= high)
		.slice(0, 14);
}
const found: Record<string, Spot[]> = {};

async function shoot(page: Page, size: keyof typeof SIZES, name: string, wait = 1200) {
	await page.addStyleTag({
		content:
			':root{--sidebar-width:0px!important}.sidebar{display:none!important}body{padding-bottom:0!important}main>p[role=alert]:first-child{display:none!important}'
	});
	await page.evaluate(() => dispatchEvent(new Event('resize')));
	await page.waitForTimeout(wait);
	const { width, height, tall } = SIZES[size];
	const full = await page.evaluate(() => document.documentElement.scrollHeight);
	const high = name === 'coach' ? height : Math.max(height, Math.min(tall, full));
	if (name !== 'compare') found[name] = await spots(page, high);
	await page.screenshot({
		path: `${out}${size}-${name}.jpg`,
		quality: 72,
		fullPage: high > height,
		animations: 'disabled',
		clip: { x: 0, y: 0, width, height: high }
	});
}

for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
	test(size, async ({ browser }) => {
		const { width, height, scale } = SIZES[size];
		const page = await browser.newPage({
			viewport: { width, height },
			deviceScaleFactor: scale,
			reducedMotion: 'reduce'
		});
		const visit = async (path: string, name: string, wait?: number) => {
			await page.goto(path);
			await expect(page.locator('main h1').first()).toBeAttached({ timeout: 30_000 });
			await page.waitForLoadState('networkidle');
			await shoot(page, size, name, wait);
		};
		// The test server's certificate does not allow a service worker; the page would say so.
		await page.addInitScript(() =>
			Object.defineProperty(navigator.serviceWorker, 'register', {
				value: async () => Object.assign(new EventTarget(), { waiting: null })
			})
		);
		await installCoachClock(page, '2027-02-04');
		await seedCoachSeason(page);
		await visit('/', 'home');
		await visit('/player', 'train');
		await visit('/library', 'library');
		await page.locator('main a[href*="/workout/"]').first().click();
		await page.waitForURL('**/workout/**');
		await shoot(page, size, 'workout');
		await visit('/coach', 'coach');
		// Hiding the navigation widens the page, and Coach's road can then leave this week.
		const today = page.getByRole('button', { name: 'Back to today' });
		if (await today.isVisible()) {
			await today.click();
			await shoot(page, size, 'coach');
		}
		await visit('/calendar', 'calendar');
		await visit('/athlete', 'athlete');
		await visit('/chat', 'chat');
		await visit('/privacy', 'privacy');
		await page.goto('/settings#import');
		for (const number of [1, 2, 3, 4, 5]) {
			const before = await page.locator('main .number').textContent();
			await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
				name: `hills-${number}.gpx`,
				mimeType: 'application/gpx+xml',
				buffer: Buffer.from(loop(number), 'utf8')
			});
			await expect(page.locator('main .number')).not.toHaveText(before!, { timeout: 20_000 });
		}
		await visit('/settings', 'settings');
		await visit('/activities', 'activities');
		await visit('/climbs', 'climbs', 3000);
		await visit('/heatmap', 'heatmap', 5000);
		await page.goto('/activities');
		await page
			.locator('main a[href*="/activity/"]')
			.filter({ hasText: /Hills|Ride/ })
			.last()
			.waitFor();
		await page
			.locator('main tr, main li')
			.filter({ hasText: 'Hills 5' })
			.getByRole('link')
			.first()
			.click();
		await page.waitForURL('**/activity/**');
		await expect(page.locator('main canvas').first()).toBeVisible({ timeout: 20_000 });
		await shoot(page, size, 'activity', 2500);
		await page.goto(new URL('../athlete/11-compare.html', import.meta.url).href);
		await page.addStyleTag({
			content:
				':root{--nav-h:0px!important;--nav-w:0px!important}body{padding:0!important}.app-nav{display:none!important}'
		});
		await shoot(page, size, 'compare', 1500);
		writeFileSync(
			`${out}links-${size}.js`,
			`// Written by shots.spec.ts.\n(globalThis.LINKS ??= {}).${size} = ${JSON.stringify(found)};\n`
		);
	});
}
