// SPDX-License-Identifier: Apache-2.0
// Design-review probe: traverses every route at several viewports, runs in-page
// audits (overflow, touch targets, alt text, canvas labels, console errors) and
// saves full-page screenshots. Run from the repo root: node proposals/design-review/audit.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = fileURLToPath(new URL('./', import.meta.url));
const SHOTS = OUT + 'screenshots/';
mkdirSync(SHOTS, { recursive: true });

const ROUTES = [
	'/',
	'/player',
	'/library',
	'/coach',
	'/calendar',
	'/activities',
	'/athlete',
	'/climbs',
	'/heatmap',
	'/settings',
	'/privacy',
	'/workouts',
	'/editor',
	'/chat',
	'/compare',
	'/named-climbs'
];

const VIEWPORTS = [
	{ name: 'desktop', width: 1280, height: 900, mobile: false, dsf: 1 },
	{ name: 'tablet', width: 768, height: 1024, mobile: true, dsf: 2 },
	{ name: 'mobile', width: 375, height: 812, mobile: true, dsf: 2 }
];

const AUDIT = () => {
	const vw = document.documentElement.clientWidth;
	const out = {
		title: document.title,
		hScroll: document.documentElement.scrollWidth > vw + 1 ? document.documentElement.scrollWidth : 0,
		overflow: [],
		smallTargets: [],
		noAlt: [],
		canvasNoLabel: 0,
		h1: [],
		emptyLinks: []
	};
	for (const el of document.querySelectorAll('body *')) {
		const r = el.getBoundingClientRect();
		if (r.width === 0 || r.height === 0) continue;
		if (r.right > vw + 1 || r.left < -1) {
			const cls = (typeof el.className === 'string' ? el.className : (el.className.baseVal ?? '')).slice(0, 60);
			out.overflow.push(el.tagName + '.' + cls + ' L' + Math.round(r.left) + ' R' + Math.round(r.right));
		}
	}
	out.overflow = out.overflow.slice(0, 12);
	for (const el of document.querySelectorAll('a, button, [role="button"], input, select, textarea, summary')) {
		const r = el.getBoundingClientRect();
		if (r.width === 0 && r.height === 0) continue;
		const label = (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30);
		if (r.width < 24 || r.height < 24) {
			out.smallTargets.push(el.tagName + ' "' + label + '" ' + Math.round(r.width) + 'x' + Math.round(r.height));
		}
		if (el.tagName === 'A' && !label && !el.querySelector('img, svg, canvas')) {
			out.emptyLinks.push((el.getAttribute('href') ?? '').slice(0, 60));
		}
	}
	out.smallTargets = out.smallTargets.slice(0, 12);
	for (const img of document.querySelectorAll('img')) if (!img.hasAttribute('alt')) out.noAlt.push(img.src.slice(-50));
	out.canvasNoLabel = [...document.querySelectorAll('canvas')].filter((c) => !c.getAttribute('aria-label')).length;
	out.h1 = [...document.querySelectorAll('h1')].map((h) => h.innerText.trim().slice(0, 50));
	return out;
};

const browser = await chromium.launch();
const report = {};

for (const vp of VIEWPORTS) {
	const context = await browser.newContext({
		viewport: { width: vp.width, height: vp.height },
		isMobile: vp.mobile,
		hasTouch: vp.mobile,
		deviceScaleFactor: vp.dsf
	});
	const page = await context.newPage();
	report[vp.name] = {};
	for (const route of ROUTES) {
		const name = route === '/' ? 'home' : route.slice(1).replace(/\//g, '-');
		const entry = { console: [], pageErrors: [], failedRequests: [] };
		page.on('console', (msg) => {
			if (msg.type() === 'error' || msg.type() === 'warning') entry.console.push(msg.type() + ': ' + msg.text().slice(0, 200));
		});
		page.on('pageerror', (err) => entry.pageErrors.push(String(err).slice(0, 200)));
		page.on('response', (res) => {
			if (res.status() >= 400) entry.failedRequests.push(res.status() + ' ' + res.url().slice(-80));
		});
		try {
			await page.goto(BASE + route, { waitUntil: 'load', timeout: 20000 });
			await page.waitForTimeout(1500);
			entry.audit = await page.evaluate(AUDIT);
			await page.screenshot({ path: SHOTS + vp.name + '-' + name + '.png', fullPage: true });
		} catch (err) {
			entry.error = String(err).slice(0, 200);
		}
		report[vp.name][route] = entry;
		page.removeAllListeners();
	}
	await context.close();
}

await browser.close();
writeFileSync(OUT + 'audit-report.json', JSON.stringify(report, null, 2));
console.log('done');
