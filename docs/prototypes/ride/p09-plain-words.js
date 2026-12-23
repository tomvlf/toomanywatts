// SPDX-License-Identifier: Apache-2.0
// 9. Plain words: the screen says what to do, in a sentence. No labels to decode, no dials.
// Efforts fill the screen with colour, recovery goes quiet, and it can speak the same words.
(() => {
	let aloud = false;
	let said = '';
	const speak = (text) => {
		if (!aloud || !('speechSynthesis' in window) || text === said) return;
		said = text;
		speechSynthesis.cancel();
		const u = new SpeechSynthesisUtterance(text.replace(/−/g, 'minus '));
		u.lang = 'en-GB';
		speechSynthesis.speak(u);
	};
	const span = (s) =>
		s < 60 ? `${s} seconds` : s % 60 ? F.clock(s) : s === 60 ? '1 minute' : `${s / 60} minutes`;
	const pct = (g) => `${F.one(g).replace('-', '−')}%`;
	/** What the screen says now: do this, for this long, you are here, then that. */
	function words() {
		const { v } = R;
		const x = K.values();
		if (v.kind === 'workout') {
			const [a, b] = R.ask(v.part);
			const easy = v.part.p0 < 0.6 && a === b;
			const after = v.next ? R.ask(v.next) : null;
			const nextText = after
				? `Then ${after[0] === after[1] ? (after[0] < 0.6 * R.ftp ? 'easy' : 'hold') + ' ' + after[0] : `${after[0]} to ${after[1]}`} for ${span(v.next.to - v.next.from)}.`
				: 'Then you are done.';
			if (v.soon && v.next)
				return {
					mood: 'soon',
					one: `Get ready for ${after[0]} watts`,
					two: `in ${Math.max(1, Math.ceil(v.partLeft))}`,
					three: v.next.cad ? `Spin at ${v.next.cad}.` : `For ${span(v.next.to - v.next.from)}.`,
					four: '',
					say: `Next, ${after[0]} watts for ${span(v.next.to - v.next.from)}`
				};
			return {
				mood: easy ? 'easy' : 'work',
				one: easy
					? `Ride easy at ${v.target}`
					: a !== b
						? `${a < b ? 'Build' : 'Wind down'} to ${b}, now ${v.target}`
						: `Hold ${v.target} watts`,
				two: `${x.left} to go`,
				three:
					v.feel === 'under'
						? `You’re at ${v.power}. Push ${-v.off} more.`
						: v.feel === 'over'
							? `You’re at ${v.power}. Ease off ${v.off}.`
							: `You’re at ${v.power}. Just right.`,
				four: nextText,
				say:
					v.feel === 'under'
						? 'Push a little more'
						: v.feel === 'over'
							? 'Ease off a little'
							: `${easy ? 'Ride easy at' : 'Hold'} ${b} watts`
			};
		}
		const nextRoad = v.next
			? v.next.type === 'flat'
				? `flat for ${R.length(v.next)}`
				: v.next.type === 'down'
					? `down for ${R.length(v.next)}`
					: `${pct(v.next.grade)} for ${R.length(v.next)}`
			: '';
		if (v.kind === 'climb')
			return {
				mood: 'work',
				one: `${pct(v.part.grade)} for ${x.part} ${x.partUnit}`,
				two: `${x.left} ${x.leftUnit} to go`,
				three: `You’re at ${v.power} watts, ${x.kmh} km/h.`,
				four: v.next ? `Then ${nextRoad}.` : 'Then the summit.',
				say: `${F.one(v.part.grade)} percent for ${x.part} ${x.partUnit}`
			};
		const up = v.part.type === 'up';
		return {
			mood: up ? 'work' : 'easy',
			one: up ? `Climb ${v.part.name}` : v.part.type === 'down' ? 'Downhill' : 'Flat road',
			two: `${x.part} ${x.partUnit} ${up ? 'to go' : 'more'}`,
			three: `You’re doing ${F.int(v.kmh)} km/h at ${v.power} watts.`,
			four: v.next ? `Then ${nextRoad}.` : 'Then home.',
			say: up
				? `Climb. ${v.part.name}, ${x.part} ${x.partUnit}`
				: v.part.type === 'down'
					? 'Downhill'
					: 'Flat road'
		};
	}
	K.proto({
		id: 'plain-words',
		name: 'Plain words',
		css: `
#app { --font: 'Schibsted Grotesk'; --bg: #fff; --ink: #1a1a1a; --muted: #595959; --go: #1a1a1a; --go-ink: #fff; --r: 0px; --nav: #fff; --nav-on: #1a1a1a; }
.say { --back: #fff; --fore: #1a1a1a; height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto auto; background: var(--back); color: var(--fore); transition: background 0.5s, color 0.5s; }
.say .words { padding: 22px 22px 0; display: grid; grid-template-rows: 2.150fr 0.95fr 1.1fr 0.85fr; min-height: 0; }
.say, .start9 { font-variant-numeric: normal; }
.say p { font-weight: 800; letter-spacing: -0.045em; line-height: 0.98; }
.say .one { font-size: min(17.500vw, 9.800dvh); text-wrap: balance; }
.say .two { font-size: min(15vw, 8.400dvh); }
.say .three { font-size: min(8.600vw, 5dvh); line-height: 1.08; letter-spacing: -0.03em; }
.say .three span { box-decoration-break: clone; -webkit-box-decoration-break: clone; } .say .three.off span { background: var(--fore); color: var(--back); padding: 0.02em 0.16em 0.06em; margin-left: -0.16em; }
.say .three { text-wrap: balance; }
.say .four { font-size: min(6.600vw, 4dvh); line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; }
.say[data-mood='soon'] .one { font-size: min(13.500vw, 8dvh); } .say[data-mood='soon'] .two { font-size: min(44vw, 24dvh); line-height: 0.6; }
.body9 { padding: 0 22px 12px; font-size: 20px; line-height: 1.3; font-weight: 600; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.body9 b { font-size: 34px; font-weight: 800; letter-spacing: -0.03em; }
.body9 button { flex: none; min-height: 48px; padding: 0 18px 0 14px; border-radius: 24px; border: 2px solid; font-size: 17px; font-weight: 650; display: flex; align-items: center; gap: 8px; } .body9 button[aria-pressed='true'] { background: var(--fore); color: var(--back); border-color: var(--fore); }
.verbs { display: flex; border-top: 3px solid; padding-bottom: env(safe-area-inset-bottom); }
.verbs button { flex: 1; min-height: 78px; font-size: 19px; font-weight: 700; letter-spacing: -0.01em; } .verbs button + button { border-left: 3px solid var(--fore); } .verbs button:active { background: rgb(128 128 128 / 0.25); } .verbs .main { flex: 1.4; font-size: 22px; font-weight: 800; background: var(--fore); color: var(--back); }
.verbs button:focus-visible { outline-color: currentColor; outline-offset: -8px; }
@media (min-width: 900px) {
  .say .words { padding: 36px 56px 0; grid-template-rows: 1.1fr 1fr 0.75fr 0.6fr; } .say .one { font-size: min(9.400vw, 19dvh); white-space: nowrap; } .say .two { font-size: min(9.400vw, 19dvh); } .say .three { font-size: min(4.600vw, 9dvh); } .say .three span { box-decoration-break: clone; -webkit-box-decoration-break: clone; } .say .three.off span { background: var(--fore); color: var(--back); padding: 0.02em 0.16em 0.06em; margin-left: -0.16em; }
.say .three { text-wrap: balance; }
.say .four { font-size: min(3vw, 6dvh); }
  .say[data-mood='soon'] .one { font-size: min(7.400vw, 15dvh); } .say[data-mood='soon'] .two { font-size: min(20vw, 38dvh); }
  .body9 { padding: 0 56px 22px; font-size: 26px; } .body9 b { font-size: 48px; } .verbs button { min-height: 88px; font-size: 24px; } .verbs .main { font-size: 28px; }
}
@media (max-height: 480px) { .say .words { padding: 10px 24px 0; grid-template-rows: 1.1fr 1.1fr 0.7fr 0.6fr; } .say .one, .say .two { font-size: 19dvh; white-space: nowrap; } .say .three { font-size: 9dvh; } .say .three span { box-decoration-break: clone; -webkit-box-decoration-break: clone; } .say .three.off span { background: var(--fore); color: var(--back); padding: 0.02em 0.16em 0.06em; margin-left: -0.16em; }
.say .three { text-wrap: balance; }
.say .four { font-size: 7dvh; } .say[data-mood='soon'] .two { font-size: 40dvh; } .say[data-mood='soon'] .one { font-size: 15dvh; } .body9 { padding: 0 24px 6px; font-size: 16px; } .body9 b { font-size: 22px; } .body9 button { min-height: 44px; } .verbs button { min-height: 50px; } }
.start9 { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto auto; }
.start9 .tell { padding: 28px 22px; display: flex; flex-direction: column; justify-content: center; gap: 22px; }
.start9 h1 { font-size: min(15.500vw, 9dvh); line-height: 0.98; font-weight: 800; letter-spacing: -0.045em; text-wrap: balance; }
.start9 .tell p { font-size: min(7vw, 30px); line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; }
.start9 .or { font-size: 21px; line-height: 1.3; font-weight: 600; text-align: left; min-height: 52px; text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 6px; }
.start9 .start { min-height: 96px; background: #c04a10; color: #fff; font-size: 34px; font-weight: 800; letter-spacing: -0.03em; width: 100%; } .start9 .start:active { background: #a33c0a; }
.setup { min-height: 56px; padding: 0 22px; display: flex; align-items: center; gap: 10px; font-size: 17px; }
@media (min-width: 900px) { .start9 .tell { padding: 40px 56px; } .start9 h1 { font-size: min(9.400vw, 19dvh); } .start9 .tell p { font-size: 40px; } .start9 .or { font-size: 28px; } .start9 .ors { display: flex; gap: 48px; } .start9 .start { min-height: 120px; font-size: 48px; } .setup { padding: 0 56px; font-size: 19px; } }
@media (max-height: 480px) { .start9 .tell { padding: 6px 24px; gap: 4px; } .start9 h1 { font-size: 15dvh; } .start9 .tell p { font-size: 18px; } .start9 .ors { display: flex; gap: 24px; } .start9 .or { font-size: 17px; min-height: 44px; } .start9 .start { min-height: 52px; font-size: 22px; } .setup { min-height: 44px; } }
.fin { --panel: #fff; font-variant-numeric: normal; } .f-art { --art: #c04a10; } .fin h1 { font-size: clamp(38px, 5.400vw, 76px); font-weight: 800; letter-spacing: -0.045em; line-height: 0.98; text-wrap: balance; } .fin .go, .fin .quiet { border-radius: 0; }
`,
		start(root) {
			root.innerHTML = `<div class="start9"><div class="tell"><h1>Today is a pyramid.</h1><p>56 minutes. Seven efforts of 2 to 5 minutes, with easy riding between.</p><div class="ors"><button class="or" data-do="begin-climb">Climb Col de Valmerle instead</button><br><button class="or" data-do="begin-outside">Ride Valley loop outside</button></div></div>${K.setupButton()}<button class="start" data-do="begin-workout">Start</button></div>`;
			return {};
		},
		ride(root) {
			said = '';
			const { kind } = R.v;
			const verbs = {
				workout:
					'<button data-do="easier">Easier</button><button class="main" data-do="pause">Pause</button><button data-do="harder">Harder</button><button data-do="skip">Skip</button>',
				climb:
					'<button data-do="gear-down" aria-label="Easier gear">Easier</button><button class="main" data-do="pause">Pause</button><button data-do="gear-up" aria-label="Harder gear">Harder</button>',
				outside: '<button class="main" data-do="pause">Pause</button>'
			}[kind];
			root.innerHTML = `<div class="say"><div class="words"><p class="one"></p><p class="two"></p><p class="three"><span></span></p><p class="four"></p></div><div class="body9"><span>Heart <b data-v="hr"></b></span><span>Cadence <b data-v="cad"></b></span><button data-do="aloud" aria-pressed="${aloud}">${K.icon('sound', 22)}Speak</button></div><div class="verbs">${verbs}</div></div>`;
			const say = K.$('.say', root);
			const line = Object.fromEntries(
				['one', 'two', 'three span', 'four'].map((k) => [k.split(' ')[0], K.$(`.${k}`, root)])
			);
			return {
				do(what) {
					if (what !== 'aloud') return false;
					aloud = !aloud;
					said = '';
					K.$('[data-do="aloud"]', root).setAttribute('aria-pressed', aloud);
					if (aloud) speak(words().say);
					else window.speechSynthesis?.cancel();
					return true;
				},
				tick() {
					const t = words();
					say.dataset.mood = t.mood;
					for (const k of Object.keys(line)) K.set(line[k], t[k]);
					line.three.parentElement.classList.toggle(
						'off',
						t.mood !== 'soon' && (R.v.feel === 'under' || R.v.feel === 'over')
					);
					const [deep] = K.mood();
					const look = {
						work: [deep, '#fff'],
						easy: ['#fff', '#1a1a1a'],
						soon: ['#1a1a1a', '#fff']
					}[t.mood];
					say.style.setProperty('--back', look[0]);
					say.style.setProperty('--fore', look[1]);
					K.fill(root, K.values());
					speak(t.say);
				}
			};
		},
		done: (root) =>
			K.finish(root, {
				zones: K.DEEP,
				steeps: K.ROAD,
				say: (sum, hits, n) =>
					R.ride.kind === 'workout'
						? `You hit ${hits} of ${n} efforts.`
						: `You rode ${F.km(sum.dist)} km and climbed ${sum.up} m.`,
				strip: { fill: () => '#fff', top: 60 }
			})
	});
})();
