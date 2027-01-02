// SPDX-License-Identifier: Apache-2.0
// Checks that the picture moves without jumps, and how long one picture takes on a slow phone.
// Usage: node smooth.mjs <page folder> <goal> [first week, 3]. It looks at eight weeks and prints the largest step between two pictures beside the usual one.
import { chromium } from '@playwright/test';
const [folder, goal, first = 3] = process.argv.slice(2);
const browser = await chromium.launch({
	// With the computer's own graphics chip, as a phone has one too.
	channel: 'chromium',
	args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist']
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await page.goto(new URL(`../${folder}/index.html`, import.meta.url).href);
// The page marks the goal it shows once its pictures are loaded.
await page.waitForSelector('#goals button[aria-pressed=true]');
await page.click(`[data-id=${goal}]`);
const jumps = await page.evaluate((first) => {
	const pull = document.querySelector('.pull');
	const canvas = pull.querySelector('canvas');
	const small = new OffscreenCanvas(195, 380);
	const c = small.getContext('2d', { willReadFrequently: true });
	let last = null;
	const steps = [];
	for (let at = first; at < first + 8; at += 0.02) {
		pull.preview(at);
		c.drawImage(canvas, 0, 0, 195, 380);
		const now = c.getImageData(0, 0, 195, 380).data;
		if (last) {
			let sum = 0;
			for (let i = 0; i < now.length; i += 4) sum += Math.abs(now[i] - last[i]);
			steps.push([sum / (now.length / 4), at]);
		}
		last = now;
	}
	steps.sort((a, b) => b[0] - a[0]);
	return { usual: steps[steps.length >> 1][0], worst: steps.slice(0, 3) };
}, +first);
// Real frames: paint one picture per screen refresh and see how long each refresh takes.
const frames = async (rate) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate });
	return page.evaluate(
		(first) =>
			new Promise((done) => {
				const pull = document.querySelector('.pull');
				const [gaps, script] = [[], []];
				let [last, at] = [0, first];
				const middle = (list, share) =>
					list.sort((a, b) => a - b)[Math.floor(list.length * share)].toFixed(1);
				const step = (now) => {
					if (last) gaps.push(now - last);
					last = now;
					const t = performance.now();
					pull.preview(at);
					script.push(performance.now() - t);
					at += 0.03;
					if (at < first + 8) requestAnimationFrame(step);
					else
						done(
							`frame ${middle(gaps, 0.5)} (95%: ${middle(gaps, 0.95)}), script ${middle(script, 0.5)} (95%: ${middle(script, 0.95)}) ms`
						);
				};
				requestAnimationFrame(step);
			}),
		+first
	);
};
const ms = [await frames(1), await frames(4)];
const chip = await page.evaluate(() => {
	const gl = document.createElement('canvas').getContext('webgl');
	const info = gl?.getExtension('WEBGL_debug_renderer_info');
	return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'none';
});
console.log(
	goal,
	`usual step ${jumps.usual.toFixed(2)}, largest ${jumps.worst.map(([v, at]) => `${v.toFixed(2)} at ${at.toFixed(2)}`).join(', ')}`,
	`\n  normal: ${ms[0]}\n  4x slower: ${ms[1]}\n  drawn by: ${chip}`
);
await browser.close();
