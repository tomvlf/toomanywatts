// SPDX-License-Identifier: Apache-2.0
// DIAGNOSTIC ONLY (temporary): tight open-close-reopen loop to catch the lost-reopen race
// on unmodified code, with the instrumented log dumped only on failure.
import { expect, test } from '@playwright/test';

test('diag: tight reopen loop', async ({ page }) => {
	await page.addInitScript(() => {
		window.__log = [];
		const stamp = (op, extra = {}) =>
			window.__log.push({
				op,
				t: Math.round(performance.now()),
				active:
					document.activeElement === document.body
						? 'BODY'
						: (document.activeElement?.getAttribute?.('aria-label') ??
							document.activeElement?.tagName),
				...extra
			});
		const showModal = HTMLDialogElement.prototype.showModal;
		HTMLDialogElement.prototype.showModal = function () {
			stamp('showModal:before', { open: this.open, connected: this.isConnected });
			const r = showModal.call(this);
			stamp('showModal:after', { open: this.open });
			return r;
		};
		const close = HTMLDialogElement.prototype.close;
		HTMLDialogElement.prototype.close = function () {
			stamp('close:before', { open: this.open, connected: this.isConnected });
			const r = close.call(this);
			stamp('close:after', { open: this.open });
			return r;
		};
		document.addEventListener(
			'focusin',
			(e) => stamp('focusin', { target: e.target?.getAttribute?.('aria-label') ?? e.target?.tagName }),
			true
		);
		for (const type of ['cancel', 'close']) {
			document.addEventListener(
				type,
				(e) => stamp(type, { target: e.target?.tagName, open: e.target?.open, connected: e.target?.isConnected }),
				true
			);
		}
	});

	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/library');
	const opener = page.getByRole('button', { name: 'Search' });
	const search = page.getByRole('dialog', { name: 'Search' });

	// Warm up: one full open so the library and component are ready.
	await opener.click();
	await search.getByRole('button', { name: 'Close' }).press('Enter');
	await expect(search).toBeHidden();

	for (let i = 0; i < 40; i++) {
		// Alternate the close path: Escape, then Close button, like the real test.
		await opener.press('Enter');
		if (i % 2 === 0) await page.keyboard.press('Escape');
		else await search.getByRole('button', { name: 'Close' }).press('Enter');
		const stillOpen = await search.isVisible().catch(() => false);
		if (stillOpen) {
			const log = await page.evaluate(() => window.__log.splice(0));
			console.log(`CLOSE LOST at cycle ${i}`);
			for (const entry of log.slice(-40)) console.log('   ', JSON.stringify(entry));
			expect(stillOpen).toBe(false);
		} else {
			// Closed as expected; reopen immediately, the racy step.
			await opener.press('Enter');
			const reopened = await search.isVisible().catch(() => false);
			if (!reopened) {
				const log = await page.evaluate(() => window.__log.splice(0));
				console.log(`LOST REOPEN at cycle ${i}`);
				for (const entry of log.slice(-40)) console.log('   ', JSON.stringify(entry));
				expect(reopened).toBe(true);
			}
			await page.keyboard.press('Escape');
			await expect(search).toBeHidden();
		}
	}
});
