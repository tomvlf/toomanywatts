#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Validate this proposal only; this is not a workout, coach, browser or safety approval.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const readmePath = path.join(here, 'README.md');
const proposalPath = path.join(here, 'proposal.json');
const readme = readFileSync(readmePath, 'utf8');
const proposal = JSON.parse(readFileSync(proposalPath, 'utf8'));
const proposedPaths = new Set(['src/routes/open-water/[id]/+page.svelte']);

const refs = [
	...readme.matchAll(
		/`((?:src|scripts|docs)\/[^`]+?)(?::\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)?`/g
	)
].map((match) => match[1]);
const uniqueRefs = [...new Set(refs)];
// A proposed future route is reported separately, not treated as an existing-file failure.
const missingExisting = uniqueRefs.filter(
	(ref) => !proposedPaths.has(ref) && !existsSync(path.join(root, ref))
);
const cited = [
	...readme.matchAll(
		/`((?:src|scripts|docs)\/[^`:]+):(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)`/g
	)
];
const invalidLineRefs = [];
for (const match of cited) {
	const [, ref, ranges] = match;
	if (proposedPaths.has(ref) || !existsSync(path.join(root, ref))) continue;
	const lineCount = readFileSync(path.join(root, ref), 'utf8').split('\n').length;
	for (const range of ranges.split(',')) {
		const [first, last] = range.split('-').map(Number);
		if (first < 1 || last < first || last > lineCount)
			invalidLineRefs.push({ ref, range, lineCount });
	}
}

const links = [
	...readme.matchAll(/\[[^\]]*\]\(([^)]+)\)|<((?:https?:)[^>]+)>/g)
].map((match) => match[1] ?? match[2]);
const relativeLinks = links.filter(
	(link) => link && !/^(?:https?:|mailto:|#|\/)/.test(link)
);
const brokenLinks = relativeLinks.filter((link) => {
	try {
		readFileSync(path.resolve(here, link.split('#')[0]));
		return false;
	} catch {
		return true;
	}
});

const status = execFileSync('git', ['-C', root, 'status', '--porcelain'], {
	encoding: 'utf8'
})
	.trim()
	.split('\n')
	.filter(Boolean);
const outsideProposal = status.filter(
	(line) => !line.startsWith('?? proposals/open-water-workout-support/')
);
const head = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const cjk = /[\u3400-\u9fff]/u.test(readme);
const statusOk =
	proposal.status === 'proposal-only' &&
	proposal.recommendation.workoutImport === false &&
	proposal.checks.applicationSourceChanged === false &&
	proposal.checks.catalogChanged === false &&
	proposal.checks.workoutImported === false &&
	proposal.checks.commitCreated === false &&
	proposal.checks.pushPerformed === false &&
	proposal.checks.coachOrSafetyApproval === false &&
	proposal.checks.uiImplemented === false &&
	proposal.recommendation.presentationCacheOnWorkoutRows === false;
const requiredCopy = [
	'proposal only',
	'Do not import anything',
	'Sage Light',
	'Never swim alone',
	'unknown-distance'
].every((text) => readme.includes(text));
const result = {
	ok:
		statusOk &&
		requiredCopy &&
		missingExisting.length === 0 &&
		invalidLineRefs.length === 0 &&
		brokenLinks.length === 0 &&
		outsideProposal.length === 0 &&
		head === proposal.base &&
		!cjk,
	statusOk,
	requiredCopy,
	headMatchesBase: head === proposal.base,
	fullFileRefs: uniqueRefs.length,
	citedFiles: new Set(cited.map((match) => match[1])).size,
	proposedPaths: [...proposedPaths],
	missingExisting,
	invalidLineRefs,
	externalLinks: links.length - relativeLinks.length,
	relativeLinks: relativeLinks.length,
	brokenLinks,
	gitStatusEntries: status.length,
	outsideProposal,
	cjk,
	meaning: 'Proposal hygiene only; not workout, coaching, browser or safety approval.'
};
writeFileSync(path.join(here, 'validation.json'), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
if (!result.ok) process.exitCode = 1;
