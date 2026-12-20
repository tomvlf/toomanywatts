// SPDX-License-Identifier: Apache-2.0
// Probe: inspect settings + named-climbs structure issues found by audit.mjs
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 375, height: 812 } });

await page.goto(BASE + '/settings', { waitUntil: 'load' });
await page.waitForTimeout(1200);
const settings = await page.evaluate(() => {
	const links = [...document.querySelectorAll('a')].filter((a) => !a.innerText.trim() && !a.querySelector('img,svg,canvas'));
	const first = links[0];
	const wide = [...document.querySelectorAll('a')].filter((a) => a.getBoundingClientRect().right > 376);
	return {
		unnamedLinkHTML: first ? first.outerHTML.slice(0, 300) : null,
		unnamedLinkParent: first ? first.parentElement.outerHTML.slice(0, 400) : null,
		wideLinkParentChain: wide.length
			? (() => {
					let el = wide[0];
					const chain = [];
					while (el && chain.length < 5) {
						chain.push(el.tagName + '.' + (typeof el.className === 'string' ? el.className : '') + ' sw=' + el.scrollWidth + ' cw=' + el.clientWidth + ' ox=' + getComputedStyle(el).overflowX);
						el = el.parentElement;
					}
					return chain;
				})()
			: null,
		checkboxHTML: document.querySelector('input[type="checkbox"]')?.outerHTML ?? null,
		checkboxParent: document.querySelector('input[type="checkbox"]')?.parentElement?.outerHTML.slice(0, 300) ?? null
	};
});
console.log('SETTINGS', JSON.stringify(settings, null, 1));

await page.goto(BASE + '/named-climbs', { waitUntil: 'load' });
await page.waitForTimeout(1500);
const climbs = await page.evaluate(() => {
	const de = document.documentElement;
	const tall = [...document.querySelectorAll('body *')]
		.map((el) => ({ el, r: el.getBoundingClientRect() }))
		.filter((x) => x.r.height > 2000)
		.slice(0, 5)
		.map((x) => x.el.tagName + '.' + (typeof x.el.className === 'string' ? x.el.className : '') + ' h=' + Math.round(x.r.height));
	const sy = [...document.querySelectorAll('a')].find((a) => a.innerText.trim() === 'Sy');
	return {
		docHeight: de.scrollHeight,
		bodyHeight: document.body.scrollHeight,
		tallElements: tall,
		syHTML: sy ? sy.outerHTML.slice(0, 300) : null,
		syParent: sy ? sy.parentElement.outerHTML.slice(0, 400) : null
	};
});
console.log('NAMED-CLIMBS', JSON.stringify(climbs, null, 1));
await page.screenshot({ path: 'proposals/design-review/screenshots/mobile-named-climbs-viewport.png' });

await page.goto(BASE + '/library', { waitUntil: 'load' });
await page.waitForTimeout(1500);
const lib = await page.evaluate(() =>
	[...document.querySelectorAll('canvas')].map((c) => ({
		html: c.outerHTML.slice(0, 200),
		parent: c.parentElement.outerHTML.slice(0, 250),
		w: c.width,
		h: c.height
	}))
);
console.log('LIBRARY', JSON.stringify(lib, null, 1));

await browser.close();
