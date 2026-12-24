// Probe: replicate e2e/workouts.spec.ts "library search" open-close-reopen flow and dump
// focus/DOM state after every step, looping until the failure state appears.
// Run: node proposals/library-search-close-race/probe.mjs [iterations]
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'https://localhost:5199';
const ITERATIONS = Number(process.argv[2] ?? 30);

const browser = await chromium.launch();
const context = await browser.newContext({
	baseURL: BASE,
	ignoreHTTPSErrors: true,
	viewport: { width: 360, height: 740 }
});

const state = (page) =>
	page.evaluate(() => {
		const active = document.activeElement;
		const dialog = document.querySelector('dialog');
		return {
			url: location.pathname,
			active:
				active === document.body
					? 'BODY'
					: `${active?.tagName?.toLowerCase()}[aria-label=${active?.getAttribute?.('aria-label') ?? active?.textContent?.trim().slice(0, 20)}]`,
			dialogInDom: Boolean(dialog),
			dialogOpen: dialog?.open ?? null,
			bodyChildren: document.body.children.length,
			mainText: document.querySelector('main')?.textContent?.replace(/\s+/g, ' ').slice(0, 80)
		};
	});

for (let i = 1; i <= ITERATIONS; i++) {
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	const log = [];
	const step = async (name, fn) => {
		await fn();
		log.push([name, await state(page)]);
	};

	try {
		await step('goto', () => page.goto('/library'));
		const opener = page.getByRole('button', { name: 'Search' });
		await step('click opener (1st open)', () => opener.click());
		const search = page.getByRole('dialog', { name: 'Search' });
		const field = search.getByRole('searchbox');
		await step('fill hard', () => field.fill('hard'));
		await step('close via Close button Enter', () =>
			search.getByRole('button', { name: 'Close' }).press('Enter')
		);
		await step('after close: hidden?', async () => {
			const hidden = await search.isHidden();
			if (!hidden) throw new Error('dialog still visible after Close');
		});
		await step('opener focused?', async () => {
			const focused = await opener.evaluate((el) => el === document.activeElement);
			if (!focused) throw new Error('FAIL: opener not focused after Close-button close');
		});
		await step('Enter opener (2nd open)', () => opener.press('Enter'));
		await step('Escape', () => page.keyboard.press('Escape'));
		await step('after Escape: hidden?', async () => {
			const hidden = await search.isHidden();
			if (!hidden) throw new Error('dialog still visible after Escape');
		});
		await step('opener focused after Escape?', async () => {
			const focused = await opener.evaluate((el) => el === document.activeElement);
			if (!focused) throw new Error('FAIL: opener not focused after Escape close');
		});
		await step('Enter opener (3rd open)', () => opener.press('Enter'));
		await step('fill load 60', () => field.fill('load 60'));
		console.log(`iter ${i}: OK`);
	} catch (error) {
		console.log(`iter ${i}: ${error.message}`);
		for (const [name, s] of log) console.log('  ', name, JSON.stringify(s));
		console.log('   pageerrors:', errors.slice(0, 3));
		await page.screenshot({ path: `proposals/library-search-close-race/fail-iter${i}.png` });
		await page.close();
		break;
	}
	await page.close();
}

await browser.close();
