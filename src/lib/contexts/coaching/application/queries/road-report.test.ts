// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { AppliedRule, AuditEntry } from '../../domain/model';
import { ROAD_CHECKS, roadReport } from './road-report';

const rule = (id: string): AppliedRule => ({ id, explanation: `${id} explained` });

const plan = { polarizationTargets: { z1z2Percent: 80, z4plusPercent: 10 } };

const adapted = (at: number, applied: string[], unavailable: string[] = []): AuditEntry => ({
	kind: 'plan-adapted',
	id: `audit-${at}`,
	planId: 'plan-1',
	at,
	explanation: 'Reviewed.',
	confidence: 'medium',
	appliedRules: applied.map(rule),
	unavailableRules: unavailable.map(rule),
	fromRevision: 1,
	toRevision: 1,
	missedSessionIds: [],
	changedSessionIds: []
});

it('claims nothing before the first guardrail run', () => {
	const created: AuditEntry = {
		kind: 'plan-generated',
		id: 'created',
		planId: 'plan-1',
		at: 1,
		explanation: 'Created.',
		confidence: 'low',
		appliedRules: []
	};
	expect(roadReport(plan, [created])).toEqual({ checkedAt: null, checks: [] });
});

it('reports every check from the newest run: fired, unavailable, otherwise clear', () => {
	const report = roadReport(plan, [
		adapted(10, ['guardrail-soreness']),
		adapted(
			20,
			['guardrail-training-monotony', 'training-strain', 'ramp-rate'],
			['guardrail-polarization-unavailable', 'guardrail-hooper-unavailable']
		)
	]);
	expect(report.checkedAt).toBe(20);
	expect(report.checks.map((check) => [check.id, check.state])).toEqual([
		['yesterday', 'clear'],
		['today', 'clear'],
		['high-zone', 'clear'],
		['polarization', 'unavailable'],
		['spike', 'clear'],
		['monotony', 'fired'],
		['soreness', 'clear'],
		['hooper', 'unavailable'],
		['hrv', 'clear'],
		['session-rpe', 'clear'],
		['strain', 'info']
	]);
	expect(report.checks.find((check) => check.id === 'monotony')?.rule).toEqual(
		rule('guardrail-training-monotony')
	);
	expect(report.checks[0]!.rule).toBeNull();
});

it('prefers fired over unavailable when a check has both', () => {
	const report = roadReport(plan, [
		adapted(5, ['guardrail-yesterday-hard'], ['guardrail-yesterday-hard-unavailable'])
	]);
	expect(report.checks[0]!.state).toBe('fired');
});

it('ignores writes that run no guardrails', () => {
	const report = roadReport(plan, [
		adapted(10, ['guardrail-high-zone-time']),
		adapted(30, ['evidence-refreshed']),
		adapted(40, ['plan-replanned', 'replan-start']),
		adapted(50, ['ai-revision']),
		adapted(60, ['match-undone']),
		adapted(70, ['athlete-undo'])
	]);
	expect(report.checkedAt).toBe(10);
	expect(report.checks.find((check) => check.id === 'high-zone')!.state).toBe('fired');
});

it('leaves the zone mix out for a plan without zone targets instead of calling it clear', () => {
	const report = roadReport({ polarizationTargets: null }, [adapted(10, [])]);
	expect(report.checks).toHaveLength(9);
	expect(report.checks.map((check) => check.id)).not.toContain('polarization');
});

it('lists ten checks with distinct ids', () => {
	expect(new Set(ROAD_CHECKS.map((check) => check.id)).size).toBe(10);
});
