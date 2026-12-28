// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';
import { startRide, useSimulator } from './ride';

/**
 * Every test replaces the provider gateway module the way composition binds it, so no request
 * ever leaves the browser. Everything behind it is real: the tools, the coach's rules, the plan.
 * `body` is the inside of the gateway's stream; `last` is the question, `done` the tool results.
 */
async function answers(page: Page, body: string) {
	await page.route('**/gateways/provider.ts*', (route) =>
		route.fulfill({
			contentType: 'application/javascript',
			body: `
const text = (text) => ({ ok: true, value: { kind: 'text', text } });
const call = (id, name, args) => ({ ok: true, value: { kind: 'tool', call: { id, name, arguments: JSON.stringify(args) } } });
export function providerGateway() {
	return { async *stream(messages, tools, signal) {
		const from = messages.findLastIndex((message) => message.role === 'user');
		const last = messages[from].content;
		const done = messages.slice(from).filter((message) => message.role === 'tool').map((message) => message.content);
		${body}
	} };
}`
		})
	);
	await page.addInitScript(() =>
		localStorage.setItem(
			'tmw.ai.mistral.connection',
			JSON.stringify({
				provider: 'mistral',
				model: 'mistral-small-latest',
				connectedAt: 1,
				keyHint: 'fake',
				key: 'fake'
			})
		)
	);
}

/**
 * Moves today's hard ride of the fixture season to tomorrow, its rest day. The coach's own checks
 * may save the plan in between; like a real model it then reads the plan again.
 */
const MOVE = `
const result = done.at(-1);
if (!result || result.startsWith('Error: The plan changed')) {
	yield text('Let me look.');
	yield call('read' + done.length, 'get_plan_calendar', { from: '2027-02-01', to: '2027-02-07' });
	return;
}
if (result.includes('"weeks"')) {
	const { plan, today, weeks } = JSON.parse(result);
	const session = weeks[0].days.find((day) => day.date === today).planned[0];
	yield call('move' + done.length, 'revise_plan', { planId: plan.planId, expectedRevision: plan.revision, reason: 'Away today.', changes: [{ sessionId: session.sessionId, to: '2027-02-05' }] });
	return;
}
yield text('Ride hard on Friday.\\nYou keep the same time this week.');`;

const ask = async (page: Page, question: string) => {
	await page.getByLabel('Message').fill(question);
	await page.getByRole('button', { name: 'Send' }).click();
};
/** When the coach saved the plan in between, the card is drawn again and asks once more. */
async function sayYes(page: Page) {
	const button = page.getByRole('button', { name: 'Change my plan' });
	await expect(async () => {
		if (await button.isVisible()) await button.click();
		await expect(page.getByText('Changed', { exact: true })).toBeVisible({ timeout: 1000 });
	}).toPass();
}
/** The latest plan in the browser's own database: the day of each session of this week. */
const planned = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const rows = await new Promise<
			{ revision: number; weeks: { sessions: { date: string }[] }[] }[]
		>((resolve, reject) => {
			const read = db.transaction('coaching.plan').objectStore('coaching.plan').getAll();
			read.onsuccess = () => resolve(read.result);
			read.onerror = () => reject(read.error);
		});
		db.close();
		return rows
			.sort((a, b) => b.revision - a.revision)
			.slice(0, 1)
			.flatMap((row) => row.weeks.flatMap((week) => week.sessions.map((item) => item.date)))
			.filter((date) => date >= '2027-02-01' && date <= '2027-02-07');
	});

/** How many chats the browser's own database holds. */
const storedChats = (page: Page) =>
	page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const count = await new Promise<number>((resolve, reject) => {
			const asked = db
				.transaction('ai-chat.conversations')
				.objectStore('ai-chat.conversations')
				.count();
			asked.onsuccess = () => resolve(asked.result);
			asked.onerror = () => reject(asked.error);
		});
		db.close();
		return count;
	});

test.describe('with a plan', () => {
	test.use({ timezoneId: 'UTC' });
	test.beforeEach(async ({ page }) => {
		await installCoachClock(page);
		await seedCoachSeason(page);
	});

	test('a suggested move is saved only by the button, and Undo puts it back', async ({ page }) => {
		await answers(page, MOVE);
		await page.goto('/chat');
		await expect(page.getByRole('button', { name: 'I can’t train today' })).toBeVisible();
		await ask(page, 'I cannot train today');
		await expect(page.getByRole('heading', { name: 'Ride hard on Friday.' })).toBeVisible();
		await expect(page.getByText('Let me look.')).toHaveCount(0);
		await expect(page.getByText('Hard ride on Friday', { exact: true })).toBeVisible();
		await expect(page.getByRole('img', { name: /Thursday free/ }).first()).toBeVisible();
		const suggested = await planned(page);
		expect(suggested).toContain('2027-02-04');
		expect(suggested).not.toContain('2027-02-05');

		await sayYes(page);
		const after = await planned(page);
		expect(after).toContain('2027-02-05');
		expect(after).not.toContain('2027-02-04');

		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(page.getByText('Put back', { exact: true })).toBeVisible();
		const back = await planned(page);
		expect(back).toContain('2027-02-04');
		expect(back).not.toContain('2027-02-05');

		await page.getByRole('button', { name: /^Used your calendar/ }).click();
		const sent = page.getByRole('dialog', { name: 'What was sent' });
		await expect(sent).toContainText('I cannot train today');
		await expect(sent).toContainText('1 Feb to 7 Feb');
	});

	test('No leaves the plan alone, and the model hears it', async ({ page }) => {
		await answers(
			page,
			`if (last === 'And now?') { yield text(messages.at(-2).content); return; } ${MOVE}`
		);
		await page.goto('/chat');
		await ask(page, 'I cannot train today');
		await page.getByRole('button', { name: 'No', exact: true }).click();
		await expect(page.getByText('Nothing changed', { exact: true })).toBeVisible();
		const after = await planned(page);
		expect(after).toContain('2027-02-04');
		expect(after).not.toContain('2027-02-05');
		await ask(page, 'And now?');
		await expect(page.getByText(/The athlete refused this change/).first()).toBeAttached();
	});

	test('a question can be about one ride, which is sent with that question only', async ({
		page
	}) => {
		await answers(
			page,
			`yield text(last.startsWith('Attached activity') ? 'About the ride.' : last);`
		);
		await page.goto('/chat');
		await page.getByRole('button', { name: 'Add a ride or workout' }).click();
		await page
			.getByRole('dialog', { name: 'Talk about' })
			.getByRole('button', { name: /ride/i })
			.first()
			.click();
		await expect(page.getByRole('button', { name: /^Remove / })).toBeVisible();
		await page.getByRole('button', { name: 'How did it go?' }).click();
		await expect(page.getByRole('heading', { name: 'About the ride.' })).toBeVisible();
		await ask(page, 'And in general?');
		await expect(page.getByRole('heading', { name: 'And in general?' })).toBeVisible();
	});

	test('opens with two rides on one day, each to talk about', async ({ page }) => {
		await answers(page, `yield text('Yes.');`);
		await page.evaluate(async () => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const store = db
				.transaction('analysis.recordings', 'readwrite')
				.objectStore('analysis.recordings');
			const rows = await new Promise<{ id: string; recordedAt: number }[]>((resolve, reject) => {
				const read = store.getAll();
				read.onsuccess = () => resolve(read.result);
				read.onerror = () => reject(read.error);
			});
			const latest = rows.sort((a, b) => b.recordedAt - a.recordedAt)[0]!;
			await new Promise<void>((resolve, reject) => {
				store.put({ ...latest, id: 'second-ride', recordedAt: latest.recordedAt - 3_600_000 });
				store.transaction.oncomplete = () => resolve();
				store.transaction.onerror = () => reject(store.transaction.error);
			});
			db.close();
		});
		await page.goto('/chat');
		await expect(page.getByLabel('Message')).toBeVisible();
		await page.getByRole('button', { name: 'Add a ride or workout' }).click();
		const list = page.getByRole('dialog', { name: 'Talk about' });
		await expect(list.getByRole('button', { name: /^Tuesday’s ride/ })).toHaveCount(2);
	});

	test('fits a small phone and shows the week beside the chat on a wide screen', async ({
		page
	}) => {
		await answers(page, MOVE);
		await page.setViewportSize({ width: 360, height: 640 });
		await page.goto('/chat');
		await ask(page, 'I cannot train today');
		const button = page.getByRole('button', { name: 'Change my plan' });
		await expect(button).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
		await expect(page.getByLabel('Your week').first()).toBeHidden();
		await page.setViewportSize({ width: 1392, height: 850 });
		const side = page.getByRole('complementary', { name: 'Your week' });
		await expect(side.getByText('If you say yes')).toBeVisible();
		await sayYes(page);
		await expect(side.getByText('This week')).toBeVisible();
	});
});

test('a new plan is made only after the button', async ({ page }) => {
	const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
	const args = {
		planningMode: 'legacy',
		goal: { name: 'Spring gran fondo', date: iso(180), priority: 'B' },
		startDate: iso(0),
		availability: [
			{ weekday: 2, minutes: 90 },
			{ weekday: 4, minutes: 90 },
			{ weekday: 6, minutes: 120 }
		],
		periodization: 'linear',
		reason: 'The athlete asked for a plan.'
	};
	await answers(
		page,
		`if (!done.length) yield call('c1', 'create_plan', ${JSON.stringify(args)}); else yield text('Here is a plan.');`
	);
	await page.goto('/chat');
	await ask(page, 'Plan my spring.');
	await expect(page.getByText('Spring gran fondo', { exact: true })).toBeVisible();
	expect(await planned(page)).toEqual([]);
	await page.getByRole('button', { name: 'Make this plan' }).click();
	await page.getByRole('link', { name: 'Open Coach' }).click();
	await expect(page.getByRole('heading', { name: 'Spring gran fondo' })).toBeVisible();
});

test('an impossible change goes back to the model and offers no button', async ({ page }) => {
	await answers(
		page,
		`if (!done.length) yield call('c1', 'revise_plan', { planId: 'no-such-plan', expectedRevision: 0, changes: [{ sessionId: 's1', skip: true }], reason: 'test' }); else yield text(done[0]);`
	);
	await page.goto('/chat');
	await ask(page, 'Skip Tuesday.');
	await expect(page.getByRole('heading', { name: /Error: Plan no-such-plan/ })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Change my plan' })).toHaveCount(0);
});

test('shows HTML as text, keeps the chat on this device and can delete it', async ({ page }) => {
	await answers(page, `yield text('Yes.\\n'); yield text('Easy <b>ride</b> **now**.');`);
	await page.goto('/chat');
	await ask(page, 'Am I getting fitter?');
	await expect(page.getByText('Easy <b>ride</b> now.', { exact: true })).toBeVisible();
	expect(page.url()).toMatch(/\/chat$/);
	// The chat is stored once the answer is complete, a moment after its last words.
	await expect.poll(() => storedChats(page)).toBe(1);

	await page.reload();
	await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
	await page.getByRole('button', { name: 'Earlier chats' }).click();
	const earlier = page.getByRole('dialog', { name: 'Earlier' });
	await earlier.getByRole('button', { name: /^Am I getting fitter\?/ }).click();
	await expect(page.getByRole('heading', { name: 'Yes.' })).toBeVisible();
	await page.getByRole('button', { name: 'Earlier chats' }).click();
	await earlier.getByRole('button', { name: 'Delete Am I getting fitter?' }).click();
	await expect(earlier.getByText('No chats yet')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { name: 'What’s on your mind?' })).toBeVisible();
});

test('says what failed, asks again and can be stopped', async ({ page }) => {
	await answers(
		page,
		`if (last === 'Wait') { yield text('One moment'); await new Promise((stop) => signal.addEventListener('abort', stop)); return; }
globalThis.tries = (globalThis.tries ?? 0) + 1;
if (globalThis.tries === 1) yield { ok: false, error: 'Mistral is limiting requests.' }; else yield text('Yes.');`
	);
	await page.goto('/chat');
	await ask(page, 'Am I getting fitter?');
	await expect(page.getByRole('alert').getByText('Mistral is limiting requests.')).toBeVisible();
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByRole('heading', { name: 'Yes.' })).toBeVisible();
	await ask(page, 'Wait');
	await expect(page.getByRole('heading', { name: 'One moment' })).toBeVisible();
	await page.getByRole('button', { name: 'Stop' }).click();
	await expect(page.getByText('Stopped', { exact: true }).first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
});

test('without a key or a connection there is no box, only the way to get one', async ({
	page,
	context
}) => {
	await page.goto('/chat');
	await expect(page.getByText('Connect Mistral to ask')).toBeVisible();
	await expect(page.getByLabel('Message')).toHaveCount(0);
	await page.getByRole('button', { name: 'Connect' }).click();
	const connect = page.getByRole('dialog', { name: 'Connect Mistral' });
	await expect(connect.getByLabel('API key')).toBeVisible();
	await expect(connect).toContainText('api.mistral.ai');
	await page.keyboard.press('Escape');

	await answers(page, `yield text('Yes.');`);
	await page.reload();
	await expect(page.getByLabel('Message')).toBeVisible();
	await context.setOffline(true);
	await expect(page.getByText('No connection')).toBeVisible();
	await context.setOffline(false);
	await expect(page.getByLabel('Message')).toBeVisible();
	await page.getByRole('button', { name: /Mistral gets this chat/ }).click();
	await expect(page.getByRole('dialog', { name: 'What goes to Mistral' })).toContainText(
		'nothing is saved until you press the button'
	);
});

test('a ride in another tab closes the chat here too', async ({ page, context }) => {
	await answers(page, `yield text('Hello.');`);
	const cockpit = await context.newPage();
	await cockpit.goto('/player');
	await useSimulator(cockpit);
	await startRide(cockpit, 'free ride');
	await expect(cockpit.getByRole('region', { name: 'Live ride' })).toBeVisible();

	await page.goto('/chat');
	await expect(page.getByText('AI is off while you ride')).toBeVisible();
	await expect(page.getByLabel('Message')).toHaveCount(0);

	// The browser frees the ride when its tab closes.
	await cockpit.close({ runBeforeUnload: false });
	await page.reload();
	await expect(page.getByLabel('Message')).toBeVisible();
});

test('the Intervals.icu credential never reaches the AI provider', async ({ page }) => {
	// A connected Intervals.icu account whose OAuth token is a sentinel, plus the fake
	// provider connection the other tests seed.
	await page.addInitScript(() => {
		localStorage.setItem(
			'tmw.intervals.connection',
			JSON.stringify({
				athleteId: 'i77',
				athleteName: 'Test Rider',
				connectedAt: 1,
				keyHint: 'real',
				credential: { kind: 'oauth', accessToken: 'test-token-never-real' }
			})
		);
		localStorage.setItem(
			'tmw.ai.mistral.connection',
			JSON.stringify({
				provider: 'mistral',
				model: 'mistral-small-latest',
				connectedAt: 1,
				keyHint: 'fake',
				key: 'fake'
			})
		);
	});
	// The background sync a stored connection starts must not leave the browser either.
	await page.route('https://intervals.icu/**', (route) =>
		route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, json: {} })
	);
	// The provider gateway records everything it is asked to send, then answers.
	await page.route('**/gateways/provider.ts*', (route) =>
		route.fulfill({
			contentType: 'application/javascript',
			body: `
export function providerGateway() {
	return { async *stream(messages, tools, signal) {
		window.__aiPayload = JSON.stringify({ messages, tools });
		yield { ok: true, value: { kind: 'text', text: 'Noted.' } };
	} };
}`
		})
	);
	await page.goto('/chat');
	await ask(page, 'How is my training?');
	await expect(page.getByRole('heading', { name: 'Noted.' })).toBeVisible();
	const payload = await page.evaluate(
		() => (window as unknown as { __aiPayload?: string }).__aiPayload
	);
	expect(payload, 'the provider gateway was never called').toBeTruthy();
	expect(payload).not.toContain('test-token-never-real');
	expect(payload).not.toMatch(/accessToken|apiKey|client_secret|credential|intervals/i);
});
