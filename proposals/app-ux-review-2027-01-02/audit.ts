// SPDX-License-Identifier: Apache-2.0
import type { Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const outDir = fileURLToPath(new URL('.', import.meta.url));
export const records: Record<string, unknown>[] = [];
mkdirSync(join(outDir, 'shots'), { recursive: true });
mkdirSync(join(outDir, 'ax'), { recursive: true });

type ConsoleLog = { errors: string[]; warnings: string[] };
const watched = new WeakMap<Page, ConsoleLog>();

function watch(page: Page): ConsoleLog {
	const existing = watched.get(page);
	if (existing) return existing;
	const log: ConsoleLog = { errors: [], warnings: [] };
	page.on('console', (message) => {
		if (message.type() === 'error') log.errors.push(message.text());
		if (message.type() === 'warning') log.warnings.push(message.text());
	});
	page.on('pageerror', (error) => log.errors.push(`pageerror: ${error.message}`));
	watched.set(page, log);
	return log;
}

/** Mark the app as seen and pin the scheme and root text size before every navigation. */
export async function preferences(page: Page, scheme = 'sage', font = 16): Promise<void> {
	await page.addInitScript(
		({ scheme, font }) => {
			try {
				localStorage.setItem('tmw.welcome', 'seen');
				localStorage.setItem('tmw.color-scheme', scheme);
			} catch {
				// The app handles blocked storage itself; this probe only pins test preferences.
			}
			const apply = () => (document.documentElement.style.fontSize = `${font}px`);
			if (document.readyState === 'loading')
				document.addEventListener('DOMContentLoaded', apply, { once: true });
			else apply();
		},
		{ scheme, font }
	);
}

export type AuditOptions = {
	label: string;
	font?: number;
	wait?: number;
	shot?: boolean;
	ax?: boolean;
	full?: boolean;
	ride?: boolean;
};

/** Open one route, or pass null to measure the current screen without reloading it. */
export async function audit(
	page: Page,
	route: string | null,
	options: AuditOptions
): Promise<void> {
	const log = watch(page);
	if (route) {
		log.errors.length = 0;
		log.warnings.length = 0;
		await page.goto(route, { waitUntil: 'load' });
	}
	await page.locator('main').first().waitFor({ state: 'visible', timeout: 30_000 });
	await page.evaluate(() => document.fonts.ready.then(() => true));
	await page.waitForTimeout(options.wait ?? 1400);
	const font = options.font ?? 16;
	await page.evaluate((px) => (document.documentElement.style.fontSize = `${px}px`), font);
	await page.waitForTimeout(120);
	const metrics = await page.evaluate(
		({ ride, font }) => {
			const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || font;
			const minimumText = rootFont * 0.875;
			const target = ride ? 48 : 44;
			const visible = (el: Element) => {
				if (!(el instanceof HTMLElement)) return false;
				const style = getComputedStyle(el);
				const rect = el.getBoundingClientRect();
				return (
					style.display !== 'none' &&
					style.visibility !== 'hidden' &&
					style.opacity !== '0' &&
					rect.width > 0 &&
					rect.height > 0 &&
					!el.closest('[hidden]')
				);
			};
			const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
			const name = (el: HTMLElement) => {
				const labelled = (el.getAttribute('aria-labelledby') ?? '')
					.split(/\s+/)
					.filter(Boolean)
					.map((id) => document.getElementById(id)?.textContent ?? '')
					.join(' ');
				const labels =
					'labels' in el && el.labels
						? Array.from(el.labels as NodeListOf<HTMLLabelElement>)
								.map((label) => label.textContent ?? '')
								.join(' ')
						: '';
				return (
					el.getAttribute('aria-label') ||
					labelled ||
					labels ||
					el.innerText ||
					(el instanceof HTMLInputElement && ['button', 'submit', 'reset'].includes(el.type)
						? el.value
						: '') ||
					el.getAttribute('alt') ||
					el.getAttribute('title') ||
					''
				)
					.replace(/\s+/g, ' ')
					.trim();
			};
			const describe = (el: HTMLElement) => {
				const rect = el.getBoundingClientRect();
				return {
					tag: el.tagName.toLowerCase(),
					id: el.id || undefined,
					class:
						typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 3).join(' ') : '',
					name: name(el).slice(0, 140),
					text: text(el).slice(0, 140),
					width: Math.round(rect.width * 10) / 10,
					height: Math.round(rect.height * 10) / 10,
					fontSize: parseFloat(getComputedStyle(el).fontSize)
				};
			};
			const selector =
				'a[href], button, input, select, textarea, [role="button"], [role="slider"], [role="checkbox"], [role="radio"], [tabindex]';
			const interactive = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
				(el) => visible(el) && el.tabIndex >= 0
			);
			const directText = (el: Element) =>
				Array.from(el.childNodes).some(
					(node) => node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim()
				);
			const textElements = Array.from(
				document.querySelectorAll<HTMLElement>(
					'p, h1, h2, h3, h4, h5, h6, button, a, label, span, li, td, th, summary, legend'
				)
			).filter((el) => visible(el) && directText(el) && text(el));
			const smallTextMap = new Map<string, ReturnType<typeof describe>>();
			for (const el of textElements) {
				const size = parseFloat(getComputedStyle(el).fontSize);
				if (size + 0.05 < minimumText) {
					const item = describe(el);
					smallTextMap.set(`${item.tag}.${item.class}:${item.text}:${size}`, item);
				}
			}
			const clipped = textElements
				.filter((el) => {
					const style = getComputedStyle(el);
					if (style.display === 'inline') return false;
					const x = el.scrollWidth > el.clientWidth + 1 && style.overflowX !== 'visible';
					const y =
						el.scrollHeight > el.clientHeight + 1 && ['hidden', 'clip'].includes(style.overflowY);
					return x || y;
				})
				.slice(0, 40)
				.map(describe);
			const smallTargets = interactive
				.filter((el) => {
					const rect = el.getBoundingClientRect();
					return rect.width + 0.5 < target || rect.height + 0.5 < target;
				})
				.slice(0, 60)
				.map(describe);
			const wcagSmallTargets = interactive
				.filter((el) => {
					const rect = el.getBoundingClientRect();
					return rect.width < 24 || rect.height < 24;
				})
				.slice(0, 60)
				.map(describe);
			const unnamed = interactive
				.filter((el) => !name(el))
				.slice(0, 60)
				.map(describe);
			const placeholderOnly = interactive
				.filter((el) => {
					if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
					if (!el.placeholder) return false;
					return (
						!el.getAttribute('aria-label') &&
						!el.getAttribute('aria-labelledby') &&
						!el.labels?.length
					);
				})
				.map(describe);
			const onScreen = interactive.filter((el) => {
				const rect = el.getBoundingClientRect();
				return (
					rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth
				);
			});
			const overlaps: Record<string, unknown>[] = [];
			for (let i = 0; i < Math.min(onScreen.length, 250); i++) {
				for (let j = i + 1; j < Math.min(onScreen.length, 250); j++) {
					const a = onScreen[i];
					const b = onScreen[j];
					if (a.contains(b) || b.contains(a)) continue;
					const ra = a.getBoundingClientRect();
					const rb = b.getBoundingClientRect();
					const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
					const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
					if (x > 2 && y > 2)
						overlaps.push({ a: describe(a), b: describe(b), overlapX: x, overlapY: y });
					if (overlaps.length >= 30) break;
				}
				if (overlaps.length >= 30) break;
			}
			const nestedInteractive = interactive
				.filter((el) => {
					const parent = el.parentElement?.closest(selector);
					return !!parent && interactive.includes(parent as HTMLElement);
				})
				.slice(0, 30)
				.map(describe);
			const main = document.querySelector('main');
			const doc = document.scrollingElement as HTMLElement;
			return {
				url: location.pathname + location.hash,
				title: document.title,
				scheme: document.documentElement.dataset.colorScheme ?? null,
				rootFont,
				viewport: { width: innerWidth, height: innerHeight },
				document: {
					horizontalOverflow: doc.scrollWidth - innerWidth,
					verticalOverflow: doc.scrollHeight - innerHeight,
					scrollWidth: doc.scrollWidth,
					scrollHeight: doc.scrollHeight
				},
				main: main
					? {
							clientHeight: main.clientHeight,
							scrollHeight: main.scrollHeight,
							verticalOverflow: main.scrollHeight - main.clientHeight,
							clientWidth: main.clientWidth,
							scrollWidth: main.scrollWidth,
							horizontalOverflow: main.scrollWidth - main.clientWidth
						}
					: null,
				interactiveCount: interactive.length,
				smallTargets,
				wcagSmallTargets,
				unnamed,
				placeholderOnly,
				smallText: Array.from(smallTextMap.values()).slice(0, 60),
				clipped,
				overlaps,
				nestedInteractive,
				focusableInAriaHidden: interactive
					.filter((el) => !!el.closest('[aria-hidden="true"]'))
					.slice(0, 30)
					.map(describe),
				imagesWithoutAlt: Array.from(document.images)
					.filter((img) => visible(img) && !img.hasAttribute('alt'))
					.map((img) => img.src),
				headings: Array.from(document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')).map(
					(el) => ({
						level: Number(el.tagName.slice(1)),
						text: text(el).slice(0, 140),
						class: el.className,
						visible: visible(el)
					})
				),
				canvases: Array.from(document.querySelectorAll('canvas'))
					.filter(visible)
					.map((canvas) => ({
						class: canvas.className,
						role: canvas.getAttribute('role'),
						label: canvas.getAttribute('aria-label'),
						labelledby: canvas.getAttribute('aria-labelledby'),
						fallback: text(canvas).slice(0, 140),
						width: canvas.getBoundingClientRect().width,
						height: canvas.getBoundingClientRect().height
					})),
				mainText: (main?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 900)
			};
		},
		{ ride: options.ride ?? false, font }
	);
	const record = {
		label: options.label,
		route: route ?? page.url(),
		font,
		ride: options.ride ?? false,
		metrics,
		console: { errors: [...log.errors], warnings: [...log.warnings] }
	};
	records.push(record);
	if (options.shot !== false)
		await page.screenshot({
			path: join(outDir, 'shots', `${options.label}.png`),
			fullPage: options.full ?? false
		});
	if (options.ax) {
		try {
			const snapshot = await page.locator('body').ariaSnapshot();
			writeFileSync(join(outDir, 'ax', `${options.label}.yml`), snapshot);
		} catch (error) {
			writeFileSync(join(outDir, 'ax', `${options.label}.error.txt`), String(error));
		}
	}
}

export function writeResults(): void {
	writeFileSync(join(outDir, 'measurements.json'), JSON.stringify(records, null, 2));
}
