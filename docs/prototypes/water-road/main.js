// SPDX-License-Identifier: Apache-2.0
// The preview: the water scene in a scroller that works like the one on the Coach page.
import { stage } from '../figures-3d/stage.js';
import { loadFrames } from '../figures-3d/figures.js';
import { waterRoad } from './scene.js';

/** The six goals, with how many weeks the made-up plan has and which week is now. */
const GOALS = [
	['open3', '3 km swim', 'Lake', 12, 6],
	['open5', '5 km swim', 'Sea', 16, 7],
	['swim1500', '1,500 m swim', 'Outdoor pool', 10, 3],
	['row2000', '2,000 m race', 'Regatta', 10, 4],
	['head', 'Head race', 'River', 14, 6],
	['rowhalf', 'Half marathon row', 'Night', 12, 5]
];
const state = { goal: 'open3', who: 'man' };
/** The frames of the swimmers and rowers; build.mjs puts them in the page. */
const people = { swimmer: {}, rower: {} };
let ready = false;
const stages = [...document.querySelectorAll('.pull')].map((pull) =>
	stage(pull, {
		goals: GOALS,
		state,
		ready: () => ready,
		makeScene: (canvas, scene) => waterRoad(canvas, { ...scene, people })
	})
);
const tabs = document.querySelector('#goals');
const show = () => {
	for (const el of tabs.children) el.setAttribute('aria-pressed', el.dataset.id === state.goal);
	for (const el of document.querySelectorAll('#who button'))
		el.setAttribute('aria-pressed', el.dataset.who === state.who);
	for (const open of stages) open();
};
for (const [id, name, where] of GOALS) {
	const el = document.createElement('button');
	el.dataset.id = id;
	el.innerHTML = `${name} <small>${where}</small>`;
	el.onclick = () => {
		state.goal = id;
		show();
	};
	tabs.append(el);
}
for (const el of document.querySelectorAll('#who button'))
	el.onclick = () => {
		state.who = el.dataset.who;
		show();
	};
Promise.all([
	document.fonts.ready,
	...Object.keys(people).flatMap((figure) =>
		['man', 'woman'].map(async (who) => {
			const frames = document.querySelector(`#${figure}-${who}`).textContent;
			people[figure][who] = await loadFrames(figure, frames);
		})
	)
]).then(() => {
	ready = true;
	show();
});
