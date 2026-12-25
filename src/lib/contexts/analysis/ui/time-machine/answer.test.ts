// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Hold, Place } from '../../application/queries/time-machine';
import {
	bottleWords,
	climbWords,
	longWords,
	numbersWords
} from './answer';
import type { Row } from './words';

const row = (won: Row['won'], both = true): Row => ({
	name: 'FTP',
	now: both ? '260' : '--',
	then: both ? '250' : '--',
	won,
	both,
	by: 0
});

const ventoux: Place = {
	id: 'ventoux',
	name: 'Mont Ventoux',
	metres: 21000,
	up: 1569
};

it('numbers: counts only the rows both days have a value for', () => {
	const rows = [row('now'), row('now'), row('now'), row('now'), row('now'), row('then')];
	expect(numbersWords(rows, 'a year ago')).toEqual({
		line: 'Today or a year ago',
		big: 'Stronger now',
		more: ['5 of 6 numbers better']
	});
});

it('numbers: no comparable rows and a tie show no count', () => {
	expect(numbersWords([row(null, false), row(null, false)], 'a year ago').big).toBe('--');
	expect(numbersWords([row(null, false)], 'a year ago').more).toEqual([]);
	expect(numbersWords([row('now'), row('then')], 'a year ago')).toEqual({
		line: 'Today or a year ago',
		big: 'As strong',
		more: []
	});
	expect(numbersWords([row('then')], '4 Feb 2026').big).toBe('Stronger then');
});

it('climbs: the gap in whole seconds, faster or slower', () => {
	// Today 3600 s against then 7288 s: today is 1:01:28 faster.
	expect(climbWords(ventoux, 3600, 7288, false)).toMatchObject({
		line: 'Mont Ventoux',
		big: '1:01:28 faster',
		more: ['21 km, 1569 m up, estimate']
	});
	expect(climbWords(ventoux, 7288, 3600, false).big).toBe('1:01:28 slower');
	expect(climbWords(ventoux, 3600, 3600, false).big).toBe('As fast');
	expect(climbWords(ventoux, 3600.4, 3600.2, false).big).toBe('As fast');
});

it('climbs: `--` when either time is missing, and today’s weight on the line under it', () => {
	expect(climbWords(ventoux, null, 3600, false)).toMatchObject({ big: '--' });
	expect(climbWords(ventoux, 3600, null, false)).toMatchObject({ big: '--' });
	expect(climbWords(ventoux, 3600, 7200, true).more).toEqual([
		'21 km, 1569 m up, estimate, with today’s weight'
	]);
	expect(climbWords({ ...ventoux, up: null }, 3600, 7200, false).more).toEqual(['Estimate']);
});

it('how long: a gap in words, or as long when the shown texts agree', () => {
	const about = (seconds: number): Hold => ({ kind: 'about', seconds });
	expect(longWords('265 W', 'Hard', about(1500), about(300), 'a year ago')).toMatchObject({
		line: '265 W, hard',
		big: '20 min longer',
		more: ['Than a year ago, estimate']
	});
	expect(longWords('265 W', 'Hard', about(300), about(1500), 'a year ago').big).toBe(
		'20 min shorter'
	);
	expect(longWords('265 W', 'Hard', about(300), about(300), 'a year ago').big).toBe('As long');
	// Two different holds whose shown texts agree still read "As long".
	expect(
		longWords('265 W', 'Hard', about(299.6), about(300.4), 'a year ago').big
	).toBe('As long');
	expect(longWords('265 W', 'Hard', about(300), null, 'a year ago').big).toBe('--');
});

it('how long: an end only known as under or over gives longer now or then', () => {
	const under: Hold = { kind: 'under', seconds: 5 };
	const over: Hold = { kind: 'over', seconds: 14400 };
	const about = (seconds: number): Hold => ({ kind: 'about', seconds });
	expect(longWords('265 W', 'Hard', under, about(300), 'a year ago').big).toBe('Longer then');
	expect(longWords('265 W', 'Hard', over, about(300), 'a year ago').big).toBe('Longer now');
	expect(longWords('265 W', 'Hard', under, over, 'a year ago').big).toBe('Longer then');
});

it('bottles: compares the rounded fitness and shows both lines under it', () => {
	expect(
		bottleWords(
			{ fitness: 50.4, form: -8.2 },
			{ fitness: 28.1, form: -1.4 },
			'a year ago'
		)
	).toEqual({
		line: 'Today or a year ago',
		big: 'Fitter now',
		more: ['Fitness 50, was 28', 'Form −8, was −1']
	});
	expect(
		bottleWords({ fitness: 28, form: 0 }, { fitness: 50, form: 0 }, 'a year ago').big
	).toBe('Fitter then');
	expect(
		bottleWords({ fitness: 50.2, form: 0 }, { fitness: 50.4, form: 0 }, 'a year ago').big
	).toBe('As fit');
});

it('bottles: `--` when either fitness is missing', () => {
	expect(bottleWords(null, { fitness: 28, form: 0 }, 'a year ago').big).toBe('--');
	expect(bottleWords({ fitness: null, form: null }, { fitness: 28, form: 0 }, 'a year ago').big).toBe(
		'--'
	);
	expect(bottleWords({ fitness: 50, form: null }, { fitness: 28, form: 0 }, 'a year ago').more).toEqual([
		'Fitness 50, was 28',
		'Form --, was 0'
	]);
});
