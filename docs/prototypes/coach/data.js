// SPDX-License-Identifier: Apache-2.0
// Sample data shared by the six coach prototypes. Every value is invented but follows the
// real coaching model: rule ids, TSB bands, A/B/C taper lengths, volume tiers and the four
// wellness questions come from src/lib/contexts/coaching and analysis.
(() => {
	const phaseOf = (n) => (n <= 8 ? 'base' : n <= 15 ? 'build' : n <= 18 ? 'peak' : 'taper');
	const planned = [
		300, 330, 360, 240, 340, 370, 400, 270, 380, 410, 420, 290, 400, 420, 420, 400, 380, 360, 250,
		150
	];
	const hard = [0, 1, 1, 0, 1, 1, 2, 0, 2, 2, 2, 1, 2, 2, 3, 3, 3, 2, 1, 1];
	const done = [290, 305, 165];
	const start = Date.UTC(2026, 10, 30);
	const fmt = (ms) =>
		new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const weeks = planned.map((min, i) => ({
		n: i + 1,
		start: fmt(start + i * 7 * 864e5),
		phase: phaseOf(i + 1),
		recovery: [4, 8, 12].includes(i + 1),
		planned: min,
		hard: hard[i],
		done: done[i] ?? null
	}));

	const C = {
		today: '2026-12-19',
		todayLabel: 'Saturday 19 December',
		goal: {
			name: 'Spring gran fondo',
			km: 168,
			date: '2027-04-18',
			label: 'Sunday 18 April',
			priority: 'A',
			taperDays: 14,
			days: 120
		},
		weeks,
		currentWeek: 3,
		phases: [
			{
				id: 'base',
				label: 'Base',
				weeks: '1–8',
				note: 'Aerobic volume, mostly easy, one hard session from week 2.'
			},
			{
				id: 'build',
				label: 'Build',
				weeks: '9–15',
				note: 'Threshold and sweet spot, two hard sessions a week.'
			},
			{ id: 'peak', label: 'Peak', weeks: '16–18', note: 'Goal-specific long rides and VO2 work.' },
			{
				id: 'taper',
				label: 'Taper',
				weeks: '19–20',
				note: 'A goal: 14 days, volume down, intensity kept.'
			}
		],
		form: {
			ctl: 48,
			atl: 61,
			tsb: -13,
			word: 'building fitness',
			asOf: 'today 06:10',
			sports: 'every sport (ride, run)'
		},
		bands: [
			{ id: 'heavy', label: 'Heavy fatigue', from: -45, to: -30 },
			{ id: 'building', label: 'Building fitness', from: -30, to: -10 },
			{ id: 'neutral', label: 'Neutral', from: -10, to: 5 },
			{ id: 'fresh', label: 'Fresh', from: 5, to: 25 }
		],
		session: {
			sport: 'Ride',
			intensity: 'hard',
			minutes: 75,
			tss: 82,
			workout: 'Sweet spot 3 × 12 min',
			steps: [
				{ min: 15, zone: 2, label: 'Warm up' },
				{ min: 12, zone: 4, label: 'Sweet spot' },
				{ min: 5, zone: 1, label: 'Easy' },
				{ min: 12, zone: 4, label: 'Sweet spot' },
				{ min: 5, zone: 1, label: 'Easy' },
				{ min: 12, zone: 4, label: 'Sweet spot' },
				{ min: 14, zone: 2, label: 'Cool down' }
			]
		},
		confidence: 'medium',
		confidenceWhy: 'Ride history is sufficient; run history is limited (4 weeks).',
		rules: [
			{
				id: 'hard-ride',
				text: 'Base week 3 allows one hard ride. Thursday’s was 48 h ago, so Saturday keeps its hard slot.'
			},
			{
				id: 'within-observed-volume',
				text: '75 min is within 110% of your longest ride in the last 30 days (2 h 10 min).'
			},
			{
				id: 'calendar-volume-fits',
				text: 'Requested volume fits the calendar: 420 of 435 available minutes this week.'
			}
		],
		guardrails: [
			{
				id: 'guardrail-yesterday-hard',
				name: 'Yesterday’s load',
				state: 'clear',
				text: 'Friday was a rest day: no load above 1.5 × the planned daily load.'
			},
			{
				id: 'guardrail-high-zone-time',
				name: 'High-zone time, 48 h',
				state: 'clear',
				text: '9 min in Z5–Z7 over 48 h, under the 25 min limit.'
			},
			{
				id: 'spike',
				name: 'Load spike',
				state: 'clear',
				text: 'This week’s load is 6% above the last 4 weeks’ average, under the 30% spike limit.'
			},
			{
				id: 'guardrail-weekly-load-reduction',
				name: 'Weekly load cut',
				state: 'clear',
				text: 'No missed sessions this week, so no reduction applies.'
			},
			{
				id: 'wellness',
				name: 'Wellness check-in',
				state: 'clear',
				text: 'This morning: fatigue 3 of 7, soreness 3 of 7. Below the swap threshold of 6.'
			},
			{
				id: 'guardrail-polarization-unavailable',
				name: 'Polarization',
				state: 'unknown',
				text: 'Needs complete recording coverage and measured zone totals. Wednesday’s run has no zone data.'
			}
		],
		week: [
			{ d: 'Mon', date: 14, sport: null, kind: 'rest', plan: null, done: null },
			{ d: 'Tue', date: 15, sport: 'Ride', kind: 'easy', plan: 60, done: 62, tss: 41 },
			{ d: 'Wed', date: 16, sport: 'Run', kind: 'easy', plan: 45, done: 45, tss: 38 },
			{ d: 'Thu', date: 17, sport: 'Ride', kind: 'hard', plan: 60, done: 58, tss: 71 },
			{ d: 'Fri', date: 18, sport: null, kind: 'rest', plan: null, done: null },
			{
				d: 'Sat',
				date: 19,
				sport: 'Ride',
				kind: 'hard',
				plan: 75,
				done: null,
				tss: 82,
				today: true
			},
			{ d: 'Sun', date: 20, sport: 'Ride', kind: 'easy', plan: 120, done: null, tss: 84 }
		],
		wellness: { sleep: 5, fatigue: 3, stress: 2, soreness: 3, at: 'today 07:02' },
		questions: [
			{ key: 'sleep', label: 'How well did you sleep?', low: 'Very poorly', high: 'Very well' },
			{ key: 'fatigue', label: 'How tired are you?', low: 'Not at all', high: 'Extremely' },
			{ key: 'stress', label: 'How stressed are you?', low: 'Not at all', high: 'Extremely' },
			{ key: 'soreness', label: 'How sore are your muscles?', low: 'Not at all', high: 'Extremely' }
		],
		availability: [
			{ wd: 1, d: 'Mon', min: null, sport: 'Ride' },
			{ wd: 2, d: 'Tue', min: 60, sport: 'Ride' },
			{ wd: 3, d: 'Wed', min: 45, sport: 'Run' },
			{ wd: 4, d: 'Thu', min: 60, sport: 'Ride' },
			{ wd: 5, d: 'Fri', min: null, sport: 'Ride' },
			{ wd: 6, d: 'Sat', min: 90, sport: 'Ride' },
			{ wd: 0, d: 'Sun', min: 180, sport: 'Ride' }
		],
		tiers: [
			{ id: 'low', label: 'Low', max: 360 },
			{ id: 'medium', label: 'Medium', max: 600 },
			{ id: 'high', label: 'High', max: 900 }
		],
		periodizations: [
			{
				id: 'linear',
				label: 'Linear',
				note: 'Volume and intensity rise together, every 4th week easier.'
			},
			{ id: 'block', label: 'Block', note: 'Two to three weeks of one focus, then a step up.' },
			{
				id: 'reverse-linear',
				label: 'Reverse-linear',
				note: 'Intensity first, volume grows toward the goal.'
			},
			{ id: 'polarized', label: 'Polarized', note: 'About 80% easy, 20% hard, little in between.' },
			{
				id: 'pyramidal',
				label: 'Pyramidal',
				note: 'Mostly easy, a moderate threshold share, little very hard.'
			}
		],
		priorities: [
			{ id: 'A', label: 'A', note: 'Biggest goal', taper: 14 },
			{ id: 'B', label: 'B', note: 'Important goal', taper: 7 },
			{ id: 'C', label: 'C', note: 'Training event', taper: 3 }
		],
		setup: {
			tier: 'medium',
			periodization: 'linear',
			weeklyLimit: 420,
			start: '2026-11-30',
			priority: 'A'
		},
		evidence: [
			{
				sport: 'Ride',
				sufficiency: 'sufficient',
				threshold: 'FTP 262 W',
				thresholdFrom: 'ramp test, 2 Nov',
				recent: 380,
				longest: 130
			},
			{
				sport: 'Run',
				sufficiency: 'limited',
				threshold: '4:52 /km',
				thresholdFrom: 'best 30-min effort, 28 Nov',
				recent: 60,
				longest: 50
			}
		],
		audit: [
			{
				date: '19 Dec 06:10',
				kind: 'decision',
				text: 'Saturday’s hard ride kept. Six guardrails checked, five clear, one unknown.'
			},
			{
				date: '17 Dec 19:40',
				kind: 'review',
				text: 'Thursday reviewed: 58 of 60 min, TSS 71 of 68 planned. No change.'
			},
			{
				date: '9 Dec 08:00',
				kind: 'adapt',
				text: 'Monday 7 Dec run confirmed missed. No make-up work; week 2 load cut 8% (guardrail-weekly-load-reduction).'
			},
			{
				date: '30 Nov 09:12',
				kind: 'create',
				text: 'Plan created: 20 weeks, linear, medium tier, 420 min a week limit.'
			}
		],
		ramp: { ftp: 262, date: '2 Nov 2026' }
	};

	// An illustration of how the planner shapes a season. The real preview comes from
	// PreviewPlan; this only mimics its outline so the setup screens can react live.
	C.shape = ({
		weeks = 20,
		limit = 420,
		available = 435,
		tierMax = 600,
		periodization = 'linear',
		taperDays = 14
	}) => {
		const cap = Math.max(30, Math.min(limit, available, tierMax));
		const taperWeeks = taperDays >= 14 ? 2 : 1;
		const build = Math.max(1, weeks - taperWeeks);
		return Array.from({ length: weeks }, (_, i) => {
			const n = i + 1;
			const t = build > 1 ? i / (build - 1) : 1;
			let f;
			if (n > build) f = n === weeks ? (taperDays >= 7 ? 0.36 : 0.55) : 0.6;
			else if (periodization === 'block') f = 0.72 + (0.28 * Math.floor(t * 3.999)) / 3;
			else if (periodization === 'reverse-linear') f = 0.66 + 0.34 * Math.pow(t, 0.7);
			else if (periodization === 'polarized' || periodization === 'pyramidal') f = 0.76 + 0.24 * t;
			else f = 0.7 + 0.3 * t;
			const recovery = n <= build && n % 4 === 0;
			if (recovery) f *= 0.68;
			const hardShare =
				periodization === 'polarized'
					? 0.2
					: periodization === 'pyramidal'
						? 0.25
						: periodization === 'reverse-linear'
							? 0.32 - 0.14 * t
							: 0.08 + 0.2 * t;
			const phase = n > build ? 'taper' : t < 0.42 ? 'base' : t < 0.8 ? 'build' : 'peak';
			return {
				n,
				minutes: Math.round(cap * f),
				hardShare: recovery ? 0.05 : hardShare,
				recovery,
				phase
			};
		});
	};
	C.weeksBetween = (a, b) =>
		Math.max(3, Math.min(52, Math.ceil((Date.parse(b) - Date.parse(a)) / (7 * 864e5))));
	C.hm = (min) =>
		min == null
			? '--'
			: min < 60
				? `${min} min`
				: `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;

	C.list = [
		{
			n: 1,
			file: '1-clear-desk.html',
			name: 'Clear desk',
			line: 'Today’s app, untangled. One order, tabs instead of accordions.'
		},
		{
			n: 2,
			file: '2-season-ribbon.html',
			name: 'Season ribbon',
			line: 'The calendar leads: every week of the season in one strip.'
		},
		{
			n: 3,
			file: '3-morning-letter.html',
			name: 'Morning letter',
			line: 'The coach writes you a note; rules are its footnotes.'
		},
		{
			n: 4,
			file: '4-instrument-panel.html',
			name: 'Instrument panel',
			line: 'Gauges, an annunciator panel for guardrails, faders for time.'
		},
		{
			n: 5,
			file: '5-the-climb.html',
			name: 'The climb',
			line: 'The season is a mountain pass; each week a kilometre stone.'
		},
		{
			n: 6,
			file: '6-signal-box.html',
			name: 'Signal box',
			line: 'The decision as a railway: guardrails are signals that switch the points.'
		}
	];
	// Prev/next strip for each prototype. The host element sets its own colours.
	C.nav = (n, el) => {
		const prev = C.list[n - 2];
		const next = C.list[n];
		el.innerHTML = `<a href="index.html">All six prototypes</a><span>Prototype ${n} of 6 · ${C.list[n - 1].name}</span><span class="pn">${prev ? `<a href="${prev.file}">Previous: ${prev.name}</a>` : ''}${next ? `<a href="${next.file}">Next: ${next.name}</a>` : ''}</span>`;
	};
	window.COACH = C;
})();
