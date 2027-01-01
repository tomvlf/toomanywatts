// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Output, Place } from '../../application/queries/time-machine';
import { bottleWords, climbWords, numbersWords, powerWords } from './answer';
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

it('power: the gap between the two shown numbers', () => {
	const best = (output: number): Output => ({ output, measured: true });
	expect(powerWords(1200, best(262.4), best(240.6), 'watts')).toEqual({
		line: 'Power for 20 min',
		big: '+21 W',
		more: ['262 W, was 241 W']
	});
	expect(powerWords(60, best(400), best(412), 'watts').big).toBe('−12 W');
	expect(powerWords(60, best(400.4), best(399.6), 'watts').big).toBe('As strong');
});

it('power: an estimate unless both days have a best of that time', () => {
	const best: Output = { output: 262, measured: true };
	const read: Output = { output: 241, measured: false };
	expect(powerWords(1500, best, read, 'watts').more).toEqual(['262 W, was 241 W, estimate']);
	expect(powerWords(1500, read, best, 'watts').more).toEqual(['241 W, was 262 W, estimate']);
});

it('pace: seconds per kilometre, where less is faster', () => {
	const at = (pace: number): Output => ({ output: 1000 / pace, measured: true });
	expect(powerWords(300, at(290), at(298), 'pace')).toEqual({
		line: 'Pace for 5 min',
		big: '8 s/km faster',
		more: ['4:50 /km, was 4:58 /km']
	});
	expect(powerWords(300, at(298), at(290), 'pace').big).toBe('8 s/km slower');
	expect(powerWords(300, at(290), at(365), 'pace').big).toBe('1:15/km faster');
	expect(powerWords(300, at(290.2), at(289.9), 'pace').big).toBe('As fast');
});

it('swim pace: seconds per 100 metres, where less is faster', () => {
	const at = (pace: number): Output => ({ output: 100 / pace, measured: true });
	expect(powerWords(1200, at(125), at(132), 'pace', 100)).toEqual({
		line: 'Pace for 20 min',
		big: '7 s/100 m faster',
		more: ['2:05 /100 m, was 2:12 /100 m']
	});
});

it('power: `--` for a day that is not known', () => {
	const best: Output = { output: 262, measured: true };
	expect(powerWords(1200, best, null, 'watts')).toMatchObject({
		big: '--',
		more: ['262 W, was --']
	});
	expect(powerWords(1200, null, null, 'watts')).toMatchObject({ big: '--', more: [] });
});

it('bottles: compares the rounded fitness and shows both lines under it', () => {
	expect(
		bottleWords({ fitness: 50.4, form: -8.2 }, { fitness: 28.1, form: -1.4 }, 'a year ago')
	).toEqual({
		line: 'Today or a year ago',
		big: 'Fitter now',
		more: ['Fitness 50, was 28', 'Form −8, was −1']
	});
	expect(bottleWords({ fitness: 28, form: 0 }, { fitness: 50, form: 0 }, 'a year ago').big).toBe(
		'Fitter then'
	);
	expect(
		bottleWords({ fitness: 50.2, form: 0 }, { fitness: 50.4, form: 0 }, 'a year ago').big
	).toBe('As fit');
});

it('bottles: `--` when either fitness is missing', () => {
	expect(bottleWords(null, { fitness: 28, form: 0 }, 'a year ago').big).toBe('--');
	expect(
		bottleWords({ fitness: null, form: null }, { fitness: 28, form: 0 }, 'a year ago').big
	).toBe('--');
	expect(
		bottleWords({ fitness: 50, form: null }, { fitness: 28, form: 0 }, 'a year ago').more
	).toEqual(['Fitness 50, was 28', 'Form --, was 0']);
});
