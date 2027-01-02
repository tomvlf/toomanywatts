// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** The names of the people's pictures that this device keeps. */
const kept = (page: Page) =>
	page.evaluate(async () =>
		(await (await caches.open('tmw-figures-v1')).keys()).map(
			({ url }) => url.split('/').at(-1)!.split('.')[0]!
		)
	);

test('the pictures of the chosen person work offline, and those of the other one are not stored', async ({
	page,
	context
}) => {
	const failed: string[] = [];
	page.on('requestfailed', (request) => {
		if (request.url().includes('figure-')) failed.push(request.url());
	});
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await expect.poll(async () => (await kept(page)).length, { timeout: 15_000 }).toBeGreaterThan(20);
	// The last one is stored when the number no longer grows.
	await expect(async () => {
		const before = (await kept(page)).length;
		await page.waitForTimeout(400);
		expect((await kept(page)).length).toBe(before);
	}).toPass();
	const man = await kept(page);
	expect(man.filter((name) => /-woman(-|$)/.test(name))).toEqual([]);

	// The other person replaces this one.
	await page.goto('/athlete');
	await page.getByRole('radio', { name: 'Woman' }).check({ force: true });
	await expect
		.poll(async () => (await kept(page)).filter((name) => /-man(-|$)/.test(name)).length)
		.toBe(0);
	await expect.poll(async () => (await kept(page)).length, { timeout: 15_000 }).toBe(man.length);

	await context.setOffline(true);
	await page.goto('/athlete');
	const you = page.locator('main img[src*="figure-stands-"]').first();
	await expect
		.poll(() => you.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
		.toBeGreaterThan(100);
	// The landscapes are painted by a worker from the installed app, with you on them.
	await page.goto('/library');
	await expect(page.locator('.ask > canvas.there')).toBeVisible();
	await page.goto('/');
	await expect(page.locator('main canvas.there').first()).toBeVisible();
	expect(failed).toEqual([]);
});
