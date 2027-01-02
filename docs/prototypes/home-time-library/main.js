// SPDX-License-Identifier: Apache-2.0
// The preview of three pages: Home, the Time machine and the Library, on a phone and on a computer.
import { loadPeople } from './people.js';
import { KINDS, homePage } from './home.js';
import { timePage } from './time.js';
import { libraryPage } from './library.js';

const VIEWS = { home: homePage, time: timePage, library: libraryPage };
const SPORTS = [
	['ride', 'Ride'],
	['run', 'Run'],
	['swim', 'Swim'],
	['row', 'Row']
];
const state = { view: 'home', sport: 'ride', who: 'man', kind: 'hard' };
const people = loadPeople((name) => document.querySelector(`#${name}`).textContent);
const pages = [...document.querySelectorAll('.screen')].map((screen) => ({
	screen,
	parts: Object.entries(VIEWS).map(([view, make]) => {
		const el = document.createElement('div');
		el.className = `page ${view}`;
		el.hidden = true;
		screen.append(el);
		return { view, el, show: make(el, state, people) };
	})
}));
const press = (id, name, value) => {
	for (const el of document.querySelectorAll(`#${id} button`))
		el.setAttribute('aria-pressed', el.dataset[name] === value);
};
const show = async () => {
	const fits = ([, , only]) => !only || only.includes(state.sport);
	if (!fits(KINDS.find(([id]) => id === state.kind))) state.kind = 'hard';
	for (const name of ['view', 'sport', 'who', 'kind']) press(`${name}s`, name, state[name]);
	document.querySelector('#kinds').hidden = state.view !== 'home';
	for (const el of document.querySelectorAll('#kinds button'))
		el.hidden = !fits(KINDS.find(([id]) => id === el.dataset.kind));
	await people.load(state.who);
	for (const { screen, parts } of pages) {
		// Two columns only where there is room for them: a tablet that stands up gets one.
		const wide = screen.clientWidth >= 692 && screen.clientWidth > screen.clientHeight * 0.95;
		for (const { view, el, show: open } of parts) {
			el.hidden = view !== state.view;
			el.classList.toggle('wide', wide);
			if (!el.hidden) open();
		}
	}
};
const add = (name, list) => {
	const parent = document.querySelector(`#${name}s`);
	for (const [id, text] of list) {
		const el = document.createElement('button');
		el.dataset[name] = id;
		el.textContent = text;
		el.onclick = () => {
			state[name] = id;
			show();
		};
		parent.append(el);
	}
};
add('view', [
	['home', 'Home'],
	['time', 'Time machine'],
	['library', 'Library']
]);
add('sport', SPORTS);
add('who', [
	['man', 'Man'],
	['woman', 'Woman']
]);
add('kind', KINDS);
// A link can open one view: #library/swim/woman.
const wish = location.hash.slice(1).split('/');
['view', 'sport', 'who', 'kind'].forEach((name, i) => wish[i] && (state[name] = wish[i]));
Promise.all([document.fonts.load('700 20px Figtree'), document.fonts.ready]).then(show);
let wait = 0;
new ResizeObserver(() => {
	clearTimeout(wait);
	wait = setTimeout(show, 120);
}).observe(document.querySelector('main'));
