// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';

/**
 * Mock the provider gateway module the way composition binds it, so no request ever
 * leaves the browser. The mock echoes the last user message, so sport prefixes and
 * attachments are asserted through what the model would actually receive.
 */
const mockGateway = (body: string) => (route: import('@playwright/test').Route) =>
	route.fulfill({ contentType: 'application/javascript', body });

test('renders streamed gateway chunks as text and shows the disclosure', async ({ page }) => {
	await page.route(
		'**/gateways/provider.ts*',
		mockGateway(
			`export function providerGateway(){ return { async *stream(messages){ const last = messages[messages.length-1]; yield {ok:true,value:{kind:'text',text:last.content}}; yield {ok:true,value:{kind:'text',text:' Easy <ride>'}}; } }; }`
		)
	);
	await page.goto('/chat');
	await expect(page.locator('#chat-disclosure')).toContainText('api.mistral.ai');
	await page.getByLabel('Sport').selectOption('run');
	await page.getByLabel('Question').fill('What next?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.getByRole('status')).toContainText('Run (min/km)');
	await expect(page.getByRole('status')).toContainText('Easy <ride>');
});

test('All sports names every registered sport, each with its own unit', async ({ page }) => {
	await page.route(
		'**/gateways/provider.ts*',
		mockGateway(
			`export function providerGateway(){ return { async *stream(messages){ const last = messages[messages.length-1]; yield {ok:true,value:{kind:'text',text:last.content}}; } }; }`
		)
	);
	await page.goto('/chat');
	await page.getByLabel('Sport').selectOption('all');
	await page.getByLabel('Question').fill('How was my week?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.getByRole('status')).toContainText(
		'Sport: Ride (W), Run (min/km). Keep thresholds separate.'
	);
});

test('an unreadable attachment is reported, never replaced with a guess', async ({ page }) => {
	await page.route(
		'**/gateways/provider.ts*',
		mockGateway(
			`export function providerGateway(){ return { async *stream(){ yield {ok:true,value:{kind:'text',text:'should not arrive'}}; } }; }`
		)
	);
	await page.goto('/chat');
	await page.getByLabel('Attach').selectOption('workout');
	await page.getByLabel('workout ID').fill('no-such-workout');
	await page.getByLabel('Question').fill('What is this?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.locator('.error')).toContainText('Workout not found.');
	await expect(page.getByRole('status')).not.toContainText('should not arrive');
});

test('a tool call runs locally and shows as an activity line before the answer', async ({ page }) => {
	await page.route(
		'**/gateways/provider.ts*',
		mockGateway(
			`let round = 0; export function providerGateway(){ return { async *stream(messages){ if (++round === 1) { yield {ok:true,value:{kind:'tool',call:{id:'c1',name:'get_planning_history',arguments:'{}'}}}; } else { yield {ok:true,value:{kind:'text',text:'Steady week.'}}; } } }; }`
		)
	);
	await page.goto('/chat');
	await page.getByLabel('Question').fill('How was my week?');
	await page.getByRole('button', { name: 'Ask', exact: true }).click();
	await expect(page.locator('.tool')).toContainText('get_planning_history');
	await expect(page.getByRole('status')).toContainText('Steady week.');
});
