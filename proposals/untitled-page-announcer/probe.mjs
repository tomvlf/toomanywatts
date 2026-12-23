import { createRequire } from 'node:module';
const require = createRequire('/var/home/tom/Visual Studio/tmw/toomanywatts/');
const { chromium } = require('playwright');

const browser = await chromium.launch({
	executablePath: '/home/tom/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'
});
const page = await browser.newPage({ ignoreHTTPSErrors: true });
await page.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('nav a', { timeout: 20000 });
await page.locator('nav a[href*="coach"]').first().click();
await page.waitForTimeout(1500);

// Simulate Firefox: its CSP drops the static inline style attribute.
const info = await page.evaluate(() => {
	const el = document.getElementById('svelte-announcer');
	if (!el) return { found: false };
	const before = el.getBoundingClientRect();
	el.removeAttribute('style'); // what Firefox's style-src-attr enforcement does
	const cs = getComputedStyle(el);
	const r = el.getBoundingClientRect();
	return {
		text: el.textContent,
		beforeRemove: { w: Math.round(before.width), h: Math.round(before.height) },
		afterRemove: {
			rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
			position: cs.position, width: cs.width, height: cs.height,
			overflow: cs.overflow, clipPath: cs.clipPath
		},
		visibleAfterRemove: r.width > 2 && r.height > 2
	};
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
