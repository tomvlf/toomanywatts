// SPDX-License-Identifier: Apache-2.0
// Flat poster landscapes for prototype 3: one per goal, drawn in code so nothing is downloaded.
window.SCENES = (() => {
	const art = (body) =>
		`<svg viewBox="0 0 390 620" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${body}</svg>`;
	const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
	const c = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
	const r = (x, y, w, h, fill, rx = 0) =>
		`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;
	const pine = (x, y, h, fill) =>
		p(
			`M${x} ${y - h}l${h * 0.2} ${h * 0.4}h${-h * 0.09}l${h * 0.17} ${h * 0.32}h${-h * 0.1}l${h * 0.13} ${h * 0.28}h${-h * 0.62}l${h * 0.13} ${-h * 0.28}h${-h * 0.1}l${h * 0.17} ${-h * 0.32}h${-h * 0.09}z`,
			fill
		);
	const poplar = (x, y, h, fill) =>
		`<ellipse cx="${x}" cy="${y - h / 2}" rx="${h * 0.13}" ry="${h / 2}" fill="${fill}"/>`;
	const row = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
	return {
		'gran-fondo': {
			sky: '#ffd08a',
			fg: '#3a1f0b',
			art: art(
				c(282, 262, 62, '#fff1d0') +
					p('M0 350C60 300 110 330 170 296S300 250 390 318V620H0z', '#f0955c') +
					p('M0 404C80 350 150 402 220 362S340 330 390 372V620H0z', '#c65f45') +
					p('M0 470C70 420 160 462 240 430S350 420 390 440V620H0z', '#8a3b41') +
					p('M0 540C90 490 190 520 270 498S360 500 390 506V620H0z', '#4c2238') +
					p(
						'M236 431C210 446 262 456 250 470S170 486 186 504 300 528 262 560 150 590 140 620H214C226 596 330 570 330 534S214 502 218 490 288 478 284 460 240 446 246 430z',
						'#ffe9c9'
					)
			)
		},
		century: {
			sky: '#8fd0ee',
			fg: '#0c2a3a',
			art: art(
				c(86, 250, 30, '#fff8d6') +
					p('M210 268h70a18 18 0 0 0 0-36 26 26 0 0 0-50-6 22 22 0 0 0-20 42z', '#e6f6fd') +
					r(0, 380, 390, 240, '#f2c744') +
					p('M0 380H390V400H0z', '#5f9a4a') +
					p('M195 392 0 470V620H60z', '#dba92c') +
					p('M195 392 390 470V620H330z', '#dba92c') +
					p('M195 392 0 420V446z', '#8bb84f') +
					p('M195 392 390 420V446z', '#8bb84f') +
					p('M190 392h10L300 620H90z', '#39414b') +
					row(5, (i) =>
						p(
							`M${194 - i} ${408 + i * i * 11}h${2 + i * 2}l${1 + i} ${8 + i * 7}h${-(4 + i * 4)}z`,
							'#fff'
						)
					) +
					row(7, (i) => poplar(18 + i * 22, 394 + (6 - i) * 2, 96 - i * 11, '#2f6b4a')) +
					row(5, (i) => poplar(372 - i * 24, 396 + (4 - i) * 2, 78 - i * 11, '#2f6b4a'))
			)
		},
		'holiday-rides': {
			sky: '#ffb3a1',
			fg: '#4a1420',
			art: art(
				c(195, 330, 70, '#ffe27a') +
					r(0, 350, 390, 140, '#1f8fa8') +
					row(6, (i) => r(195 - 62 + i * 7, 362 + i * 18, 124 - i * 14, 6, '#ffe27a', 3)) +
					p('M0 450C90 430 150 486 250 474S360 440 390 452V620H0z', '#f7dcae') +
					p('M0 520C100 494 210 540 390 512V620H0z', '#7a2c3e') +
					`<g transform="rotate(-12 292 440)">${r(290, 402, 5, 110, '#7a2c3e')}${p('M232 408a60 50 0 0 1 120 0z', '#e8483f')}${p('M272 408a20 50 0 0 1 40 0z', '#fff')}</g>` +
					p('M0 350l40-26 34 14 30-10 26 22z', '#176b80')
			)
		},
		'mountain-stage-5': {
			sky: '#2b5fb0',
			fg: '#ffffff',
			art: art(
				p('M0 420 70 320 120 368 214 214 300 340 340 300 390 366V620H0z', '#6f97cf') +
					p('M214 214 178 273 200 266 214 284 232 262 258 278z', '#fff') +
					p('M70 320 50 349 68 344 82 354 88 337z', '#fff') +
					p('M340 300l-20 20 18-3 14 8 2-9z', '#fff') +
					p('M0 480 96 372 176 452 268 350 390 470V620H0z', '#234a86') +
					p('M0 560 130 456 250 540 330 490 390 530V620H0z', '#142e58') +
					'<path d="M40 620 250 584 96 552 214 524 120 500 176 480 134 462" fill="none" stroke="#ffd34d" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>'
			)
		},
		'half-marathon': {
			sky: '#bfe5d6',
			fg: '#0d3a33',
			art: art(
				c(300, 256, 36, '#fff') +
					row(9, (i) =>
						r(i * 46 - 8, 300 + ((i * 53) % 78), 40, 200, i % 2 ? '#5fb09a' : '#7cc3ae')
					) +
					r(0, 440, 390, 180, '#0f5a52') +
					p('M0 420H390V440H0z', '#f4f1e4') +
					row(4, (i) =>
						p(
							`M${i * 104 - 10} 440a52 60 0 0 1 104 0v52h-12v-50a40 46 0 0 0-80 0v50h-12z`,
							'#f4f1e4'
						)
					) +
					row(8, (i) => r(20 + ((i * 97) % 330), 512 + i * 12, 46, 4, '#2b8478', 2))
			)
		},
		marathon: {
			sky: '#e9e4fb',
			fg: '#24164f',
			art: art(
				c(92, 262, 34, '#fbb13c') +
					row(8, (i) =>
						r(i * 52 - 10, 250 + ((i * 71) % 110), 46, 300, i % 2 ? '#9a8ae0' : '#b8acef')
					) +
					row(6, (i) => r(i * 70 - 14, 360 + ((i * 47) % 60), 60, 200, '#5a45b8')) +
					row(24, (i) =>
						r(4 + (i % 6) * 70 + (i % 3) * 9, 432 + Math.floor(i / 6) * 22, 8, 11, '#fbd48c')
					) +
					p('M150 500h90L390 620H0z', '#2c1c63') +
					r(0, 520, 390, 100, '#2c1c63') +
					p('M188 506h14l60 114H128z', '#efeafd') +
					r(96, 424, 12, 116, '#f0533f') +
					r(282, 424, 12, 116, '#f0533f') +
					r(96, 416, 198, 36, '#f0533f', 4) +
					row(12, (i) => r(108 + i * 14.5, i % 2 ? 434 : 424, 14.5, 10, '#fff'))
			)
		},
		'trail-stage-5': {
			sky: '#d7e6a5',
			fg: '#1d3312',
			art: art(
				p('M0 360 90 270 150 320 240 236 330 316 390 280V620H0z', '#a8c77c') +
					row(9, (i) => pine(16 + i * 46, 424 + ((i * 31) % 26), 90, '#6d9b5a')) +
					r(0, 420, 390, 200, '#6d9b5a') +
					row(7, (i) => pine(-4 + i * 66, 498 + ((i * 29) % 22), 130, '#3c6e43')) +
					r(0, 496, 390, 130, '#3c6e43') +
					p('M0 552C100 520 220 560 390 530V620H0z', '#1b3d2a') +
					pine(34, 588, 190, '#1b3d2a') +
					pine(362, 582, 210, '#1b3d2a') +
					'<path d="M176 620C240 596 150 574 206 548S196 508 226 494" fill="none" stroke="#f3e3b2" stroke-width="9" stroke-linecap="round" stroke-dasharray="1 17"/>'
			)
		},
		fitness: {
			sky: '#ff6f4e',
			fg: '#2d0b05',
			art: art(
				row(
					5,
					(i) =>
						`<ellipse cx="195" cy="520" rx="${330 - i * 48}" ry="${232 - i * 40}" fill="${['#e5512f', '#fff', '#c93f22', '#fff', '#8f2412'][i]}"/>` +
						(i % 2
							? `<ellipse cx="195" cy="520" rx="${326 - i * 48}" ry="${228 - i * 40}" fill="${['', '#e5512f', '', '#c93f22'][i]}"/>`
							: '')
				) +
					r(0, 540, 390, 80, '#5b140a') +
					c(94, 344, 12, '#ffe27a')
			)
		}
	};
})();
