// SPDX-License-Identifier: Apache-2.0
// Re-verify design-review fixes against the fresh build
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const SHOTS = 'proposals/design-review/screenshots/';
const browser = await chromium.launch();

// --- named-climbs: height, filter, show more ---
for (const [name, vp] of [
	['desktop', { width: 1280, height: 900 }],
	['mobile', { width: 375, height: 812 }]
]) {
	const page = await browser.newPage({ viewport: vp, isMobile: name === 'mobile', hasTouch: name === 'mobile' });
	await page.goto(BASE + '/named-climbs', { waitUntil: 'load' });
	await page.waitForTimeout(1500);
	const height = await page.evaluate(() => document.documentElement.scrollHeight);
	const rows = await page.evaluate(() => document.querySelectorAll('ul > li').length);
	const count = await page.evaluate(() => document.querySelector('.count')?.innerText);
	console.log(`named-climbs ${name}: docHeight=${height} rows=${rows} count="${count}"`);
	await page.screenshot({ path: `${SHOTS}fixed-${name}-named-climbs.png`, fullPage: name === 'desktop' });

	// filter interaction
	await page.getByLabel('Filter by name').fill('Muur');
	await page.waitForTimeout(400);
	const filtered = await page.evaluate(() => ({
		rows: document.querySelectorAll('ul > li').length,
		count: document.querySelector('.count')?.innerText,
		first: document.querySelector('ul > li a strong')?.innerText
	}));
	console.log(`named-climbs ${name} filter "Muur":`, JSON.stringify(filtered));
	await page.screenshot({ path: `${SHOTS}fixed-${name}-named-climbs-filtered.png` });

	// show more interaction (clear filter first)
	await page.getByLabel('Filter by name').fill('');
	await page.waitForTimeout(300);
	const before = await page.evaluate(() => document.querySelectorAll('ul > li').length);
	await page.getByRole('button', { name: 'Show more' }).click();
	await page.waitForTimeout(300);
	const after = await page.evaluate(() => document.querySelectorAll('ul > li').length);
	console.log(`named-climbs ${name} show more: ${before} -> ${after} rows`);
	await page.close();
}

// --- chat form ---
for (const [name, vp] of [
	['desktop', { width: 1280, height: 900 }],
	['mobile', { width: 375, height: 812 }]
]) {
	const page = await browser.newPage({ viewport: vp, isMobile: name === 'mobile', hasTouch: name === 'mobile' });
	await page.goto(BASE + '/chat', { waitUntil: 'load' });
	await page.waitForTimeout(1000);
	await page.screenshot({ path: `${SHOTS}fixed-${name}-chat.png`, fullPage: true });
	await page.close();
}

// --- player thresholds marker + coach markers ---
{
	const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
	await page.goto(BASE + '/player', { waitUntil: 'load' });
	await page.waitForTimeout(1200);
	const marker = await page.evaluate(() => {
		const s = document.querySelector('.thresholds summary');
		if (!s) return 'no summary';
		const cs = getComputedStyle(s);
		const before = getComputedStyle(s, '::before');
		return { display: cs.display, markerContent: before.content, height: Math.round(s.getBoundingClientRect().height) };
	});
	console.log('player thresholds summary:', JSON.stringify(marker));
	await page.locator('.thresholds').scrollIntoViewIfNeeded();
	await page.screenshot({ path: `${SHOTS}fixed-mobile-player-thresholds.png` });
	// open it to check the open-state marker
	await page.locator('.thresholds summary').click();
	await page.waitForTimeout(300);
	await page.screenshot({ path: `${SHOTS}fixed-mobile-player-thresholds-open.png` });

	await page.goto(BASE + '/coach', { waitUntil: 'load' });
	await page.waitForTimeout(1200);
	const coachMarker = await page.evaluate(() => {
		const s = document.querySelector('.more summary');
		if (!s) return 'no summary';
		const cs = getComputedStyle(s);
		return { display: cs.display, height: Math.round(s.getBoundingClientRect().height), text: s.innerText };
	});
	console.log('coach more summary:', JSON.stringify(coachMarker));
	await page.locator('details.more').first().scrollIntoViewIfNeeded();
	await page.screenshot({ path: `${SHOTS}fixed-mobile-coach-more.png` });
	await page.close();
}

// --- settings basemap checkbox ---
{
	const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
	await page.goto(BASE + '/settings', { waitUntil: 'load' });
	await page.waitForTimeout(1200);
	const cb = await page.evaluate(() => {
		const input = [...document.querySelectorAll('input[type="checkbox"]')].find((i) =>
			i.closest('label')?.innerText.includes('OpenStreetMap')
		);
		if (!input) return 'not found';
		const r = input.getBoundingClientRect();
		return { w: Math.round(r.width), h: Math.round(r.height) };
	});
	console.log('basemap checkbox:', JSON.stringify(cb));
	await page.close();
}

await browser.close();
console.log('verify done');
