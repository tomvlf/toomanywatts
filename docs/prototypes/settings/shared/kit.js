/* Shared sample state, settings and controls for the prototypes. Nothing here talks to a network. */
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

const SCHEMES = [
	['system', 'Match device'],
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

/* Sample rider. Every value is invented; a missing one stays null and shows "--". */
const S = {
	scheme: 'system',
	tiles: false,
	kept: false,
	bike: 7.8,
	bikeErr: '',
	picking: false,
	devices: [
		{ id: 'kickr', name: 'KICKR CORE', type: 'Smart trainer', icon: 'power', on: true },
		{ id: 'tickr', name: 'TICKR', type: 'Heart rate strap', icon: 'heart', on: false }
	],
	intervals: { name: 'Sam Rider', id: 'i12345', key: '7f3a', synced: 'today 08:12' },
	hist: null,
	thr: '',
	ai: null,
	acts: 1284,
	run: null,
	imported: '',
	failed: 2,
	recalc: { load: true, ftp: false, climbs: false, heat: false },
	calc: '',
	mb: 412,
	backupDays: 34,
	ask: '',
	snaps: [
		{ id: 3, at: '19 Dec, 18:40', why: 'Manual' },
		{ id: 2, at: '2 Dec, 07:55', why: 'Before update' },
		{ id: 1, at: '11 Nov, 21:03', why: 'Before restore' }
	]
};
const ago = (d) => (d === null ? '--' : d === 0 ? 'Today' : `${d} days ago`);
const kg = (n) => (n === null ? '--' : `${n.toFixed(1)} kg`);
const nameOf = (id) => SCHEMES.find(([k]) => k === id)[1];
const connected = () => S.devices.filter((d) => d.on);

const GROUPS = [
	{ id: 'ride', title: 'Ride', icon: 'bike' },
	{ id: 'look', title: 'Look', icon: 'scheme' },
	{ id: 'connect', title: 'Connections', icon: 'intervals' },
	{ id: 'data', title: 'Data', icon: 'storage' },
	{ id: 'about', title: 'About', icon: 'app' }
];
/* One registry drives every prototype: title, group, search words, current value, attention flag. */
const ITEMS = [
	{
		id: 'devices',
		g: 'ride',
		title: 'Devices',
		words:
			'trainer sensor heart rate strap power meter cadence bluetooth ant pair connect simulator controller',
		val: () =>
			connected()
				.map((d) => d.name)
				.join(', ') || 'None connected',
		on: () => connected().length > 0
	},
	{
		id: 'bike',
		g: 'ride',
		title: 'Bike weight',
		words: 'kg mass climb bicycle',
		val: () => kg(S.bike)
	},
	{
		id: 'perms',
		g: 'ride',
		title: 'Permissions',
		words: 'location gps bluetooth allow blocked privacy',
		val: () => 'Asks first'
	},
	{
		id: 'scheme',
		g: 'look',
		title: 'Colors',
		words: 'theme dark mode light night appearance scheme palette',
		val: () => nameOf(S.scheme)
	},
	{
		id: 'tiles',
		g: 'look',
		title: 'Map background',
		words: 'openstreetmap osm tiles route privacy',
		val: () => (S.tiles ? 'On' : 'Off'),
		on: () => S.tiles,
		sw: 1
	},
	{
		id: 'intervals',
		g: 'connect',
		title: 'Intervals.icu',
		words: 'sync api key history ftp weight wellness upload',
		val: () => (S.intervals ? `Synced ${S.intervals.synced}` : 'Off'),
		on: () => !!S.intervals
	},
	{
		id: 'ai',
		g: 'connect',
		title: 'AI advisor',
		words: 'mistral chat model api key assistant',
		val: () => (S.ai ? S.ai.model : 'Off'),
		on: () => !!S.ai
	},
	{
		id: 'import',
		g: 'data',
		title: 'Import',
		words: 'strava zip fit gpx file upload activities history',
		val: () => `${S.acts.toLocaleString('en')} activities`
	},
	{
		id: 'analysis',
		g: 'data',
		title: 'Analysis',
		words: 'recalculate ftp load climbs heatmap failed retry',
		val: () => (S.failed ? `${S.failed} failed` : 'Up to date'),
		warn: () => S.failed > 0
	},
	{
		id: 'storage',
		g: 'data',
		title: 'Storage',
		words: 'space persistent quota disk browser clear',
		val: () => (S.kept ? `${S.mb} MB` : 'Unprotected'),
		warn: () => !S.kept
	},
	{
		id: 'backup',
		g: 'data',
		title: 'Backup',
		words: 'export restore save file move phone',
		val: () => ago(S.backupDays),
		warn: () => S.backupDays === null || S.backupDays > 30
	},
	{
		id: 'snaps',
		g: 'data',
		title: 'Snapshots',
		words: 'recovery undo restore history copy',
		val: () => String(S.snaps.length)
	},
	{
		id: 'csv',
		g: 'data',
		title: 'Climbs CSV',
		words: 'export spreadsheet download excel',
		val: () => ''
	},
	{
		id: 'app',
		g: 'about',
		title: 'App',
		words: 'version install update offline',
		val: () => 'Up to date'
	},
	{
		id: 'licenses',
		g: 'about',
		title: 'Licenses',
		words: 'credits open source apache',
		val: () => 'Apache 2.0'
	},
	{
		id: 'erase',
		g: 'about',
		title: 'Erase all data',
		words: 'delete reset remove wipe danger clear',
		val: () => '',
		danger: 1
	}
];
const item = (id) => ITEMS.find((i) => i.id === id);
const inGroup = (g) => ITEMS.filter((i) => i.g === g && !i.danger);

const btn = (act, label, cls = '', arg = '', more = '') =>
	`<button type="button" class="btn ${cls}" data-act="${act}" data-arg="${arg}" ${more}>${label}</button>`;
const sw = (act, on, label, arg = '') =>
	`<button type="button" class="sw" role="switch" aria-checked="${on}" aria-label="${label}" data-act="${act}" data-arg="${arg}"></button>`;
const flow = (rows) =>
	`<dl class="flow">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
/* Typed confirmation (AGENTS.md rule 5): the button stays off until the word matches. */
const typed = (word, act, label, warning) =>
	`<p class="bad"><strong>${warning}</strong></p>
	<label class="field">Type ${word}<input data-word="${word}" data-k="w-${act}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
	<div class="acts">${btn(act, label, 'danger', '', 'disabled')}${S.ask ? btn('ask', 'Cancel', 'quiet') : ''}</div>`;
const bar = (pct, label) =>
	`<div class="meter" role="progressbar" aria-label="${label}" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>`;
let uid = 0;

const PANEL = {
	devices: () =>
		`<ul class="lines">${S.devices
			.map(
				(
					d
				) => `<li class="line"><span><strong>${d.name}</strong><br><span class="mute">${d.type}, ${d.on ? 'connected' : 'not connected'}</span></span>
				<span class="acts">${d.on ? btn('dev', 'Disconnect', '', d.id) : btn('dev', 'Connect', '', d.id) + btn('forget', 'Forget', 'quiet', d.id, `aria-label="Forget ${d.name}"`)}</span></li>`
			)
			.join('')}</ul>
		<div class="acts">${btn('add', S.picking ? 'Waiting for the browser…' : `${ico('plus', 20)}Add device`, 'pri', '', S.picking ? 'disabled' : '')}</div>
		<details><summary>Choose type</summary><div class="acts"><select class="box" style="width:auto;flex:1" aria-label="Device type">${['Smart trainer or treadmill (FTMS)', 'Tacx / FE-C over Bluetooth', 'ANT+ USB dongle', 'Heart rate strap', 'Speed / cadence sensor', 'Power meter', 'Running footpod', 'Controller', 'Simulator (no hardware)'].map((t) => `<option>${t}</option>`).join('')}</select>${btn('add', 'Connect')}</div></details>`,
	bike: () =>
		`<div><span class="step"><button type="button" data-act="kg" data-arg="-0.1" aria-label="Less">${ico('minus')}</button><label><input inputmode="decimal" data-k="bike" aria-label="Bike weight in kilograms" value="${S.bike === null ? '' : S.bike.toFixed(1)}">kg</label><button type="button" data-act="kg" data-arg="0.1" aria-label="More">${ico('plus')}</button></span></div>${S.bikeErr ? `<p class="bad" role="alert">${S.bikeErr}</p>` : ''}`,
	perms: () =>
		`<ul class="lines"><li class="line"><strong>Bluetooth</strong><span>Asks each time</span></li><li class="line"><strong>Location</strong><span>Not asked yet</span></li></ul>`,
	scheme: (el) => {
		const n = `scheme${el.n}`;
		return `<fieldset><legend class="sr">Colors</legend><div class="sws">${SCHEMES.map(
			([k, label]) =>
				`<label class="swatch"><input type="radio" name="${n}" value="${k}" data-k="sc-${k}" ${S.scheme === k ? 'checked' : ''}><span class="win">${(k === 'system' ? ['sage', 'slate'] : [k]).map((c) => `<span data-color-scheme="${c}"><b></b><i></i></span>`).join('')}</span><span class="nm">${label}</span></label>`
		).join('')}</div></fieldset>`;
	},
	tiles: () =>
		`<div class="line"><strong>OpenStreetMap</strong>${sw('tiles', S.tiles, 'Map background')}</div>${flow(
			[
				['Goes to', 'tile.openstreetmap.org'],
				['It sees', 'The map area and your IP address'],
				['Stays', 'Viewed tiles, on this device']
			]
		)}`,
	intervals: () =>
		(S.intervals
			? `<ul class="lines"><li class="line"><span><strong>${S.intervals.name}</strong><br><span class="mute">Key …${S.intervals.key}, synced ${S.intervals.synced}</span></span>${btn('iv', 'Disconnect')}</li>
				<li class="line"><span><strong>History</strong><br><span class="mute">${S.hist === null ? 'From 1 Jan 2024' : S.hist < 100 ? `${Math.round(S.hist * 3.1)} of 310` : 'Up to date'}</span></span>${btn('hist', S.hist !== null && S.hist < 100 ? 'Importing…' : 'Import', '', '', S.hist !== null && S.hist < 100 ? 'disabled' : '')}</li>
				<li class="line"><span><strong>FTP and weight</strong><br><span class="mute">${S.thr || '--'}</span></span>${btn('thr', 'Update')}</li></ul>`
			: `<label class="field">API key<input type="password" data-keep data-k="ivkey" autocomplete="off"></label><div class="acts">${btn('ivon', 'Connect', 'pri')}</div>`) +
		flow([
			['Goes to', 'intervals.icu'],
			['Syncs', 'Activities, plans, thresholds and wellness, both ways, in the background'],
			['Never', 'During a ride. The key is not in backups']
		]),
	ai: () =>
		(S.ai
			? `<ul class="lines"><li class="line"><span><strong>Mistral</strong><br><span class="mute">Key …${S.ai.key}</span></span>${btn('aioff', 'Disconnect')}</li><li class="line"><label class="field" style="width:100%">Model<input data-k="model" value="${esc(S.ai.model)}"></label></li></ul>`
			: `<label class="field">Mistral API key<input type="password" data-keep data-k="aikey" autocomplete="off"></label><div class="acts">${btn('aion', 'Connect', 'pri')}</div>`) +
		flow([
			['Goes to', 'api.mistral.ai'],
			[
				'Sends',
				'Your question, chosen sports, one attached item, and the plan, catalog and activity summaries the advisor reads'
			],
			['Never', 'During a ride. The key is not in backups']
		]),
	import: () =>
		S.run !== null
			? `<p role="status"><strong>Importing</strong> <span class="mute num">${Math.round(S.run * 2.15)} of 215</span></p>${bar(S.run, 'Import')}`
			: `<div class="line"><span><strong>Strava ZIP, FIT or GPX</strong><br><span class="mute">${S.imported || `${S.acts.toLocaleString('en')} on this device`}</span></span>${btn('import', 'Choose file', 'pri')}</div>`,
	analysis: () =>
		`${S.failed ? `<div class="line"><span><strong>${S.failed} activities failed</strong><br><span class="mute">No timestamps in file</span></span>${btn('retry', 'Retry')}</div>` : ''}
		<fieldset><legend class="sr">Recalculate</legend><div class="ticks">${[
			['load', 'Load and power'],
			['ftp', 'FTP estimates'],
			['climbs', 'Climbs'],
			['heat', 'Heatmap']
		]
			.map(
				([k, l]) =>
					`<label class="tick"><input type="checkbox" data-calc="${k}" data-k="c-${k}" ${S.recalc[k] ? 'checked' : ''}>${l}</label>`
			)
			.join('')}</div></fieldset>
		<div class="acts">${btn('calc', S.calc || 'Recalculate', '', '', S.calc || !Object.values(S.recalc).some(Boolean) ? 'disabled' : '')}</div>`,
	storage: () =>
		`<div><p class="num" style="margin-bottom:.4rem"><strong>${S.mb} MB</strong> <span class="mute">of 10.7 GB</span></p>${bar((S.mb / 10700) * 100, 'Storage used')}</div>
		<div class="line"><span><strong>${S.kept ? 'Protected' : 'Browser may clear it'}</strong></span>${S.kept ? `<span style="color:var(--color-ok)">${ico('check')}</span>` : btn('keep', 'Protect')}</div>`,
	backup: () =>
		S.ask === 'restore'
			? typed('RESTORE', 'restore', 'Choose file', 'Replaces all local data.')
			: `<div class="line"><span><strong>Last backup</strong><br><span class="mute">${ago(S.backupDays)}</span></span><span class="acts">${btn('backup', 'Back up', 'pri')}${btn('ask', 'Restore', '', 'restore')}</span></div>`,
	snaps: () =>
		S.ask.startsWith('snap')
			? typed(
					'RESTORE',
					'snapback',
					'Restore',
					`Replaces all data with ${S.snaps.find((s) => s.id === +S.ask.slice(4))?.at}.`
				)
			: `<ul class="lines">${S.snaps.map((s) => `<li class="line"><span><strong>${s.at}</strong><br><span class="mute">${s.why}</span></span><span class="acts">${btn('ask', 'Restore', '', 'snap' + s.id)}${btn('snapdel', 'Delete', 'quiet', s.id, `aria-label="Delete ${s.at}"`)}</span></li>`).join('') || '<li class="line">--</li>'}</ul><div class="acts">${btn('snap', `${ico('plus', 20)}New snapshot`)}</div>`,
	csv: () =>
		`<div class="line"><span><strong>All climbs</strong></span>${btn('csv', 'Export CSV')}</div>`,
	app: () =>
		`<ul class="lines"><li class="line"><strong>Installed</strong><span>Yes</span></li><li class="line"><strong>Works offline</strong><span>Ready</span></li><li class="line"><strong>Update</strong><span>None waiting</span></li></ul>`,
	licenses: () =>
		`<ul class="lines">${[
			['Too Many Watts', 'Apache-2.0'],
			['OpenStreetMap', 'ODbL-1.0'],
			['Domestique', 'Apache-2.0'],
			['enduragent', 'MIT'],
			['trackclean_sdk', 'MIT'],
			['gpx-climb-analyzer', 'MIT'],
			['qdomyos-zwift', 'GPL-3.0-only']
		]
			.map(([a, b]) => `<li class="line"><strong>${a}</strong><span class="mute">${b}</span></li>`)
			.join(
				''
			)}</ul><details><summary>19 libraries</summary><p class="mute">Svelte, Leaflet and 17 more</p></details>`,
	erase: () => typed('ERASE', 'erase', 'Erase', 'Deletes everything on this device.')
};

/* Light-DOM live elements: they redraw when the state changes and keep focus where it was. */
const LIVE = new Set();
class Live extends HTMLElement {
	connectedCallback() {
		LIVE.add(this);
		this.draw();
	}
	disconnectedCallback() {
		LIVE.delete(this);
	}
	draw() {
		this.n ??= ++uid;
		const html = this.html();
		if (html === this.was) return;
		const a = this.contains(document.activeElement) ? document.activeElement : null;
		const find =
			a &&
			(a.dataset.k
				? `[data-k="${a.dataset.k}"]`
				: `[data-act="${a.dataset.act}"][data-arg="${a.dataset.arg ?? ''}"]`);
		const kept = $$('[data-keep]', this).map((i) => [i.dataset.k, i.value]);
		const open = $('details', this)?.open;
		this.was = this.innerHTML = html;
		kept.forEach(([k, v]) => $(`[data-k="${k}"]`, this) && ($(`[data-k="${k}"]`, this).value = v));
		if (open && $('details', this)) $('details', this).open = true;
		if (a) ($(find, this) ?? $('input:not([type=radio]),button:not(:disabled)', this))?.focus();
	}
}
const define = (tag, html) =>
	customElements.define(
		tag,
		class extends Live {
			html() {
				return html(this, this.getAttribute('of'));
			}
		}
	);
define('x-panel', (el, id) => PANEL[id](el));
define('x-val', (el, id) => esc(item(id).val()));
define('x-sw', (el, id) => sw(id, item(id).on(), item(id).title));
/* Custom live fragments for one prototype: live('tag', () => html). */
const live = (tag, fn) => define(tag, fn);

const drawHooks = [];
function set(patch) {
	Object.assign(S, patch);
	if ('scheme' in patch) applyScheme(true);
	[...LIVE].forEach((el) => el.isConnected && el.draw());
	drawHooks.forEach((fn) => fn());
}
const dark = matchMedia('(prefers-color-scheme: dark)');
function applyScheme(save) {
	const r = document.documentElement;
	const night = r.dataset.theme ? r.dataset.theme === 'dark' : dark.matches;
	r.dataset.colorScheme = S.scheme === 'system' ? (night ? 'slate' : 'sage') : S.scheme;
	if (save)
		try {
			localStorage.setItem('tmw-proto-scheme', S.scheme);
		} catch {
			/* private mode: keep it in memory */
		}
}
try {
	const s = localStorage.getItem('tmw-proto-scheme');
	if (SCHEMES.some(([k]) => k === s)) S.scheme = s;
} catch {
	/* same */
}
applyScheme();
dark.addEventListener('change', () => applyScheme());
addEventListener('storage', (e) => {
	if (e.key !== 'tmw-proto-scheme' || !SCHEMES.some(([k]) => k === e.newValue)) return;
	S.scheme = e.newValue;
	set({});
	applyScheme();
});

/* The overview page sets one color scheme for both of its frames. */
addEventListener('message', (e) => {
	if (e.source === parent && SCHEMES.some(([k]) => k === e.data?.scheme))
		set({ scheme: e.data.scheme });
});

let toastTimer;
function toast(text, undo) {
	const t = $('.toast');
	($('dialog[open]') ?? document.body).append(t);
	t.innerHTML = `<span>${esc(text)}</span>`;
	if (undo) {
		const b = document.createElement('button');
		b.textContent = 'Undo';
		b.onclick = () => {
			undo();
			t.textContent = '';
		};
		t.append(b);
	}
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => (t.textContent = ''), undo ? 6000 : 3000);
}
/* Count a sample job to 100 so progress and its end state can be seen. */
function job(key, done) {
	let p = 0;
	const step = () => {
		p = Math.min(100, p + 9);
		if (p < 100) {
			set({ [key]: p });
			setTimeout(step, 130);
		} else done();
	};
	step();
}
const wait = (fn, ms = 900) => setTimeout(fn, ms);

const ACT = {
	open: (id) => openItem(id),
	close: () => $('.sheet').close(),
	tiles: () => set({ tiles: !S.tiles }),
	dev: (id) => set({ devices: S.devices.map((d) => (d.id === id ? { ...d, on: !d.on } : d)) }),
	forget: (id) => {
		const before = S.devices;
		set({ devices: before.filter((d) => d.id !== id) });
		toast(`${before.find((d) => d.id === id).name} forgotten`, () => set({ devices: before }));
	},
	add: () => {
		set({ picking: true });
		wait(() => {
			const has = S.devices.some((d) => d.id === 'duo');
			set({
				picking: false,
				devices: has
					? S.devices
					: [
							...S.devices,
							{ id: 'duo', name: 'ASSIOMA DUO', type: 'Power meter', icon: 'power', on: true }
						]
			});
			toast(has ? 'No new device' : 'ASSIOMA DUO connected');
		});
	},
	kg: (d) => weigh((S.bike ?? 9) + +d),
	keep: () => {
		set({ kept: true });
		toast('Storage protected');
	},
	iv: () => {
		const was = S.intervals;
		set({ intervals: null });
		toast('Disconnected. Activities stay', () => set({ intervals: was }));
	},
	ivon: () => {
		if (!$$('[data-k="ivkey"]').some((i) => i.value.trim())) return toast('Enter an API key');
		set({ intervals: { name: 'Sam Rider', id: 'i12345', key: '7f3a', synced: 'just now' } });
		toast('Intervals.icu connected');
	},
	hist: () =>
		job('hist', () => {
			set({ hist: 100 });
			toast('History up to date');
		}),
	thr: () => set({ thr: 'FTP 262 W, 71.4 kg' }),
	aion: () => {
		if (!$$('[data-k="aikey"]').some((i) => i.value.trim())) return toast('Enter an API key');
		set({ ai: { model: 'mistral-small-latest', key: 'c21d' } });
		toast('AI advisor connected');
	},
	aioff: () => {
		const was = S.ai;
		set({ ai: null });
		toast('Disconnected. Key removed', () => set({ ai: was }));
	},
	import: () =>
		job('run', () => {
			set({ run: null, acts: S.acts + 212, imported: '212 imported, 3 skipped' });
			toast('212 imported, 3 skipped');
		}),
	retry: () => {
		set({ failed: 0 });
		toast('2 activities analysed');
	},
	calc: () => {
		set({ calc: 'Recalculating…' });
		wait(() => {
			set({ calc: '' });
			toast('Recalculated');
		}, 1400);
	},
	backup: () => {
		set({ backupDays: 0 });
		toast('Backup saved');
	},
	ask: (what) => set({ ask: what ?? '' }),
	restore: () => {
		set({
			ask: '',
			snaps: [{ id: Date.now(), at: 'Just now', why: 'Before restore' }, ...S.snaps]
		});
		toast('Backup restored');
	},
	snapback: () => {
		set({
			ask: '',
			snaps: [{ id: Date.now(), at: 'Just now', why: 'Before restore' }, ...S.snaps]
		});
		toast('Snapshot restored');
	},
	snap: () => {
		set({ snaps: [{ id: Date.now(), at: 'Just now', why: 'Manual' }, ...S.snaps] });
		toast('Snapshot saved');
	},
	snapdel: (id) => {
		const was = S.snaps;
		set({ snaps: was.filter((s) => s.id !== +id) });
		toast('Snapshot deleted', () => set({ snaps: was }));
	},
	csv: () => toast('Climbs exported'),
	erase: () => {
		set({
			devices: [],
			bike: null,
			tiles: false,
			kept: S.kept,
			intervals: null,
			ai: null,
			acts: 0,
			imported: '',
			failed: 0,
			mb: 0,
			backupDays: null,
			snaps: [],
			scheme: 'system'
		});
		toast('Everything erased');
	}
};
function weigh(n) {
	const v = Math.round(n * 10) / 10;
	if (!(v >= 3 && v <= 30)) return set({ bikeErr: 'Enter 3 to 30 kg' });
	set({ bike: v, bikeErr: '' });
}
document.addEventListener('click', (e) => {
	const el = e.target.closest('[data-act]');
	if (el) return ACT[el.dataset.act]?.(el.dataset.arg || undefined, el);
	if (e.target.closest('a[href="#"]')) e.preventDefault();
	if (e.target.matches('.sheet')) e.target.close();
});
document.addEventListener('input', (e) => {
	const word = e.target.dataset.word;
	if (word) $('.danger', e.target.closest('x-panel')).disabled = e.target.value !== word;
});
document.addEventListener('change', (e) => {
	const t = e.target;
	if (t.name?.startsWith('scheme')) set({ scheme: t.value });
	if (t.dataset.calc) set({ recalc: { ...S.recalc, [t.dataset.calc]: t.checked } });
	if (t.dataset.k === 'bike') {
		weigh(parseFloat(t.value.replace(',', '.')));
		if (!S.bikeErr) toast(`Bike weight ${kg(S.bike)}`);
	}
	if (t.dataset.k === 'model' && t.value.trim()) {
		set({ ai: { ...S.ai, model: t.value.trim() } });
		toast('Model saved');
	}
});

/* One drawer for one setting. */
function openItem(id) {
	const d = $('.sheet');
	S.ask = '';
	$('.toast').textContent = '';
	document.body.append($('.toast'));
	d.innerHTML = `<div><header><h2 id="sheet-title">${item(id).title}</h2><button type="button" class="x" data-act="close" aria-label="Close">${ico('close')}</button></header><x-panel of="${id}"></x-panel></div>`;
	if (!d.open) d.showModal();
}

const PAGES = [
	'1-tidy-list',
	'2-two-panes',
	'3-five-tabs',
	'4-one-sheet',
	'5-checkup',
	'6-control-center',
	'7-just-type',
	'8-in-here-out',
	'9-the-bike',
	'10-fill-in-the-blanks'
];
/* The app shell, so every prototype sits where the real page would. */
function page(html, n) {
	const link = (icon, label, cls = '') =>
		`<a href="#" class="${cls}" ${icon === 'settings' || icon === 'more' ? 'aria-current="page"' : ''}>${ico(icon)}<span>${label}</span></a>`;
	document.body.innerHTML = `<nav class="nav" aria-label="Main"><img class="logo" src="shared/logo.png" width="36" height="36" alt="">
		${link('home', 'Home')}${link('train', 'Train')}${link('library', 'Library')}${link('coach', 'Coach')}${link('calendar', 'Calendar', 'desk')}${link('activities', 'Activities')}${link('athlete', 'Athlete', 'desk')}${link('csv', 'Climbs', 'desk')}${link('heatmap', 'Heatmap', 'desk')}
		${link('more', 'More', 'phone')}${link('settings', 'Settings', 'desk foot')}${link('privacy', 'Privacy', 'desk')}</nav>
		<main>${html}</main>
		<dialog class="sheet" aria-labelledby="sheet-title"></dialog><div class="toast" role="status"></div>
		${window.name.startsWith('embed') ? '' : `<nav class="pill" aria-label="Prototypes"><a href="${PAGES[(n + 8) % 10]}.html" aria-label="Previous">${ico('back', 18)}</a><a href="index.html">${n} of 10</a><a href="${PAGES[n % 10]}.html" aria-label="Next">${ico('next', 18)}</a></nav>`}`;
}

/* Each prototype is its own script and calls these. */
Object.assign(globalThis, { GROUPS, inGroup, live, page });
