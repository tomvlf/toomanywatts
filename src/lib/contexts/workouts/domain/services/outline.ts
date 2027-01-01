// SPDX-License-Identifier: Apache-2.0
// Parse an outline string ("540@50~75 3(720@90 180@55) 360@55~45") into drawable blocks.
import type { SportId } from '$lib/shared-kernel/sports';
import { swimSport } from './distance';
import { zoneFloors, zoneOfPercent, type Zone } from './profile';

/** One drawable block of an outline. */
export type OutlineBlock = Readonly<{
	/** Start offset in seconds from the beginning of the workout. */
	start: number;
	/** Duration in seconds. */
	seconds: number;
	/** % of threshold at the start. */
	from: number;
	/** % of threshold at the end. */
	to: number;
	/** Zone of the harder end. */
	zone: Zone | null;
}>;

/** One step, read from the text. */
type ParsedStep = Readonly<{
	/** How long, in seconds. */
	seconds: number;
	/** % of threshold at the start. */
	from: number;
	/** % of threshold at the end. */
	to: number;
}>;

/** A step, or a group that repeats. */
type ParsedNode = ParsedStep | Readonly<{ count: number; children: ParsedNode[] }>;

/** Whether this is a repeated group. */
const isSet = (node: ParsedNode): node is { count: number; children: ParsedNode[] } =>
	'count' in node;

/** Parse one step token like "540@50~75" or "720@90". */
function parseStep(token: string): ParsedStep | null {
	const match = /^(\d+)@([\d.]+)(?:~([\d.]+))?$/.exec(token);
	if (!match) return null;
	const seconds = Number(match[1]);
	const from = Number(match[2]);
	const to = match[3] !== undefined ? Number(match[3]) : from;
	if (!Number.isFinite(seconds) || seconds <= 0) return null;
	if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
	return { seconds, from, to };
}

/** Parse a full outline string into a tree of steps and folded sets. */
function parseOutline(outline: string): ParsedNode[] | null {
	const nodes: ParsedNode[] = [];
	let i = 0;
	while (i < outline.length) {
		// Skip separators.
		while (i < outline.length && (outline[i] === ' ' || outline[i] === '\t')) i++;
		if (i >= outline.length) break;

		// Check for a folded set: "3(...)"
		const setMatch = /^(\d+)\(/.exec(outline.slice(i));
		if (setMatch) {
			const count = Number(setMatch[1]);
			if (!Number.isInteger(count) || count < 1 || count > 100) return null;
			let depth = 1;
			let j = i + setMatch[0].length;
			const start = j;
			for (; depth > 0 && j < outline.length; j++) {
				if (outline[j] === '(') depth++;
				else if (outline[j] === ')') depth--;
			}
			if (depth !== 0) return null;
			const inner = outline.slice(start, j - 1);
			const children = parseOutline(inner);
			if (!children) return null;
			nodes.push({ count, children });
			i = j;
			continue;
		}

		// Otherwise a step token.
		const stepMatch = /^(\d+@[\d.]+(?:~[\d.]+)?)/.exec(outline.slice(i));
		if (!stepMatch) return null;
		const step = parseStep(stepMatch[1]);
		if (!step) return null;
		nodes.push(step);
		i += stepMatch[0].length;
	}
	return nodes;
}

/** Flatten a parsed tree into a list of steps in riding order. */
function flattenNodes(nodes: readonly ParsedNode[]): ParsedStep[] {
	const out: ParsedStep[] = [];
	for (const node of nodes) {
		if (isSet(node)) {
			for (let i = 0; i < node.count; i++) out.push(...flattenNodes(node.children));
		} else {
			out.push(node as ParsedStep);
		}
	}
	return out;
}

/**
 * Parse an outline string into drawable blocks. A malformed outline gives no blocks
 * instead of an exception. Zones follow profile.ts floors for the sport.
 */
export function outlineBlocks(outline: string, sport: SportId): readonly OutlineBlock[] {
	const nodes = parseOutline(outline);
	if (!nodes) return [];
	const steps = flattenNodes(nodes);
	if (!steps.length) return [];

	/** Nobody set zones for the strokes of a swim or the watts of a rower. */
	const plain = swimSport(sport) || sport === 'row';
	const floors = zoneFloors(sport === 'ride' ? 'watts' : 'pace');
	const total = steps.reduce((sum, s) => sum + s.seconds, 0);
	if (total <= 0) return [];

	const blocks: OutlineBlock[] = [];
	let start = 0;
	for (const step of steps) {
		const harder = Math.max(step.from, step.to);
		const zone = plain ? null : zoneOfPercent(harder, floors);
		if (plain || zone !== null) {
			blocks.push({
				start,
				seconds: step.seconds,
				from: step.from,
				to: step.to,
				zone
			});
		}
		start += step.seconds;
	}
	return blocks;
}

/** Build an outline string from native workout steps. Returns null if any step lacks a relative target. */
export function outlineOfSteps(
	steps: readonly { minutes: number; percent?: number; target?: unknown }[]
): string | null {
	if (!steps.length) return null;
	const flat: [number, number, number][] = [];
	for (const step of steps) {
		if (step.percent === undefined || step.target !== undefined) return null;
		if (!Number.isFinite(step.percent) || step.percent <= 0) return null;
		if (!Number.isFinite(step.minutes) || step.minutes <= 0) return null;
		const seconds = Math.round(step.minutes * 60);
		flat.push([seconds, step.percent, step.percent]);
	}
	// Join neighbours with the same percent.
	const joined: [number, number, number][] = [];
	for (const [seconds, from, to] of flat) {
		const last = joined.at(-1);
		if (last && last[1] === last[2] && from === to && last[2] === from) last[0] += seconds;
		else joined.push([seconds, from, to]);
	}
	return joined.map(([s, f, t]) => `${s}@${f}${t === f ? '' : `~${t}`}`).join(' ');
}
