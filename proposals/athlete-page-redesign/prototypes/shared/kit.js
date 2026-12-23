/* SPDX-License-Identifier: Apache-2.0 */
/* eslint-disable @typescript-eslint/no-unused-vars -- a plain script: the HTML pages use these */
/* Shared icons and helpers for the athlete-page prototypes, copied from the settings
   prototypes (docs/prototypes/settings/shared/kit.js). Nothing here talks to a network. */
const ICON = {
	devices: 'M7 7l10 10-5 4V3l5 4L7 17',
	bike: 'M5.5 13a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM18.5 13a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM5.5 17L9 8.5h7L12 17H5.5M9 8.5L12 17M16 8.5L18.5 17M15 5h3M7.5 6h3',
	perms: 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
	scheme:
		'M12 3a9 9 0 1 0 0 18c2 0 2-1.5 1.5-2.5-.6-1.3.2-2.5 1.7-2.5H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM7.5 12h.01M10 7.5h.01M15 7.5h.01',
	tiles: 'M9 4L3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20',
	intervals: 'M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5',
	ai: 'M4 5h16v11H11l-5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01',
	import: 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 17v4h16v-4',
	analysis: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
	storage:
		'M12 3c4.5 0 8 1.3 8 3s-3.5 3-8 3-8-1.3-8-3 3.5-3 8-3zM4 6v12c0 1.7 3.5 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.5 3 8 3s8-1.3 8-3',
	backup: 'M12 21V9M7.5 13.5L12 9l4.5 4.5M4 7V3h16v4',
	snaps: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3.5 2',
	csv: 'M2 20l7-12 4 6 3-4 6 10z',
	app: 'M7 2.5h10v19H7zM11 18.5h2',
	licenses: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
	erase: 'M4 7h16M9 7V4h6v3M6.5 7l1 14h9l1-14M10 11v6M14 11v6',
	home: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
	train: 'M13 2L4 14h7l-1 8 9-12h-7z',
	library: 'M4 5h4v15H4zM10 5h4v15h-4zM16.5 5.5l3.8-1 3.2 14-3.8 1z',
	coach: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z',
	calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
	activities: 'M3 12h4l3-7 4 14 3-7h4',
	athlete: 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM4 21a8 8 0 0 1 16 0',
	heatmap: 'M3 7h18M3 12h18M3 17h18M7 3v18M12 3v18M17 3v18',
	settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
	privacy: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
	more: 'M4 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM10.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0zM17 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z',
	heart: 'M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5c0 3-2 6.5-9 11.5z',
	power: 'M13 2L4 14h7l-1 8 9-12h-7z',
	search: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM16 16l5 5',
	next: 'M9 5l7 7-7 7',
	back: 'M15 5l-7 7 7 7',
	close: 'M6 6l12 12M18 6L6 18',
	check: 'M5 12.5l4.5 4.5L19 7',
	alert: 'M12 4L2.5 20h19zM12 10v4.5M12 17.2h.01',
	plus: 'M12 5v14M5 12h14',
	minus: 'M5 12h14'
};
const ico = (n, s = 22) =>
	`<svg class="i" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];

/* Color schemes, same list as the settings prototypes. The gallery postMessages a scheme;
   a direct open can pass ?scheme=volt. */
const SCHEMES = [
	['brand', 'Brand light'],
	['sage', 'Sage light'],
	['paper', 'Warm paper'],
	['slate', 'Slate night'],
	['charcoal', 'Soft charcoal'],
	['dusk', 'Dusk blue'],
	['volt', 'Volt'],
	['graphite', 'Graphite mono'],
	['plum', 'Deep plum']
];
function applyScheme(name) {
	if (!name) return;
	if (name === 'system') document.documentElement.removeAttribute('data-color-scheme');
	else document.documentElement.setAttribute('data-color-scheme', name);
}
applyScheme(new URLSearchParams(location.search).get('scheme'));
window.addEventListener('message', (e) => {
	const s = e.data && e.data.scheme;
	if (s) applyScheme(s);
});

/* App shell navigation, same links as the settings prototypes. Links marked "both" also
   form the phone bottom bar (five, per the bottom-nav limit); the rest are desktop-only.
   `current` gets aria-current="page". Fill <nav class="nav" id="nav"> with shell('athlete'). */
const NAV = [
	['home', 'Home', 'home', true],
	['train', 'Train', 'train', false],
	['calendar', 'Calendar', 'calendar', false],
	['activities', 'Activities', 'activities', true],
	['athlete', 'Athlete', 'athlete', true],
	['coach', 'Coach', 'coach', true],
	['analysis', 'Analysis', 'analysis', false],
	['settings', 'Settings', 'settings', true]
];
function shell(current) {
	return (
		`<a class="logo desk" href="#" aria-label="Too Many Watts">W</a>` +
		NAV.map(
			([id, label, icon, both]) =>
				`<a href="#"${both ? '' : ' class="desk"'} ${id === current ? 'aria-current="page"' : ''}>${ico(icon)}<span>${label}</span></a>`
		).join('')
	);
}
