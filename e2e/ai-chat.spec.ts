// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
test('renders streamed gateway chunks as text', async ({ page }) => {
	await page.route('**/gateways/llm-gateway.ts*', (route) =>
		route.fulfill({
			contentType: 'application/javascript',
			body: `export const gateway={async *stream(prompt){yield {ok:true,value:prompt};yield {ok:true,value:'Easy '}; yield {ok:true,value:'<ride>'}}}`
		})
	);
	await page.goto('/chat');
	await page.getByLabel('Sport').selectOption('run');
	await page.getByLabel('Question').fill('What next?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.getByRole('status')).toContainText('Run (min/km)');
	await expect(page.getByRole('status')).toContainText('Easy <ride>');
});

test('All sports names every registered sport, each with its own unit', async ({ page }) => {
	await page.route('**/gateways/llm-gateway.ts*', (route) =>
		route.fulfill({
			contentType: 'application/javascript',
			body: `export const gateway={async *stream(prompt){yield {ok:true,value:prompt}}}`
		})
	);
	await page.goto('/chat');
	await page.getByLabel('Sport').selectOption('all');
	await page.getByLabel('Question').fill('How was my week?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.getByRole('status')).toContainText(
		'Sport: Ride (W), Run (min/km). Keep thresholds separate.'
	);
});
