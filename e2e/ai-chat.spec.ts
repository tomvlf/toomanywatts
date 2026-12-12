import { test, expect } from '@playwright/test';
test('renders streamed gateway chunks as text', async ({ page }) => {
	await page.route('**/gateways/llm-gateway.ts*', (route) =>
		route.fulfill({
			contentType: 'application/javascript',
			body: `export const gateway={async *stream(){yield {ok:true,value:'Easy '}; yield {ok:true,value:'<ride>'}}}`
		})
	);
	await page.goto('/chat');
	await page.getByLabel('Question').fill('What next?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.getByText('Easy <ride>')).toBeVisible();
});
