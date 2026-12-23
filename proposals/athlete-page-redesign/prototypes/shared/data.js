// SPDX-License-Identifier: Apache-2.0
// Shared invented dataset for the ten athlete-page prototypes, plus tiny SVG chart helpers.
// The same sample athlete as the coach prototypes (docs/prototypes/coach/data.js): Sam Rider,
// a spring gran fondo on 18 Apr 2027, FTP 262 W from a ramp test, run history only 4 weeks old.
// Every number on screen is computed here, so charts, gauges and text always agree.
// Load model: Banister EWMA, chronic 42 days, acute 7 days (src/lib/contexts/analysis).
(() => {
	const DAY = 86400000;
	const today = Math.floor(Date.UTC(2026, 11, 19) / DAY); // Saturday 19 December 2026
	const WEEKS = 26;
	const N = WEEKS * 7;

	/* ---------- daily load: 3-week build + 1 recovery week, last weeks ramp up ---------- */
	// Day of week (0 = Mon): Mon rest, Tue ride, Wed run, Thu ride, Fri rest, Sat ride, Sun ride.
	const dist = [0, 0.22, 0.13, 0.2, 0, 0.25, 0.2];
	const RUN_WEEKS = 4; // run history is limited: only the last 4 weeks have runs
	const days = [];
	for (let i = 0; i < N; i++) {
		const w = Math.floor(i / 7);
		// days[0] is a Sunday (today is Saturday 19 Dec 2026, N-1 = 181 days earlier), so the
		// Monday-based pattern is offset by 6: dow 0 = Mon … 6 = Sun, and runs land on Wednesdays.
		const dow = (i + 6) % 7;
		const n = w + 1;
		let weekly;
		if (n <= 22) weekly = n % 4 === 0 ? 248 : 315 + (n % 3) * 20;
		else weekly = [352, 378, 396, 400][n - 23];
		const total = weekly * dist[dow];
		const hasRun = w >= WEEKS - RUN_WEEKS;
		const ride = dow === 2 ? 0 : Math.round(total);
		const run = dow === 2 && hasRun ? Math.round(total) : 0;
		days.push({ day: today - (N - 1 - i), ride, run });
	}

	/** Banister EWMA series for one load column, or the sum of both. */
	function series(pick) {
		let ctl = 0;
		let atl = 0;
		return days.map((d) => {
			const load = pick(d);
			ctl += (load - ctl) / 42;
			atl += (load - atl) / 7;
			return { day: d.day, load, ctl, atl, tsb: ctl - atl };
		});
	}
	const pmc = {
		powerTSS: series((d) => d.ride),
		rTSS: series((d) => d.run),
		all: series((d) => d.ride + d.run)
	};

	/* ---------- form today, from the combined series ---------- */
	const all = pmc.all;
	const last = all[all.length - 1];
	const weekAgo = all[all.length - 8];
	const ramp = last.ctl - weekAgo.ctl;
	const ratio = last.ctl > 0 ? last.atl / last.ctl : null;
	// Same heuristic as classifyTrainingStatus (form-gauges.ts), kept here so the words agree.
	function classify(ctl, atl, tsb, rampRate) {
		if (ctl === null || atl === null || tsb === null) return null;
		const r = ctl > 0 ? atl / ctl : 0;
		if (ctl < 10) return { label: 'Detrained', description: 'Fitness is very low. Start with easy, consistent training to rebuild.' };
		if (r > 1.5 && tsb < -20) return { label: 'Overreaching', description: 'Fatigue is very high relative to fitness. Prioritize recovery.' };
		if (r < 0.8 && tsb > 10 && rampRate < 0) return { label: 'Recovering', description: 'Fatigue is clearing and form is improving. Fitness is maintained.' };
		if (ctl >= 40 && r < 0.8 && tsb > 5) return { label: 'Peaking', description: 'High fitness with low fatigue. Good condition for performance.' };
		if (rampRate > 1) return { label: 'Building', description: 'Fitness is increasing. Training load is being absorbed well.' };
		if (rampRate > 0 && ctl < 30) return { label: 'Rebuilding', description: 'Fitness is returning after a break. Keep the ramp gradual.' };
		return { label: 'Maintaining', description: 'Fitness is stable. Current training load is being sustained.' };
	}
	const status = classify(last.ctl, last.atl, last.tsb, ramp);

	/* ---------- gauges, same math as form-gauges.ts (START 135, SWEEP 270, r 40) ---------- */
	const START = 135;
	const SWEEP = 270;
	const place = (v, min, max) => Math.min(1, Math.max(0, (v - min) / (max - min)));
	const gaugePoint = (at, radius = 40) => {
		const a = ((START + SWEEP * at) * Math.PI) / 180;
		const round = (n) => Math.round(n * 100) / 100;
		return { x: round(50 + radius * Math.cos(a)), y: round(50 + radius * Math.sin(a)) };
	};
	const gaugeArc = (from, to, radius = 40) => {
		const s = gaugePoint(from, radius);
		const e = gaugePoint(to, radius);
		const large = (to - from) * SWEEP > 180 ? 1 : 0;
		return `M ${s.x} ${s.y} A ${radius} ${radius} 0 ${large} 1 ${e.x} ${e.y}`;
	};
	const stretches = (bands, min, max) => {
		let from = 0;
		return bands.map((b) => {
			const to = place(b.below, min, max);
			const stretch = { from, to, zone: b.zone };
			from = to;
			return stretch;
		});
	};
	const statusOf = (bands, value) => (bands.find((b) => value < b.below) ?? bands[bands.length - 1]).status;
	// Form as a share of fitness (the bands Intervals.icu draws), fatigue as acute:chronic ratio.
	const FORM_BANDS = [
		{ below: -30, status: 'High risk', zone: 6 },
		{ below: -10, status: 'Optimal training', zone: 3 },
		{ below: 5, status: 'Grey zone', zone: 1 },
		{ below: 20, status: 'Fresh', zone: 2 },
		{ below: Infinity, status: 'Transition', zone: 4 }
	];
	const FATIGUE_BANDS = [
		{ below: 0.8, status: 'Recovered', zone: 2 },
		{ below: 1.3, status: 'Balanced', zone: 3 },
		{ below: 1.5, status: 'High', zone: 5 },
		{ below: Infinity, status: 'Very high', zone: 6 }
	];
	const top = Math.max(...all.map((d) => d.ctl));
	const share = last.ctl >= 5 ? (last.tsb / last.ctl) * 100 : null;
	const rampWord = ramp > 8 ? 'Rising fast' : ramp > 1 ? 'Rising' : ramp >= -1 ? 'Steady' : 'Falling';
	const gauges = {
		fitness: {
			name: 'Fitness',
			abbr: 'CTL',
			title: 'Chronic training load',
			value: last.ctl,
			position: place(last.ctl, 0, top),
			status: rampWord,
			bands: [{ from: 0, to: 1, zone: 2 }]
		},
		form: {
			name: 'Form',
			abbr: 'TSB',
			title: 'Training stress balance',
			value: last.tsb,
			position: share === null ? null : place(share, -50, 40),
			status: share === null ? null : statusOf(FORM_BANDS, share),
			bands: stretches(FORM_BANDS, -50, 40),
			signed: true
		},
		fatigue: {
			name: 'Fatigue',
			abbr: 'ATL',
			title: 'Acute training load',
			value: last.atl,
			position: ratio === null ? null : place(ratio, 0, 2),
			status: ratio === null ? null : statusOf(FATIGUE_BANDS, ratio),
			bands: stretches(FATIGUE_BANDS, 0, 2)
		}
	};

	/* ---------- thresholds in effect today, per sport ---------- */
	const thresholds = {
		ride: {
			sport: 'Ride',
			evidence: 'sufficient',
			facts: [
				{ field: 'ftp', name: 'FTP', value: 262, display: '262 W', source: 'Ramp test', date: '2 Nov 2026', days: 47, earlier: 241, change: '+21 W in 90 days' },
				{ field: 'hr', name: 'Threshold heart rate', value: 168, display: '168 bpm', source: 'Field test', date: '15 Sep 2026', days: 95, earlier: 164, change: '+4 bpm in 90 days' }
			]
		},
		run: {
			sport: 'Run',
			evidence: 'limited',
			facts: [
				{ field: 'pace', name: 'Threshold pace', value: 292, display: '4:52 /km', source: 'Best 30-min effort', date: '28 Nov 2026', days: 21, earlier: null, change: 'New in the last 90 days' },
				{ field: 'hr', name: 'Threshold heart rate', value: 172, display: '172 bpm', source: '30-min effort', date: '28 Nov 2026', days: 21, earlier: null, change: 'New in the last 90 days' }
			]
		}
	};

	/* ---------- training zones per sport (minutes = last 7 days) ---------- */
	const zones = {
		ride: {
			power: [
				{ name: 'Z1 Recovery', range: 'up to 144 W', min: 28, zone: 1 },
				{ name: 'Z2 Endurance', range: '147–196 W', min: 132, zone: 2 },
				{ name: 'Z3 Tempo', range: '199–236 W', min: 74, zone: 3 },
				{ name: 'Z4 Threshold', range: '238–275 W', min: 38, zone: 4 },
				{ name: 'Z5 VO2max', range: '278–314 W', min: 16, zone: 5 },
				{ name: 'Z6 Anaerobic', range: '317–393 W', min: 8, zone: 6 },
				{ name: 'Z7 Sprint', range: '394 W and up', min: 4, zone: 7 }
			],
			hr: [
				{ name: 'Z1', range: 'up to 141 bpm', min: 40, zone: 1 },
				{ name: 'Z2', range: '142–152 bpm', min: 95, zone: 2 },
				{ name: 'Z3', range: '153–163 bpm', min: 85, zone: 3 },
				{ name: 'Z4', range: '164–172 bpm', min: 55, zone: 4 },
				{ name: 'Z5', range: '173 bpm and up', min: 25, zone: 5 }
			]
		},
		run: {
			pace: [
				{ name: 'Z1 Easy', range: 'slower than 6:20 /km', min: 18, zone: 1 },
				{ name: 'Z2 Steady', range: '5:30–6:19 /km', min: 52, zone: 2 },
				{ name: 'Z3 Tempo', range: '5:00–5:29 /km', min: 30, zone: 3 },
				{ name: 'Z4 Threshold', range: '4:40–4:59 /km', min: 14, zone: 4 },
				{ name: 'Z5 Interval', range: 'faster than 4:39 /km', min: 6, zone: 5 }
			],
			hr: [
				{ name: 'Z1', range: 'up to 145 bpm', min: 15, zone: 1 },
				{ name: 'Z2', range: '146–156 bpm', min: 45, zone: 2 },
				{ name: 'Z3', range: '157–166 bpm', min: 35, zone: 3 },
				{ name: 'Z4', range: '167–175 bpm', min: 20, zone: 4 },
				{ name: 'Z5', range: '176 bpm and up', min: 5, zone: 5 }
			]
		}
	};

	/* ---------- threshold history, newest first ---------- */
	const history = [
		{ date: '28 Nov 2026', sport: 'Run', field: 'Threshold pace', value: '4:52 /km', source: 'Best 30-min effort' },
		{ date: '28 Nov 2026', sport: 'Run', field: 'Threshold HR', value: '172 bpm', source: '30-min effort' },
		{ date: '2 Nov 2026', sport: 'Ride', field: 'FTP', value: '262 W', source: 'Ramp test' },
		{ date: '12 Oct 2026', sport: 'Ride', field: 'FTP', value: '248 W', source: '20-min best effort' },
		{ date: '15 Sep 2026', sport: 'Ride', field: 'Threshold HR', value: '168 bpm', source: 'Field test' },
		{ date: '8 Sep 2026', sport: 'Ride', field: 'FTP', value: '241 W', source: 'Ramp test' }
	];

	/* ---------- what recent efforts suggest (never saved without review) ---------- */
	const suggestion = {
		ride: { field: 'FTP', value: 268, display: '268 W', from: '20-min best effort, 12 Dec', note: '+6 W against the current 262 W' },
		run: null // run history is too short for a suggestion; shows "--" honestly
	};

	/* ---------- last 12 weeks of load, with the plan's suggested range ---------- */
	const weekly = [];
	for (let w = 11; w >= 0; w--) {
		const slice = all.slice(all.length - (w + 1) * 7, w === 0 ? undefined : all.length - w * 7);
		const load = Math.round(slice.reduce((a, d) => a + d.load, 0));
		weekly.push({
			label: new Date(slice[0].day * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
			load,
			partial: w === 0 // the current week is still running (today is Saturday)
		});
	}
	// A recovery week sits >20% below the recent peak. An absolute threshold misfires:
	// weeks before the 4-week run history exists are missing their Wednesday load.
	weekly.forEach((wk, i) => {
		const prev = weekly.slice(Math.max(0, i - 3), i).map((x) => x.load);
		wk.recovery = prev.length > 0 && wk.load < 0.8 * Math.max(...prev);
	});

	/* ---------- data health lamps (annunciator panel) ---------- */
	const lamps = [
		{ name: 'Ride history', state: 'clear', text: '26 weeks — sufficient for the load models' },
		{ name: 'Run history', state: 'caution', text: 'Only 4 weeks — run load carries low confidence' },
		{ name: 'Activities without load', state: 'caution', text: '1 run on 10 Dec has no load score and is left out of the chart' },
		{ name: 'FTP age', state: 'clear', text: 'Set 47 days ago by ramp test' },
		{ name: 'Polarization check', state: 'unknown', text: 'Needs complete zone data; Wednesday’s run has none' }
	];

	const ATH = {
		today,
		todayLabel: 'Saturday 19 December',
		identity: { name: 'Sam Rider', initials: 'SR', sports: ['Ride', 'Run'], weight: 75, wpkg: (262 / 75).toFixed(1) },
		goal: { name: 'Spring gran fondo', km: 168, date: 'Sun 18 Apr 2027', day: today + 120, priority: 'A', taperDays: 14, days: 120 },
		form: {
			ctl: last.ctl,
			atl: last.atl,
			tsb: last.tsb,
			ramp,
			ratio,
			status,
			asOf: 'today 06:10',
			source: 'Ride and Run load (powerTSS and rTSS)',
			leftOut: 1
		},
		gauges,
		pmc,
		thresholds,
		zones,
		history,
		suggestion,
		weekly,
		suggestedRange: [300, 420], // the plan's weekly load band (medium tier, 420 min limit)
		lamps,
		// TSB bands in words, as the coach prototypes name them
		bands: [
			{ id: 'heavy', label: 'Heavy fatigue', from: -45, to: -30 },
			{ id: 'building', label: 'Building fitness', from: -30, to: -10 },
			{ id: 'neutral', label: 'Neutral', from: -10, to: 5 },
			{ id: 'fresh', label: 'Fresh', from: 5, to: 25 }
		],
		ranges: [
			{ id: '6w', label: '6 wk', days: 42 },
			{ id: '3m', label: '3 mo', days: 91 },
			{ id: '6m', label: '6 mo', days: 182 },
			{ id: '1y', label: '1 yr', days: 365 },
			{ id: 'all', label: 'All', days: null }
		]
	};
	ATH.window = (rangeId, method = 'all') => {
		const r = ATH.ranges.find((x) => x.id === rangeId);
		const first = r.days === null ? -Infinity : today - r.days + 1;
		return pmc[method].filter((d) => d.day >= first && d.day <= today);
	};

	/* ---------- formatters ---------- */
	// Non-breaking spaces: a value and its unit never split over two lines (coach-wizard core.js).
	const NB = '\u00a0';
	const F = {
		n1: (v) => (v === null || v === undefined ? '--' : v.toFixed(1)),
		signed: (v) => {
			if (v === null || v === undefined) return '--';
			const r = Math.round(v * 10) / 10 || 0;
			return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(1);
		},
		w: (v) => (v === null ? '--' : `${Math.round(v)}${NB}W`),
		pace: (s) => {
			if (s === null) return '--';
			return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}${NB}/km`;
		},
		date: (day) => new Date(day * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
		dateLong: (day) => new Date(day * DAY).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
		min: (m) => (m === null ? '--' : m >= 60 ? `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}` : `${m}${NB}min`)
	};

	/* ---------- tiny SVG helpers ---------- */
	const S = {
		/** PMC chart: CTL + ATL lines, TSB bars around a zero line. o: {w,h,bands,goal,label} */
		pmc(days, o = {}) {
			const { w = 660, h = 220, pad = 30 } = o;
			const n = days.length;
			if (!n) return '<p class="mute">No load in this range.</p>';
			const ctls = days.map((d) => d.ctl);
			const atls = days.map((d) => d.atl);
			const tsbs = days.map((d) => d.tsb);
			const yMax = Math.max(...ctls, ...atls, 0) * 1.12;
			const yMin = Math.min(...tsbs, 0) * 1.18;
			const X = (i) => pad + (i / Math.max(1, n - 1)) * (w - pad * 2);
			const Y = (v) => h - pad - ((v - yMin) / (yMax - yMin)) * (h - pad * 2);
			let out = `<svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;height:auto" role="img" aria-label="${o.label ?? 'Fitness, fatigue and form over time'}">`;
			if (o.bands) {
				// the fresh window (+5 to +25 TSB), shaded behind the bars
				out += `<rect x="${pad}" y="${Y(25).toFixed(1)}" width="${w - pad * 2}" height="${(Y(5) - Y(25)).toFixed(1)}" fill="var(--color-ok-soft)" opacity=".45"/>`;
			}
			// month gridlines + labels
			let prevMonth = -1;
			days.forEach((d, i) => {
				const m = new Date(d.day * DAY).getUTCMonth();
				if (m !== prevMonth) {
					prevMonth = m;
					out += `<line x1="${X(i).toFixed(1)}" y1="${pad - 6}" x2="${X(i).toFixed(1)}" y2="${h - pad}" stroke="var(--color-border-soft)" stroke-width="1"/>`;
					out += `<text x="${(X(i) + 3).toFixed(1)}" y="${h - 8}" font-size="10" fill="var(--color-muted)">${new Date(d.day * DAY).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</text>`;
				}
			});
			if (yMin < 0) out += `<line x1="${pad}" y1="${Y(0).toFixed(1)}" x2="${w - pad}" y2="${Y(0).toFixed(1)}" stroke="var(--color-border-strong)" stroke-width="1" stroke-dasharray="4 3"/>`;
			// TSB bars
			const bw = Math.max(1.5, ((w - pad * 2) / n) * 0.55);
			days.forEach((d, i) => {
				const y0 = Y(0);
				const y1 = Y(d.tsb);
				out += `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(y1 - y0).toFixed(1)}" fill="var(--color-series-3)" opacity=".45"/>`;
			});
			const line = (values, color, width) =>
				`<polyline points="${values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
			out += line(atls, 'var(--color-series-2)', 2);
			out += line(ctls, 'var(--color-series-1)', 2.5);
			if (o.goal) {
				out += `<line x1="${w - pad}" y1="${pad - 6}" x2="${w - pad}" y2="${h - pad}" stroke="var(--color-danger)" stroke-width="1.5" stroke-dasharray="5 3"/>`;
				out += `<text x="${w - pad - 4}" y="${pad + 4}" font-size="10" font-weight="700" fill="var(--color-danger)" text-anchor="end">${o.goal}</text>`;
			}
			return out + '</svg>';
		},
		/** Small area sparkline. o: {w,h,color,fill} */
		spark(values, o = {}) {
			const { w = 120, h = 36, pad = 2 } = o;
			const color = o.color ?? 'var(--color-series-1)';
			const min = Math.min(...values);
			const max = Math.max(...values);
			const span = Math.max(1e-9, max - min);
			const X = (i) => pad + (i / (values.length - 1)) * (w - pad * 2);
			const Y = (v) => h - pad - ((v - min) / span) * (h - pad * 2);
			const pts = values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
			const id = `sp${Math.random().toString(36).slice(2, 8)}`;
			return `<svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;height:auto" role="img" aria-label="${o.label ?? 'trend'}">` +
				`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".3"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>` +
				`<polygon points="${pad},${h - pad} ${pts.join(' ')} ${w - pad},${h - pad}" fill="url(#${id})"/>` +
				`<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
		},
		/** One gauge as SVG arcs + marker (value and words are HTML, overlaid by .gauge CSS). */
		gaugeSVG(g) {
			let out = `<svg viewBox="0 0 100 86" aria-hidden="true">`;
			out += `<path d="${gaugeArc(0, 1)}" fill="none" stroke="var(--color-neutral-soft)" stroke-width="9" stroke-linecap="round"/>`;
			for (const b of g.bands) {
				if (b.to - b.from < 0.001) continue;
				out += `<path d="${gaugeArc(b.from, b.to)}" fill="none" stroke="var(--color-zone-${b.zone})" stroke-width="9"/>`;
			}
			if (g.position !== null) {
				const p = gaugePoint(g.position);
				out += `<circle cx="${p.x}" cy="${p.y}" r="5.5" fill="var(--color-text-strong)" stroke="var(--color-surface)" stroke-width="2"/>`;
			}
			return out + '</svg>';
		},
		/** Complete gauge block: dial, value, name, status word. */
		gaugeHTML(g) {
			const shown = g.signed ? F.signed(g.value) : F.n1(g.value);
			return `<div class="gauge">${S.gaugeSVG(g)}<b class="gval">${shown}</b>` +
				`<span class="gname">${g.name} <abbr title="${g.title}" style="text-decoration:none">${g.abbr}</abbr></span>` +
				`<span class="gstatus">${g.status ?? 'Not enough data'}</span></div>`;
		},
		/** Horizontal stacked bar of zone minutes. */
		zoneBar(zones, h = 14) {
			const total = zones.reduce((a, z) => a + z.min, 0) || 1;
			let x = 0;
			let out = `<svg viewBox="0 0 100 ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:${h}px" role="img" aria-label="Time in zones">`;
			zones.forEach((z) => {
				const wSeg = (z.min / total) * 100;
				if (wSeg > 0.3) out += `<rect x="${x.toFixed(2)}" y="0" width="${Math.max(0, wSeg - 0.25).toFixed(2)}" height="${h}" fill="var(--color-zone-${z.zone})" rx="2"/>`;
				x += wSeg;
			});
			return out + '</svg>';
		},
		/** Zone rows: name + range, bar, minutes. */
		zoneRows(zones) {
			const max = Math.max(...zones.map((z) => z.min));
			return `<div class="zrows">` + zones.map((z) =>
				`<div class="zrow"><span>${z.name}<span class="rng">${z.range}</span></span>` +
				`<span class="zbar" style="width:${Math.max(3, (z.min / max) * 100)}%;background:var(--color-zone-${z.zone})"></span>` +
				`<span class="zmin">${F.min(z.min)}</span></div>`).join('') + `</div>`;
		},
		/** Weekly load bars with the suggested range shaded behind. o: {w,h,range:[lo,hi]} */
		weekBars(weeks, o = {}) {
			const { w = 660, h = 150, pad = 26 } = o;
			const range = o.range ?? [0, 0];
			const max = Math.max(...weeks.map((x) => x.load), range[1]) * 1.15;
			const X = (i) => pad + (i / weeks.length) * (w - pad * 2);
			const bw = ((w - pad * 2) / weeks.length) * 0.62;
			const Y = (v) => h - pad - (v / max) * (h - pad * 2);
			let out = `<svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;height:auto" role="img" aria-label="Weekly training load against the suggested range">`;
			if (range[1] > 0) {
				out += `<rect x="${pad}" y="${Y(range[1]).toFixed(1)}" width="${w - pad * 2}" height="${(Y(range[0]) - Y(range[1])).toFixed(1)}" fill="var(--color-ok-soft)" opacity=".8"/>`;
				out += `<text x="${w - pad}" y="${(Y(range[1]) - 4).toFixed(1)}" font-size="10" fill="var(--color-ok)" text-anchor="end" font-weight="600">suggested ${range[0]}–${range[1]} TSS</text>`;
			}
			weeks.forEach((wk, i) => {
				const x = X(i) + ((w - pad * 2) / weeks.length - bw) / 2;
				out += `<rect x="${x.toFixed(1)}" y="${Y(wk.load).toFixed(1)}" width="${bw.toFixed(1)}" height="${(h - pad - Y(wk.load)).toFixed(1)}" rx="3" fill="var(--color-series-1)" opacity="${wk.partial ? 0.45 : wk.recovery ? 0.55 : 1}"/>`;
				out += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 8}" font-size="9" fill="var(--color-muted)" text-anchor="middle">${wk.label}</text>`;
			});
			return out + '</svg>';
		},
		/** Legend HTML above a chart. items: [[color, label], ...] */
		legend(items) {
			return `<div class="legend">` + items.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('') + `</div>`;
		},

		/* ---------- illustrated "season as a climb" (technique borrowed from
		   docs/prototypes/coach-wizard/11-poster-climb.html + worlds.js: a smooth
		   Hermite outline, layered ground bands, a road along the line, a start
		   circle, a finish flag and canvas-measured pill labels) ---------- */
		_shapeOf(days) {
			const N = 160;
			const ctl = days.map((d) => d.ctl);
			const top = Math.max(...ctl, 1) * 1.12;
			const pts = [(ctl[0] / top) * 0.8, ...ctl.map((v) => v / top), (ctl[ctl.length - 1] / top) * 0.85];
			const step = pts.slice(1).map((v, i) => v - pts[i]);
			const lean = pts.map((_, i) => {
				const a = step[i - 1] ?? 0;
				const b = step[i] ?? 0;
				return a * b > 0 ? (2 * a * b) / (a + b) : 0;
			});
			const line = Array.from({ length: N }, (_, i) => {
				const x = (i / (N - 1)) * (pts.length - 1);
				const a = Math.min(pts.length - 2, Math.floor(x));
				const t = x - a;
				return (
					pts[a] * (1 + 2 * t) * (1 - t) ** 2 +
					lean[a] * t * (1 - t) ** 2 +
					pts[a + 1] * t * t * (3 - 2 * t) +
					lean[a + 1] * t * t * (t - 1)
				);
			});
			const soften = (points, reach) =>
				points.map((_, i) => {
					const part = points.slice(Math.max(0, i - reach), i + reach + 1);
					return part.reduce((sum, v) => sum + v, 0) / part.length;
				});
			return soften(line, 4);
		},
		/** White pill label with canvas-measured width, as in poster-climb. */
		pill(x, y, text, w, ink = '#17212b') {
			const pen = document.createElement('canvas').getContext('2d');
			pen.font = `600 15px ${getComputedStyle(document.body).fontFamily}`;
			const size = pen.measureText(text).width + 26;
			const left = Math.min(w - size - 14, Math.max(14, x - size / 2));
			return `<rect x="${left.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="30" rx="15" fill="#fff"/>` +
				`<text x="${(left + size / 2).toFixed(1)}" y="${(y + 20).toFixed(1)}" text-anchor="middle" fill="${ink}" font-size="15" font-weight="600">${text}</text>`;
		},
		/**
		 * The season as a climb: fitness (CTL) drawn as the front hill of a landscape.
		 * o: {w,h,sky,sun,far:[c1,c2],ground:[c1,c2,c3],line,flag,ink,goal,phases:[{name,share}],peakLabel,shape}
		 */
		climb(days, o = {}) {
			const w = o.w ?? 780;
			const h = o.h ?? 430;
			const N = 160;
			const shape = o.shape ?? S._shapeOf(days);
			const sky = o.sky ?? '#ffd08a';
			const ground = o.ground ?? ['#c65f45', '#8a3b41', '#4c2238'];
			const line = o.line ?? '#ffe9c9';
			const ink = o.ink ?? '#3a1f0b';
			const f = (n) => n.toFixed(1);
			const pad = 30;
			const low = h - 58;
			const zero = low - 26;
			const room = Math.max(90, Math.min(zero - 130, 150 + w * 0.12));
			const X = (i) => pad + (i / (N - 1)) * (w - pad * 2);
			const Y = shape.map((v) => zero - v * room);
			const soften = (points, reach) =>
				points.map((_, i) => {
					const part = points.slice(Math.max(0, i - reach), i + reach + 1);
					return part.reduce((sum, v) => sum + v, 0) / part.length;
				});
			const mid = soften(Y, 7).map((y, i) => Math.max(Y[i] + 14, y + (low - y) * 0.36));
			const deep = soften(Y, 16).map((y, i) => Math.max(mid[i] + 8, Math.min(low - 30, y + (low - y) * 0.7)));
			const band = (ys) =>
				`M-9 ${h + 60}V${f(ys[0])}L${ys.map((y, i) => `${f(X(i))} ${f(y)}`).join('L')}L${w + 9} ${f(ys[ys.length - 1])}V${h + 60}z`;
			const road = `M0 ${f(Y[0])}L${Y.map((y, i) => `${f(X(i))} ${f(y)}`).join('L')}`;
			// backdrop: sun + two far sine hills (worlds.js hill())
			const far = zero - room - 46;
			const hillPath = (yBase, amp, wave, off, fill) => {
				let d = `M0 ${h + 60}`;
				for (let x = 0; x <= w + 12; x += 12) {
					const t = Math.sin(x / wave + off) + 0.35 * Math.sin(x / (wave * 0.47) + off * 2);
					d += `L${x} ${f(yBase - amp * (0.5 + 0.4 * t))}`;
				}
				return `<path d="${d}V${h + 60}z" fill="${fill}"/>`;
			};
			let out = `<svg viewBox="0 0 ${w} ${h}" style="display:block;width:100%;height:auto" role="img" aria-label="${o.label ?? 'Your season as a climb: fitness over the last weeks, with the goal flagged'}">`;
			out += `<rect width="${w}" height="${h}" fill="${sky}"/>`;
			out += `<circle cx="${f(w * 0.74)}" cy="${f(far - 40)}" r="52" fill="${o.sun ?? '#fff1d0'}"/>`;
			out += hillPath(far + 30, 64, 130, 4.3, (o.far ?? ['#f0955c', '#dd7a50'])[0]);
			out += hillPath(far + 74, 52, 95, 1.2, (o.far ?? ['#f0955c', '#dd7a50'])[1]);
			// the season hill: three ground bands + the road along fitness
			out += `<path d="${band(Y)}" fill="${ground[0]}"/>`;
			out += `<path d="${band(mid)}" fill="${ground[1]}"/>`;
			out += `<path d="${band(deep)}" fill="${ground[2]}"/>`;
			// phase dividers + names
			if (o.phases) {
				let from = 0;
				for (const ph of o.phases) {
					const mid1 = X(Math.round(((from + ph.share / 2)) * (N - 1)));
					if (ph.share * (w - pad * 2) > 52)
						out += `<text x="${f(mid1)}" y="${low - 10}" text-anchor="middle" fill="#fff" font-size="13" font-weight="600" opacity=".92">${ph.name}</text>`;
					from += ph.share;
					if (from < 1) {
						const i = Math.round(from * (N - 1));
						out += `<path d="M${f(X(i))} ${low}V${f(Y[i] + 8)}" stroke="#fff" stroke-opacity=".45" stroke-width="1.5" stroke-dasharray="3 5"/>`;
					}
				}
			}
			out += `<path d="${road}" fill="none" stroke="${line}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`;
			// start circle + finish flag at the goal
			out += `<circle cx="${f(X(0))}" cy="${f(Y[0])}" r="9" fill="#fff" stroke="${ground[2]}" stroke-width="4"/>`;
			const fx = X(N - 1);
			const fy = Y[N - 1];
			out += `<path d="M${f(fx)} ${f(fy)}v-46" stroke="${ground[2]}" stroke-width="3.5" stroke-linecap="round"/>`;
			out += `<path d="M${f(fx)} ${f(fy - 46)}h-32l8 10-8 10h32z" fill="${o.flag ?? '#d8321f'}"/>`;
			// month labels along the bottom
			let prevMonth = -1;
			days.forEach((d, i) => {
				const idx = Math.round((i / Math.max(1, days.length - 1)) * (N - 1));
				const m = new Date(d.day * DAY).getUTCMonth();
				if (m !== prevMonth) {
					prevMonth = m;
					out += `<text x="${f(X(idx))}" y="${h - 14}" font-size="11" fill="${ink}" opacity=".75">${new Date(d.day * DAY).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</text>`;
				}
			});
			// peak pill + goal pill
			if (o.peakLabel) {
				const peak = shape.indexOf(Math.max(...shape));
				out += S.pill(X(peak), Y[peak] - 46, o.peakLabel, w, ink);
			}
			if (o.goal) out += S.pill(w - 120, far - 6, o.goal, w, ink);
			return out + '</svg>';
		},
		/**
		 * Renders the climb into `host`, morphing from the previously shown shape with a
		 * requestAnimationFrame ease-out (poster-climb's climb()). Reduced motion: instant.
		 */
		climbMorph(host, days, o = {}) {
			const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
			const to = S._shapeOf(days);
			const from = host._climbShape;
			host._climbShape = to;
			const paint = (shape) => {
				host.innerHTML = S.climb(days, { ...o, shape });
			};
			if (still || !from || from.length !== to.length) return paint(to);
			const began = performance.now();
			const TIME = 480;
			cancelAnimationFrame(host._climbFrame);
			const tick = (now) => {
				const t = Math.min(1, (now - began) / TIME);
				const left = (1 - t) ** 3;
				if (t === 1) return paint(to);
				paint(to.map((v, i) => v + (from[i] - v) * left));
				host._climbFrame = requestAnimationFrame(tick);
			};
			host._climbFrame = requestAnimationFrame(tick);
		}
	};

	window.ATH = ATH;
	window.F = F;
	window.S = S;
})();
