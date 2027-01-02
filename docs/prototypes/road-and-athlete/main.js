// SPDX-License-Identifier: Apache-2.0
// The preview: the road of the Coach page with a cyclist or a runner who moves, and the Athlete page.
import { stage } from '../figures-3d/stage.js';
import { loadFrames } from '../figures-3d/figures.js';
import { landRoad } from './land.js';
import { athletePage } from './athlete.js';

/** The nine goals, with how many weeks the made-up plan has and which week is now. */
const GOALS = [
	['fondo', 'Gran fondo', 'Evening', 12, 5],
	['century', 'Century ride', 'Green hills', 14, 6],
	['holiday', 'Cycling holiday', 'Coast', 10, 4],
	['mountain', 'Mountain stages', 'Alps', 16, 7],
	['half', 'Half marathon', 'City', 12, 5],
	['marathon', 'Marathon', 'Big city', 16, 7],
	['trail', 'Trail race', 'Trail', 12, 5],
	['route', 'Your own route', 'Map', 10, 4],
	['fitness', 'Get fitter', 'Town', 12, 6]
];
/** The goals that are for running. */
const RUNS = ['half', 'marathon', 'trail'];
const SPORTS = [
	['ride', 'Ride'],
	['run', 'Run'],
	['swim', 'Swim'],
	['row', 'Row']
];
const state = { view: 'road', goal: 'fondo', sport: 'ride', who: 'man' };
const people = { cyclist: {}, runner: {} };
let ready = false;
/** A picture from the page; build.mjs puts them in it. */
const picture = (name) => document.querySelector(`#${name}`).textContent;

const roads = [...document.querySelectorAll('.pull')].map((pull) =>
	stage(pull, {
		goals: GOALS,
		state,
		ready: () => ready,
		makeScene: (canvas, scene) => landRoad(canvas, { ...scene, people })
	})
);
const bodies = [...document.querySelectorAll('.body')].map((el) => athletePage(el, state, picture));
const press = (id, name, value) => {
	for (const el of document.querySelectorAll(`#${id} button`))
		el.setAttribute('aria-pressed', el.dataset[name] === value);
};
const show = () => {
	const road = state.view === 'road';
	if (road && !['ride', 'run'].includes(state.sport)) state.sport = 'ride';
	press('views', 'view', state.view);
	press('goals', 'id', state.goal);
	press('sports', 'sport', state.sport);
	press('who', 'who', state.who);
	document.querySelector('#goals').hidden = !road;
	for (const el of document.querySelectorAll('#sports button'))
		el.hidden = road && !['ride', 'run'].includes(el.dataset.sport);
	for (const el of document.querySelectorAll('.road')) el.hidden = !road;
	for (const el of document.querySelectorAll('.body')) el.hidden = road;
	for (const open of road ? roads : bodies) open();
};
const button = (parent, name, value, html, act) => {
	const el = document.createElement('button');
	el.dataset[name] = value;
	el.innerHTML = html;
	el.onclick = act;
	document.querySelector(parent).append(el);
};
for (const [id, name, where] of GOALS)
	button('#goals', 'id', id, `${name} <small>${where}</small>`, () => {
		Object.assign(state, { goal: id, sport: RUNS.includes(id) ? 'run' : 'ride' });
		show();
	});
for (const [id, name] of SPORTS)
	button('#sports', 'sport', id, name, () => {
		state.sport = id;
		show();
	});
for (const name of ['view', 'who'])
	for (const el of document.querySelectorAll(`[data-${name}]`))
		el.onclick = () => {
			state[name] = el.dataset[name];
			show();
		};
Promise.all([
	document.fonts.ready,
	...Object.keys(people).flatMap((figure) =>
		['man', 'woman'].map(async (who) => {
			people[figure][who] = await loadFrames(figure, picture(`${figure}-${who}`));
		})
	)
]).then(() => {
	ready = true;
	show();
});
