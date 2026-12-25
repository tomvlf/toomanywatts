// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { CLIMB_DEFAULTS, detectClimbs, MAX_PROFILE_SAMPLES, type Climb } from './climbs';
import type { Result } from '$lib/shared-kernel/types';
import { rampElevation, trackAlongLatitude } from './__fixtures__/tracks';

/** Assert the detection succeeded, then hand back its climbs. */
const climbsOf = (result: Result<Climb[]>): Climb[] => {
	expect(result.ok).toBe(true);
	return result.ok ? result.value : [];
};

const steadyClimb = (climbM: number, gradePercent: number, leadInM = 300) =>
	trackAlongLatitude({
		spacingM: 10,
		count: (climbM + leadInM * 2 + 300) / 10 + 1,
		elevation: rampElevation({ leadInM, climbM, gradePercent, startElevation: 100 })
	});

describe('detectClimbs', () => {
	it('detects one steady six percent climb with its position and statistics', () => {
		const climbs = climbsOf(detectClimbs(steadyClimb(5000, 6)));
		expect(climbs).toHaveLength(1);
		const climb = climbs[0];
		// The flat lead-in and run-out are trimmed away; smoothing softens each ramp end
		// by about its own window, so the climb sits slightly inside the 300..5300 m ramp.
		expect(climb.startM).toBeGreaterThanOrEqual(280);
		expect(climb.startM).toBeLessThanOrEqual(350);
		expect(climb.endM).toBeGreaterThanOrEqual(5240);
		expect(climb.endM).toBeLessThanOrEqual(5330);
		expect(climb.lengthM).toBeGreaterThan(4900);
		expect(climb.lengthM).toBeLessThan(5050);
		expect(climb.net).toBeGreaterThan(294);
		expect(climb.net).toBeLessThan(303);
		expect(climb.avgGrade).toBeGreaterThan(5.8);
		expect(climb.avgGrade).toBeLessThan(6.2);
		expect(climb.fiets).toBeCloseTo(1.78, 1);
		// 4940 m at 6% scores just under 32000, one step below Cat 2.
		expect(climb.category).toBe('Cat 3');
		// A steady grade makes every window equally steep; only the grade is stable, so
		// only that is asserted here, and positions are covered by the growing-grade climb.
		expect(climb.steepest100?.grade).toBeGreaterThan(5.8);
		expect(climb.steepest100?.grade).toBeLessThan(6.2);
		expect(climb.steepest500).not.toBeNull();
		expect(climb.steepest1000).not.toBeNull();
		// Indexes refer back to the original fixes, close to the ramp's own bounds.
		expect(climb.start).toBeGreaterThanOrEqual(25);
		expect(climb.start).toBeLessThanOrEqual(40);
		expect(climb.end).toBeGreaterThanOrEqual(515);
		expect(climb.end).toBeLessThanOrEqual(540);
	});

	it('places the steepest window where the steep part of the climb sits', () => {
		// One kilometre whose grade grows linearly from 0% to 12%: the steepest window is
		// uniquely near the top, so its position is not a tie. Trimming starts the climb
		// where the grade first holds the 2% tail threshold, partway up the ramp.
		const climbs = climbsOf(
			detectClimbs(
				trackAlongLatitude({
					spacingM: 10,
					count: 191,
					elevation: (d) => (d <= 300 ? 50 : d <= 1300 ? 50 + 0.00006 * (d - 300) ** 2 : 110)
				})
			)
		);
		expect(climbs).toHaveLength(1);
		const climb = climbs[0];
		// The kept climb rises about 56 m over about 810 m, averaging near 7%.
		expect(climb.net).toBeGreaterThan(54);
		expect(climb.net).toBeLessThan(58);
		expect(climb.avgGrade).toBeGreaterThan(6.5);
		expect(climb.avgGrade).toBeLessThan(7.5);
		// The steepest 100 m reach about 11% in the closing stretch, before the top.
		expect(climb.steepest100?.grade).toBeGreaterThan(10.5);
		expect(climb.steepest100?.grade).toBeLessThan(11.5);
		expect(climb.steepest100?.startM).toBeGreaterThan(600);
		expect(climb.steepest100?.startM).toBeLessThan(750);
		expect(climb.steepest1000).toBeNull();
	});

	it('rejects rises below the length, gain and grade floors', () => {
		// 150 m at 25%: enough gain and grade, too short.
		expect(climbsOf(detectClimbs(steadyClimb(150, 25)))).toHaveLength(0);
		// 400 m at 4%: 16 m of gain is far below the 30 m floor.
		expect(climbsOf(detectClimbs(steadyClimb(400, 4)))).toHaveLength(0);
		// 3000 m at 2.5%: enough gain and length, below the 3% grade floor.
		expect(climbsOf(detectClimbs(steadyClimb(3000, 2.5)))).toHaveLength(0);
	});

	it('marks a climb just under the gain floor as faint, and one above it as not', () => {
		// 27 m and 36 m at 6%: altitude noise of a few metres separates two rides like this.
		expect(climbsOf(detectClimbs(steadyClimb(450, 6)))).toMatchObject([{ faint: true }]);
		expect(climbsOf(detectClimbs(steadyClimb(600, 6)))).toMatchObject([{ faint: false }]);
	});

	it('finds the hill inside a long false flat that is too gentle as a whole', () => {
		// 4 km at 0.8%, 1.2 km at 6.5%, 1 km at 0.5%: one rising leg of 1.9%.
		const climbs = climbsOf(
			detectClimbs(
				trackAlongLatitude({
					spacingM: 10,
					count: 621,
					elevation: (d) =>
						d <= 4000 ? d * 0.008 : d <= 5200 ? 32 + (d - 4000) * 0.065 : 110 + (d - 5200) * 0.005
				})
			)
		);
		expect(climbs).toHaveLength(1);
		expect(climbs[0].startM).toBeGreaterThan(3900);
		expect(climbs[0].endM).toBeLessThan(5300);
		expect(climbs[0].net).toBeGreaterThan(74);
		expect(climbs[0].faint).toBe(false);
	});

	it('reads on past a pause or short dropout inside a climb, keeping its indexes', () => {
		const ride = steadyClimb(1000, 6);
		const paused = [...ride.slice(0, 80), null, null, ...ride.slice(80)];
		const [whole] = climbsOf(detectClimbs(ride));
		const climbs = climbsOf(detectClimbs(paused));
		expect(climbs).toHaveLength(1);
		expect(climbs[0]).toMatchObject({ start: whole.start, end: whole.end + 2, net: whole.net });
		// Missing altitude on a few fixes is the same: skipped, not filled in.
		const silent = ride.map((point, i) =>
			i > 80 && i < 84 ? { ...point, elevation: null } : point
		);
		expect(climbsOf(detectClimbs(silent))).toHaveLength(1);
		// 70 m without a fix is too wide to vouch for: the climb is split.
		const lost = [...ride.slice(0, 80), null, ...ride.slice(86)];
		expect(climbsOf(detectClimbs(lost))).toHaveLength(2);
	});

	it('takes no climb from an altimeter reset during a stop', () => {
		// A stuck altimeter jumps 78 m within one 10 m step, on a road that is flat throughout.
		const flat = (stopMs: number) =>
			trackAlongLatitude({ spacingM: 10, count: 201, elevation: (d) => (d < 1000 ? 8 : 86) }).map(
				(point, i) => ({ ...point, at: i * 2_000 + (i < 100 ? 0 : stopMs) })
			);
		expect(climbsOf(detectClimbs(flat(206_000)))).toHaveLength(0);
		// The same with the fix lost during the stop.
		const lost = flat(206_000);
		expect(climbsOf(detectClimbs([...lost.slice(0, 100), null, ...lost.slice(100)]))).toEqual([]);
	});

	it('keeps a climb whole over a stop with ordinary altitude drift', () => {
		const stopped = steadyClimb(1000, 6).map((point, i) => ({
			...point,
			elevation: (point.elevation ?? 0) + (i < 80 ? 0 : 11),
			at: i * 2_000 + (i < 80 ? 0 : 600_000)
		}));
		expect(climbsOf(detectClimbs(stopped))).toHaveLength(1);
	});

	it('merges two climbs separated by a small dip and keeps a deep descent apart', () => {
		const smallDip = trackAlongLatitude({
			spacingM: 10,
			count: 431,
			elevation: (d) => {
				if (d <= 2000) return 100 + d * 0.06; // 2000 m at 6%
				if (d <= 2300) return 220 - (d - 2000) * 0.05; // 300 m dip: 15 m
				return 205 + (d - 2300) * 0.06; // another 2000 m at 6%
			}
		});
		expect(climbsOf(detectClimbs(smallDip))).toHaveLength(1);
		const deepDip = trackAlongLatitude({
			spacingM: 10,
			count: 501,
			elevation: (d) => {
				if (d <= 2000) return 100 + d * 0.06;
				if (d <= 2500) return 220 - (d - 2000) * 0.2; // 500 m descent: 100 m
				return 120 + (d - 2500) * 0.06;
			}
		});
		expect(climbsOf(detectClimbs(deepDip))).toHaveLength(2);
	});

	it('ignores GPS ripple smaller than the hysteresis tolerance inside a climb', () => {
		const climbs = climbsOf(
			detectClimbs(
				trackAlongLatitude({
					spacingM: 10,
					count: 561,
					elevation: (d) =>
						d <= 300 || d >= 5300 ? 100 : 100 + (d - 300) * 0.06 + (d % 20 === 0 ? 0.5 : -0.5)
				})
			)
		);
		expect(climbs).toHaveLength(1);
		expect(climbs[0].net).toBeGreaterThan(292);
		expect(climbs[0].net).toBeLessThan(308);
	});

	it('never invents climbs across gaps, missing altitude or absent elevation', () => {
		const left = trackAlongLatitude({
			spacingM: 10,
			count: 131,
			elevation: rampElevation({ leadInM: 300, climbM: 1000, gradePercent: 6, startElevation: 100 })
		});
		const right = trackAlongLatitude({
			spacingM: 10,
			count: 131,
			lat: 1,
			elevation: rampElevation({ leadInM: 300, climbM: 1000, gradePercent: 6, startElevation: 260 })
		});
		// A GPS gap splits the profile; each half is still its own climb.
		expect(climbsOf(detectClimbs([...left, null, ...right]))).toHaveLength(2);
		// So does a missing altitude before a jump too wide to read on past.
		const dropped = [...left.slice(0, -1), { ...left[130], elevation: null }, ...right];
		expect(dropped).toHaveLength(262);
		expect(climbsOf(detectClimbs(dropped))).toHaveLength(2);
		// Without any altitude there is nothing to climb, and that is not an error.
		const noAltitude = trackAlongLatitude({ spacingM: 10, count: 101, elevation: () => null });
		expect(detectClimbs(noAltitude)).toEqual({ ok: true, value: [] });
		// Stationary fixes repeat a place; they add no distance and no climb.
		const stationary = [
			{ lat: 0, lng: 0, elevation: 0 },
			{ lat: 0, lng: 0, elevation: 50 },
			{ lat: 0, lng: 0, elevation: 100 }
		];
		expect(climbsOf(detectClimbs(stationary))).toHaveLength(0);
	});

	it('detects the climb that follows an opening descent', () => {
		const climbs = climbsOf(
			detectClimbs(
				trackAlongLatitude({
					spacingM: 10,
					count: 181,
					// Flat 100 m, down 20 m over 400 m, then 1000 m back up at 6%, flat again.
					elevation: (d) =>
						d <= 100
							? 100
							: d <= 500
								? 100 - (d - 100) * 0.05
								: d <= 1500
									? 80 + (d - 500) * 0.06
									: 140
				})
			)
		);
		expect(climbs).toHaveLength(1);
		expect(climbs[0].net).toBeGreaterThan(50);
		expect(climbs[0].net).toBeLessThan(62);
	});

	it('refuses one uninterrupted span longer than the analysis ceiling', () => {
		const found = detectClimbs(
			trackAlongLatitude({
				spacingM: 10,
				count: MAX_PROFILE_SAMPLES + 2,
				elevation: rampElevation({ leadInM: 300, climbM: 2_000_000, gradePercent: 6 })
			})
		);
		expect(found).toEqual({ ok: false, error: 'This track span is too long to analyze.' });
	}, 10_000);

	it('exposes the science-based defaults of the ported pipeline', () => {
		expect(CLIMB_DEFAULTS).toEqual({
			step: 10,
			smoothM: 60,
			tol: 10,
			minGain: 30,
			minLength: 300,
			minGrade: 3,
			mergeRatio: 0.2,
			tailGrade: 2,
			trimM: 2,
			maxGapM: 50,
			resetStopMs: 60_000,
			resetStepM: 15,
			resetGrade: 30,
			faintShare: 0.65
		});
	});
});
