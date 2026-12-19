// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { flattenSwf } from './swf';
import { zwoToSwf } from './zwo-swf';

const zwo = (blocks: string, sport = 'bike') => `<workout_file>
	<author>test</author>
	<name>Sweet spot 4x8</name>
	<description>Four eight-minute sweet spot efforts.</description>
	<sportType>${sport}</sportType>
	<tags><tag name="sweetspot"/></tags>
	<workout>${blocks}</workout>
</workout_file>`;

const sweetSpot = zwo(`
	<Warmup Duration="600" PowerLow="0.45" PowerHigh="0.75" pace="0"/>
	<IntervalsT Repeat="4" OnDuration="480" OffDuration="240" OnPower="0.9" OffPower="0.55" pace="0">
		<textevent timeoffset="0" message="Settle in"/>
	</IntervalsT>
	<SteadyState Duration="300" Power="0.6" pace="0"/>
	<Cooldown Duration="600" PowerLow="0.65" PowerHigh="0.4" pace="0"/>`);

describe('zwoToSwf', () => {
	it('maps warmup, intervals and cooldown to SWF sections', () => {
		const result = zwoToSwf(sweetSpot);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const { workout, tags } = result.value;
		expect(workout).toMatchObject({ title: 'Sweet spot 4x8', sport: 'cycling', version: '0.4.0' });
		expect(tags).toEqual(['sweetspot']);
		expect(workout.content.map((item) => item.type === 'section' && item.phase)).toEqual([
			'warmup',
			'main',
			'cooldown'
		]);
		const flat = flattenSwf(workout);
		expect(flat.ok && flat.value).toHaveLength(1 + 8 + 1 + 1);
		expect(flat.ok && flat.value[1]).toMatchObject({
			phase: 'main',
			effort: 'work',
			seconds: 480,
			intensity: { type: 'constant', quantity: 'power', value: { percent: 90, of: 'ftp' } }
		});
		expect(flat.ok && flat.value[2].effort).toBe('rest');
	});

	it('keeps the cooldown ramp direction from PowerLow to PowerHigh', () => {
		const result = zwoToSwf(sweetSpot);
		const cooldown = result.ok && result.value.workout.content.at(-1);
		expect(cooldown).toMatchObject({
			phase: 'cooldown',
			content: [{ intensity: { type: 'ramp', start: { percent: 65 }, end: { percent: 40 } } }]
		});
	});

	it('keeps free ride time with an unknown target instead of inventing one', () => {
		const result = zwoToSwf(zwo('<FreeRide Duration="900"/>'));
		const flat = result.ok ? flattenSwf(result.value.workout) : result;
		expect(flat.ok && flat.value[0]).toMatchObject({ seconds: 900, intensity: null });
	});

	it('maps a power range steady state to an SWF range', () => {
		const result = zwoToSwf(zwo('<SteadyState Duration="1200" PowerLow="0.88" PowerHigh="0.93"/>'));
		const flat = result.ok ? flattenSwf(result.value.workout) : result;
		expect(flat.ok && flat.value[0].intensity).toEqual({
			type: 'range',
			quantity: 'power',
			min: { percent: 88, of: 'ftp' },
			max: { percent: 93, of: 'ftp' }
		});
	});

	it('preserves explicit cadence on work and rest interval steps', () => {
		const result = zwoToSwf(
			zwo(
				'<IntervalsT Repeat="2" OnDuration="60" OffDuration="30" OnPower="1.0" OffPower="0.55" Cadence="105" CadenceResting="80"/>'
			)
		);
		const flat = result.ok ? flattenSwf(result.value.workout) : result;
		expect(flat.ok && flat.value).toMatchObject([
			{ effort: 'work', seconds: 60, cadence: 105 },
			{ effort: 'rest', seconds: 30, cadence: 80 },
			{ effort: 'work', seconds: 60, cadence: 105 },
			{ effort: 'rest', seconds: 30, cadence: 80 }
		]);
	});

	it.each([
		['malformed XML', '<workout_file><name>x</name'],
		['a run workout', zwo('<SteadyState Duration="60" Power="0.8"/>', 'run')],
		['a run pace zone', zwo('<SteadyState Duration="60" Power="0.8" pace="2"/>')],
		['an unknown block', zwo('<Unknown Duration="60"/>')],
		['a zero duration', zwo('<SteadyState Duration="0" Power="0.8"/>')],
		['a missing power', zwo('<SteadyState Duration="60"/>')],
		[
			'an invalid repeat',
			zwo('<IntervalsT Repeat="0" OnDuration="60" OffDuration="60" OnPower="1" OffPower="0.5"/>')
		],
		['an entity declaration', `<!DOCTYPE x [<!ENTITY a "b">]>${sweetSpot}`],
		['an empty workout', zwo('')]
	])('rejects %s with err', (_label, xml) => {
		expect(zwoToSwf(xml).ok).toBe(false);
	});
});
