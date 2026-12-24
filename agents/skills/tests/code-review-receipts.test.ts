// agents/skills/tests/code-review-receipts.test.ts
//
// Shift-left pipeline fidelity, Phase 1 (unit 1): harness-code-review emits receipts and gates them.

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { spawnSync } from 'child_process';
import { tmpdir } from 'os';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import {
  REVIEW_GATE_FAILURE_CODES,
  checkReviewerFindingsText,
  selectReviewTier,
} from '@harness-engineering/core';

const SKILL_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'claude-code',
  'harness-code-review'
);
export const md = () => readFileSync(resolve(SKILL_DIR, 'SKILL.md'), 'utf-8');

/** The text from a heading to the next heading of the same or higher level. */
export function section(text: string, heading: string): string {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === heading);
  if (start < 0) throw new Error(`heading not found: ${heading}`);
  const level = (/^#+/.exec(heading) ?? [''])[0].length;
  const end = lines.findIndex(
    (l, i) => i > start && /^#+ /.test(l) && (/^#+/.exec(l) ?? [''])[0].length <= level
  );
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

/** The gate failure table of the Review Receipt section: code -> the "fails when" cell. */
export function gateFailureRows(receiptSection: string): Map<string, string> {
  const rows = new Map<string, string>();
  for (const line of receiptSection.split('\n')) {
    const m = /^\| `([A-Z_]+)` +\| (.*?) *\|$/.exec(line);
    if (m) rows.set(m[1]!, m[2]!);
  }
  return rows;
}

const CLASSES = ['stale-claim', 'edge-case', 'weak-test', 'collateral', 'design', 'other'];
const STAGES = ['spec', 'plan', 'execution', 'verification', 'none'];

describe('attribution rubric (SC7)', () => {
  const rubricPath = resolve(SKILL_DIR, 'references', 'attribution-rubric.md');
  it('exists and defines every finding class and every escaped-from stage', () => {
    expect(existsSync(rubricPath)).toBe(true);
    const rubric = readFileSync(rubricPath, 'utf-8');
    for (const c of CLASSES) expect(rubric, c).toContain(`\`${c}\``);
    for (const s of STAGES) expect(rubric, s).toContain(`\`${s}\``);
    expect(rubric).toMatch(/earliest stage/);
  });
  it('the Finding Schema shows both fields with exactly the shared vocabulary', () => {
    const schema = section(md(), '### Finding Schema');
    expect(schema).toContain(`findingClass?: ${CLASSES.map((c) => `'${c}'`).join(' | ')};`);
    expect(schema).toContain(`escapedFrom?: ${STAGES.map((s) => `'${s}'`).join(' | ')};`);
    expect(schema).toContain('references/attribution-rubric.md');
    expect(schema).toMatch(/every `critical` or `important` finding/);
  });
});

describe('review tiers and dispatched mode (SC5, SC15)', () => {
  const fanOut = () => section(md(), '### Phase 4: FAN-OUT');
  it('no longer promises four parallel subagents unconditionally', () => {
    expect(fanOut()).not.toMatch(/Run four parallel review subagents/);
    expect(fanOut()).toContain('#### Review tier and dispatch');
  });
  it('no text outside Phase 4 still says the four base reviewers run in every review', () => {
    const text = md();
    // Phase 3.5: the calibration gates only the conditional reviewers of a full review.
    const calibrate = section(text, '### Phase 3.5: CALIBRATE DEPTH');
    expect(calibrate).not.toMatch(/4 agents always run/);
    expect(calibrate).not.toMatch(/always run/);
    expect(calibrate).toMatch(/In a `full` review the four base reviewers/);
    expect(calibrate).toMatch(/A `light` review runs one reviewer, `compliance-bug`/);
    // The pipeline phase table and the Phase 4 exit name both tiers.
    const row = text.split('\n').find((l) => l.startsWith('| 4. FAN-OUT     | mixed')) ?? '';
    expect(row).toMatch(/`full`: 4 base \+ N conditional; `light`: 1/);
    expect(text).not.toMatch(/Parallel review subagents \(4 base \+ N conditional\)/);
    expect(text).not.toContain('**Exit:** All base agents + active conditional subagents');
    expect(text).not.toContain('Context bundles assembled for all four domains.');
  });
  it('the worked example says it shows a full review', () => {
    const example = section(md(), '### Example: Pipeline Review of a New API Endpoint');
    expect(example).not.toMatch(/\*\*Phase 4 \(FAN-OUT\):\*\* Four agents in parallel:/);
    const line = example.split('\n').find((l) => l.startsWith('**Phase 4 (FAN-OUT):**')) ?? '';
    expect(line).toMatch(/This example shows a `full` review/);
    expect(line).toMatch(/A `light` review would show one `compliance-bug` reviewer/);
  });
  it('defines light as one reviewer and full as one dispatch per reviewer', () => {
    const tiers = section(md(), '#### Review tier and dispatch');
    expect(tiers).toMatch(/\| `light` \|.*`compliance-bug`.*\|/);
    expect(tiers).toMatch(/\| `full` +\|.*`compliance`, `bug`, `security`, `architecture`.*\|/);
  });
  it('N4: the tier and backend come from harness review-tier; the rules are its description', () => {
    const tiers = section(md(), '#### Review tier and dispatch');
    expect(tiers).toMatch(/Run `harness review-tier` and use its output/);
    expect(tiers).toContain('`harness review-tier --moment standalone`');
    expect(tiers).toMatch(/`--pipeline-runner` when the `run_code_review` tool is callable/);
    expect(tiers).toMatch(
      /The rules in this section describe what the command computes and are the fallback when the CLI is unavailable/
    );
    expect(tiers).toMatch(
      /A session that cannot dispatch runs `light` whatever the command printed/
    );
    expect(section(md(), '## Harness Integration')).toContain('harness review-tier');
  });
  it('SC5: a session that cannot dispatch runs light, says so, and never records full', () => {
    const tiers = section(md(), '#### Review tier and dispatch');
    expect(tiers).toMatch(/\*\*Dispatched mode/);
    expect(tiers).toMatch(/no subagent-spawning tool/);
    expect(tiers).toMatch(
      /it cannot dispatch reviewers, so it runs a single-context `light` review/
    );
    expect(tiers).toMatch(/`tier: "light"`/);
    expect(tiers).toMatch(/Never record `full`/);
    expect(tiers).toMatch(/skips Review Acceptance/);
  });
  it('SC15: the pipeline backend falls back to agent and the receipt records agent', () => {
    const tiers = section(md(), '#### Review tier and dispatch');
    expect(tiers).toContain('`review.backend`');
    expect(tiers).toMatch(/record `backend: "agent"`/);
  });
});

describe('review receipt (SC1, SC3)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  it('sits between OUTPUT and Review Acceptance', () => {
    const text = md();
    expect(text.indexOf('### Phase 7: OUTPUT')).toBeLessThan(text.indexOf('### Review Receipt'));
    expect(text.indexOf('### Review Receipt')).toBeLessThan(text.indexOf('### Review Acceptance'));
  });
  it('names both artifact locations and stops writing the old shapes', () => {
    expect(receipt()).toContain('{sessionDir}/reviews/<moment>-<phase>/');
    expect(receipt()).toContain('.harness/reviews/<branch>-<head sha>/');
    expect(receipt()).toMatch(/phase-\{N\}-review\.json.*no longer written/s);
  });
  it('shows a findings file and a receipt that parse as JSON with the contract fields', () => {
    const blocks = [...receipt().matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]!));
    const file = blocks.find((b) => 'examinedFiles' in b);
    const r = blocks.find((b) => 'reviewers' in b);
    expect(file).toMatchObject({ schemaVersion: 1, reviewerId: expect.any(String) });
    expect(Object.keys(r).sort()).toEqual(
      [
        'advisory',
        'backend',
        'blocking',
        'coldContext',
        'computedTier',
        'diff',
        'moment',
        'priorFindingsSupplied',
        'reviewers',
        'schemaVersion',
        'tier',
        'tierReasons',
      ].sort()
    );
    expect(r.diff.base).toMatch(/^[0-9a-f]{40}$/);
    expect(r.diff.head).toMatch(/^[0-9a-f]{40}$/);
  });
  it('gates the receipt with the CLI or the MCP tool, under a gate marker', () => {
    expect(receipt()).toContain('harness check-review-receipt');
    expect(receipt()).toContain('check_review_receipt');
    expect(receipt()).toContain('<!-- pause: gate -->');
  });
  it('states each gate failure condition truthfully (SC2, SC4, SC16)', () => {
    const text = receipt();
    expect(text).toMatch(/exit 0 is a pass, exit 1 a failure/);
    const when = gateFailureRows(text);
    expect(when.get('RECEIPT_MISSING')).toMatch(/there is no receipt at the path/);
    expect(when.get('REQUIRED_REVIEWER_NOT_RUN')).toMatch(
      /a reviewer with `required: true` has `ran: false`/
    );
    expect(when.get('HEAD_MISMATCH')).toMatch(/`diff\.head` is not the current HEAD/);
    expect(when.get('FINAL_NOT_FULL')).toMatch(/`moment` is `final` and `tier` is not `full`/);
    expect(when.get('FINAL_NOT_COLD')).toMatch(/`moment` is `final` and `coldContext` is false/);
    expect(when.get('FINAL_PRIOR_FINDINGS')).toMatch(
      /`moment` is `final` and `priorFindingsSupplied` is true/
    );
    expect(when.get('EXAMINED_FILES_EMPTY')).toMatch(/an empty `examinedFiles`/);
    expect(when.get('EXAMINED_OUTSIDE_DIFF')).toMatch(/lists a file outside the diff/);
  });
  it('N6: defines the receipt counts as recounted from the findings files', () => {
    const text = receipt();
    expect(text).toMatch(
      /`blocking` and `advisory` are counted from the reviewer findings files as written, one per finding: every `critical` or `important` finding is blocking and every `suggestion` is advisory/
    );
    expect(text).toMatch(
      /Nothing is merged by file or line, so two findings at one location are two findings/
    );
    expect(md()).not.toMatch(/one per file and start line/);
    expect(text).not.toMatch(/`blocking` counts `critical` and `important` findings after Phase 6/);
    expect(text).toMatch(/The gate recounts both and fails on a mismatch \(`COUNTS_MISMATCH`/);
    expect(gateFailureRows(text).get('COUNTS_MISMATCH')).toMatch(
      /`blocking` or `advisory` differs from what the findings files hold/
    );
    expect(text).toMatch(/A finding Phase 5 discarded or downgraded stays in its reviewer's file/);
  });
  it('reads the MCP result by pass alone and states all three shapes of failures', () => {
    const text = receipt();
    expect(text).toMatch(/Decide on the tool result's `pass` field alone/);
    expect(text).toMatch(/`pass: true` is the only passing result/);
    expect(text).toMatch(
      /`failures` has three shapes: it is absent on a pass, a single object when there is exactly one failure, and a list when there are two or more/
    );
    expect(text).toMatch(/Never test `failures` to decide/);
    expect(text).not.toMatch(/`failures` arrives as a list or/);
    expect(text).toContain(
      'with `path` (the project root) and `receipt` (the review directory, which must be inside `path`)'
    );
  });
  it('a failing gate is never presented as a finished review', () => {
    const lines = receipt().split('\n');
    const marker = lines.findIndex((l) => l.includes('<!-- pause: gate -->'));
    expect(marker).toBeGreaterThan(0);
    const body = lines.slice(marker + 1, marker + 4).join('\n');
    expect(body).toMatch(/If the gate fails, the review is not complete/);
    expect(body).toMatch(/Never present a review as done on a failing or missing receipt/);
  });
  it('the pipeline backend still produces valid, attributed findings files', () => {
    const tiers = section(md(), '#### Review tier and dispatch');
    expect(tiers).toMatch(/reads every page of its findings/);
    expect(tiers).toMatch(/this session sets `findingClass` and `escapedFrom`/);
    expect(tiers).toMatch(
      /If the tool reports `stoppedByMechanical`, the mechanical checks failed: follow the Phase 2 exit rule \(no reviewer ran, no receipt is written\)/
    );
    expect(tiers).toMatch(/If it reports `skipped`, no reviewer ran: record each as `ran: false`/);
  });
  it('dispatched mode skips Review Acceptance', () => {
    expect(section(md(), '### Review Acceptance')).toMatch(
      /\*\*Dispatched mode skips this section\.\*\*/
    );
  });
});

describe('the gate in Harness Integration (SC8)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  it('states no rule that records anything before the gate passes', () => {
    const text = receipt();
    // The rule is stated once: no sentence says "only then" beside one that says "also on failure".
    expect(text).not.toMatch(/When the gate passes, and only then, run/);
  });
  it('lists the new commands and tool under Harness Integration', () => {
    const integration = section(md(), '## Harness Integration');
    expect(integration).toMatch(
      /counts that differ from the findings files, a base that is not an ancestor of the head \(or, for a final review, not the base `harness review-tier` prints\), and a stale head/
    );
    for (const name of ['harness check-review-receipt', 'check_review_receipt']) {
      expect(integration, name).toContain(name);
    }
  });
});

describe('review round 2: what the gate now checks (A1, A2, A10)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  it('A10: the failure table lists exactly the codes the gate can raise, in the code order', () => {
    expect([...gateFailureRows(receipt()).keys()]).toEqual([...REVIEW_GATE_FAILURE_CODES]);
    expect(receipt()).toMatch(/It prints a code for each failure\. These are all of them:/);
  });
  it('A1: a findings file carries the reviewed head, and a file without it or at another head fails', () => {
    const text = receipt();
    expect(text).toMatch(
      /`head` is the commit the reviewer read, as a resolved 40-character lowercase sha\. It is required, and it must equal the receipt's `diff\.head`/
    );
    expect(text).toMatch(
      /a file left from an earlier round fails the gate \(`FINDINGS_HEAD_MISMATCH`\)/
    );
    expect(gateFailureRows(text).get('FINDINGS_HEAD_MISMATCH')).toMatch(
      /a findings file's `head` is not the receipt's `diff\.head`/
    );
    expect(gateFailureRows(text).get('FINDINGS_FILE_INVALID')).toMatch(/no `base` or `head`/);
    expect(gateFailureRows(text).get('FINDINGS_BASE_MISMATCH')).toMatch(
      /a findings file's `base` is not the receipt's `diff\.base`/
    );
    const brief = section(md(), '#### Review tier and dispatch');
    expect(brief).toMatch(/the reviewed base and head as resolved 40-character shas/);
    expect(brief).toMatch(/to set `base` and `head` in it to the reviewed base and head/);
    expect(brief).toMatch(/to start every finding id with its reviewer id/);
  });
  it('A2: the moment is checked against the review directory, or --moment', () => {
    const text = receipt();
    expect(text).toMatch(
      /the directory decides: a directory directly under `\.harness\/reviews\/` is a standalone review, a directory named `final-all` is the final review, and one named `phase-N` is a phase review/
    );
    expect(text).toContain('`--moment <phase|final|standalone>`');
    const when = gateFailureRows(text);
    expect(when.get('MOMENT_MISMATCH')).toMatch(
      /the receipt's `moment` is not the moment its directory states, or `--moment` contradicts the directory/
    );
    expect(when.get('MOMENT_UNKNOWN')).toMatch(
      /the directory states no moment and no `--moment` was given/
    );
  });
  it('A2: the light reviewer id is compliance-bug and the gate enforces it', () => {
    expect(receipt()).toMatch(/A `light` receipt requires exactly one reviewer, `compliance-bug`/);
    expect(gateFailureRows(receipt()).get('LIGHT_TIER_ROSTER')).toMatch(
      /requires anything other than the single reviewer `compliance-bug`/
    );
    expect(section(md(), '#### Review tier and dispatch')).toMatch(
      /`compliance-bug` is the only reviewer a `light` receipt may require; the gate enforces the id \(`LIGHT_TIER_ROSTER`\)/
    );
  });
  it('A5: a final base is the merge base, and every base is an ancestor of the head', () => {
    const text = receipt();
    expect(text).toMatch(/A `final` receipt's base must be the merge base with the default branch/);
    expect(text).not.toMatch(/unless it carries that `baseSource`/);
    expect(text).toMatch(/and the base is an ancestor of the head/);
    const when = gateFailureRows(text);
    expect(when.get('FINAL_BASE_NOT_MERGE_BASE')).toMatch(
      /`diff\.base` is not the merge base with the default branch \(with the `diff\.target` branch when the receipt names one\), whatever `diff\.baseSource` says; or a default branch resolves and `diff\.baseSource` is `starting-commit`; or no default branch resolves and `diff\.baseSource` is not `starting-commit`/
    );
    expect(when.get('DIFF_BASE_NOT_ANCESTOR')).toMatch(/is not an ancestor of `diff\.head`/);
  });
  it('A9: hook files are never counted', () => {
    const text = receipt();
    expect(text).toMatch(
      /Files written by review hooks \(`hook-<name>\.json`\) are not reviewer findings files: they are never listed in `reviewers` and never counted in `blocking` or `advisory`/
    );
  });
  it('says what the gate still does not check', () => {
    // Round 4: the final base is only as trustworthy as the clone's remote-tracking refs.
    expect(receipt()).toMatch(
      /The merge base of a final review comes from the clone's local remote-tracking refs, which the session itself can rewrite/
    );
  });
  it('the older artifact shapes have no reader in this skill or in code', () => {
    expect(receipt()).toMatch(
      /are no longer written, and nothing in this skill or in code reads them; harness-autopilot reads them in one FINAL_REVIEW step/
    );
    expect(receipt()).not.toMatch(/are read for back-compatibility/);
  });
});

describe('review round 2: who owns the receipt, and the gate stop (A7, A8, A10)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  const tiers = () => section(md(), '#### Review tier and dispatch');
  it('A7: a run given a review-dir writes only its findings file; the dispatcher does the rest', () => {
    const args = section(md(), '## Argument Resolution');
    expect(args).toMatch(
      /you are a dispatched reviewer\. That is the one test for dispatched mode/
    );
    expect(args).toMatch(/Write only your findings file there/);
    expect(receipt()).toMatch(
      /A dispatched reviewer \(its brief names a `review-dir`\) writes its findings file, as the next two paragraphs describe, and nothing else in this section is its job/
    );
  });
  it('A7: one rule decides dispatched mode, and it names who runs MECHANICAL', () => {
    const text = tiers();
    expect(text).toMatch(
      /You are in dispatched mode when, and only when, your brief names a `review-dir`\. Decide it once, at skill start, by that test alone/
    );
    // One test only: the tool list no longer decides dispatched mode.
    expect(text).not.toMatch(/otherwise your tool list does/);
    expect(text).not.toMatch(/or when your own tool list has no subagent-spawning tool/);
    expect(md()).not.toMatch(/from your tool list alone/);
    expect(md()).not.toMatch(/Autopilot states the tier for the reviews it drives/);
    expect(text).toMatch(
      /you are the whole review\. Run Phase 2 \(MECHANICAL\) and Phase 3 \(CONTEXT\) yourself/
    );
    expect(text).toMatch(
      /the session that dispatched it ran MECHANICAL, CONTEXT and CALIBRATE DEPTH and writes the receipt/
    );
  });
  it('A8: the tier reads every commit message of the range, trailers excluded, from the top level', () => {
    const text = tiers();
    expect(text).toMatch(
      /its diff, a changed path or any commit message of its range matches a risk keyword/
    );
    expect(text).toMatch(/only identity trailers are left out of the match/);
    expect(text).toMatch(
      /The command runs git from the repository top level, so it prints the same answer from any directory of the repository/
    );
    expect(md()).not.toMatch(/latest commit message/);
  });
  it('A10: a failed gate stops and waits; nothing is repaired before the human answers', () => {
    const lines = receipt().split('\n');
    const marker = lines.findIndex((l) => l.includes('<!-- pause: gate -->'));
    const body = lines[marker + 1] ?? '';
    expect(body).toMatch(
      /Stop here: report each failure with its code and the reviewer it names, and ask "re-run \/ stop\."/
    );
    expect(body).toMatch(
      /Until the human answers, change nothing: do not dispatch a reviewer, rewrite the receipt or run the gate again/
    );
    expect(body).toMatch(
      /No repair may change `tier`, `moment`, a reviewer's `required`, `coldContext`, `priorFindingsSupplied` or the diff range to make a failing receipt pass/
    );
    expect(receipt()).not.toMatch(/Fix what you can/);
  });
});

describe('review round 2: skill.yaml says what the skill writes (A11)', () => {
  const yaml = () => readFileSync(resolve(SKILL_DIR, 'skill.yaml'), 'utf-8');
  it('declares Write in both tool lists, and the dispatch arguments', () => {
    const text = yaml();
    expect(text.match(/^ {2,4}- Write$/gm)).toHaveLength(2);
    for (const arg of ['review-dir', 'moment', 'head']) {
      expect(text, arg).toContain(`    - name: ${arg}\n`);
    }
  });
  it('lists the review files it writes and stays non-persistent', () => {
    const text = yaml();
    expect(text).toMatch(/^ {2}persistent: false$/m);
    expect(text).toContain('    - .harness/reviews/*/*.json');
    expect(text).toContain('    - .harness/sessions/*/reviews/*/*.json');
    expect(text).not.toMatch(/^ {2}files: \[\]$/m);
  });
});

describe('review round 3: moment, base, phases and the mechanical exit (A1, A2, A3, A5)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  it('A1: --moment is read only for a directory that states no moment, and a disagreement fails', () => {
    const text = receipt();
    expect(text).toMatch(
      /is read only for a receipt in a directory that states none of these, such as a copy made elsewhere/
    );
    expect(text).toMatch(
      /the flag changes nothing when it agrees and fails the gate when it disagrees \(`MOMENT_MISMATCH`: `the receipt directory is the final review, but --moment says phase; the directory decides`\), whatever the receipt itself says/
    );
    expect(md()).not.toMatch(/states it instead/);
    expect(md()).not.toMatch(/`--moment`[^.\n]*\b(?:overrides|wins)\b/);
    expect(gateFailureRows(text).get('GATE_ERROR')).toMatch(
      /`moment` is not one of the three values/
    );
    expect(text).toMatch(
      /a `--moment` value outside `phase`, `final` and `standalone` is refused by the argument parser, exit 1, before the gate runs/
    );
  });
  it('A2: the N of a review directory is the 0-based phase position a decision record carries', () => {
    expect(md()).toMatch(
      /`\{N\}` is the phase's 0-based position in the session's `phases\[\]` list, the same number a review decision record carries as `phase`: the first phase's review is in `phase-0`/
    );
    expect(md()).toMatch(/The provenance stamp prints the earlier totals\./);
    expect(section(md(), '## Argument Resolution')).toMatch(
      /where `\{N\}` is the phase's 0-based position, so `phase-0` for the first phase/
    );
    // Every literal review directory in the skill is 0-based: none is numbered without a phase-0.
    const literals = [...md().matchAll(/\bphase-(\d+)\b/g)].map((m) => Number(m[1]));
    expect(literals.length).toBeGreaterThan(0);
    expect(Math.min(...literals)).toBe(0);
    expect(new Set(literals)).toEqual(new Set([0]));
  });
  it('A3: baseSource starting-commit is accepted only when no merge base resolves', () => {
    const text = receipt();
    expect(text).toMatch(
      /take it, and `baseSource`, from `harness review-tier --moment final --session <slug>`, which uses the gate's resolver/
    );
    expect(text).toMatch(
      /Add `"baseSource": "starting-commit"` to `diff` only when that command printed it: no default-branch merge base resolves and the base is the session's starting commit/
    );
    expect(text).toMatch(
      /when a merge base resolves, the base must be that commit whatever `baseSource` says, and a receipt that declares `starting-commit` fails `FINAL_BASE_NOT_MERGE_BASE`; when none resolves, the base must be the `startingCommit` of the session's `autopilot-state\.json`, and a receipt outside a session review directory, or a session that records no full `startingCommit`, fails `STARTING_COMMIT_UNKNOWN`/
    );
    // Round 4: no skill carries a hand-run recipe for the base.
    expect(md()).not.toMatch(/symbolic-ref/);
  });
  it('A5: a failed mechanical phase writes no receipt, and a dispatched reviewer reports it', () => {
    const text = section(md(), '### Phase 2: MECHANICAL');
    expect(text).toMatch(
      /A review that ends here dispatched no reviewer and writes no receipt, so there is nothing to gate and nothing to record/
    );
    expect(text).toMatch(
      /In dispatched mode, write no findings file and return a report whose first line is `MECHANICAL FAILED`, followed by each failing check with its output/
    );
    expect(text).toMatch(
      /treats that as a red check to fix, not as a reviewer that did not run and not as a failed receipt gate/
    );
  });
  it('the unreadable-file rules of the gate are stated: regular files of at most 5 MB', () => {
    const when = gateFailureRows(receipt());
    expect(when.get('RECEIPT_INVALID')).toMatch(
      /`not a regular file`, `too large` for a file over 5 MB/
    );
    expect(when.get('FINDINGS_FILE_MISSING')).toMatch(
      /is not a regular file of at most 5 MB inside the receipt directory/
    );
    expect(when.get('FINDINGS_PATH_INVALID')).toMatch(
      /is not a relative path that stays inside the receipt directory/
    );
  });
});

describe('review round 3: craft, dispatched mode and the reviewer self-check (A6, A7)', () => {
  const tiers = () => section(md(), '#### Review tier and dispatch');
  const receipt = () => section(md(), '### Review Receipt');
  it('A6: craft is not resolved at after:mechanical under a dispatching host', () => {
    const text = section(md(), '#### Lifecycle skill hooks — `after:mechanical`');
    expect(text).toMatch(/\*\*Only a run that owns its review resolves craft here\.\*\*/);
    expect(text).toMatch(/do NOT resolve craft at `after:mechanical`/);
    expect(text).toMatch(/writes their output to `hook-<name>\.json` in the review directory/);
    expect(text).toMatch(/Only the craft auto-wiring moves to the host/);
    // Round 2, fix 3: the configured hooks are the orchestrating session's, never the reviewer's.
    expect(text).toMatch(
      /run by the session that\s+orchestrates the review: a dispatched reviewer cannot dispatch, so in dispatched mode you run\s+none of them/
    );
  });
  it('A7: one test decides dispatched mode, and the two dispatched reviewers are told apart', () => {
    const text = tiers();
    expect(text.match(/You are in dispatched mode when/g)).toHaveLength(1);
    expect(text).toMatch(
      /- \*\*The dispatched `light` reviewer\*\* \(the brief says tier `light`, reviewer id `compliance-bug`\): you are the whole review/
    );
    expect(text).toMatch(
      /- \*\*A per-domain reviewer of a `full` review\*\* \(the brief names one of `compliance`, `bug`, `security`, `architecture`, `adversarial`, `typescript-strict`, `frontend-races`\): you are one reviewer of several\. Run no mechanical check, no context phase and no calibration/
    );
    expect(text).toMatch(
      /- \*\*A session that cannot fan out\.\*\* A run whose brief names no `review-dir` owns its review/
    );
    expect(text).toMatch(
      /This is not dispatched mode: Review Acceptance still applies to a standalone run/
    );
  });
  it('A7, round 4: every reviewer brief carries the CLI self-check, and the section gives the command', () => {
    expect(tiers()).toMatch(
      /and to run `harness check-review-receipt --findings <file> --base <base> --head <head>` on the file before returning, correcting the file only for a code about its content/
    );
    expect(tiers()).toMatch(
      /to list in `examinedFiles` only files that `git diff --name-only --no-renames -z <base>\.\.<head>` prints/
    );
    const text = receipt();
    expect(text).toMatch(/\*\*Self-check \(every reviewer, before returning\)\.\*\*/);
    expect(text).toContain(
      '```bash\nharness check-review-receipt --findings <review directory>/<reviewerId>.json --base <base sha> --head <head sha>\n```'
    );
    expect(text).toMatch(
      /It prints `findings file check: PASS: <path>` \(exit 0\), or `findings file check: FAIL: <path>` and one `- \[CODE\] message` line per failure \(exit 1\)/
    );
    expect(text).toMatch(/never report the check as passed when it did not run/);
    expect(text).toMatch(
      /List in `examinedFiles` only files that `git diff --name-only --no-renames -z <base>\.\.<head>` prints/
    );
    // The node -e parser probe and its fallback are gone (round 4, fix 9).
    expect(md()).not.toMatch(/node -e/);
    expect(md()).not.toMatch(/parser unavailable/);
    expect(md()).not.toMatch(/name-only <base>/);
  });
  it('A7, round 4: the flags the skill names are the flags the CLI defines', () => {
    const cli = readFileSync(
      resolve(
        SKILL_DIR,
        '..',
        '..',
        '..',
        '..',
        'packages/cli/src/commands/check-review-receipt.ts'
      ),
      'utf-8'
    );
    for (const flag of [
      '--findings <file>',
      '--base <sha>',
      '--head <sha>',
      '--archive-round <review-dir>',
    ]) {
      expect(cli, flag).toContain(`'${flag}'`);
    }
  });
  it('A7, round 4: the self-check codes the skill lists are exactly what the self-check can raise', () => {
    const text = receipt();
    const sentence =
      /The codes it can print are the gate's: ([^\n]*?)\. It needs only/.exec(text)?.[1] ?? '';
    const named = [...sentence.matchAll(/`([A-Z_]+)`/g)].map((m) => m[1]);
    const example =
      /```json\n(\{\s*"schemaVersion": 1,\s*"reviewerId"[\s\S]*?)```/.exec(text)?.[1] ?? '';
    const file = JSON.parse(example) as Record<string, unknown> & {
      base: string;
      head: string;
      examinedFiles: string[];
    };
    const finding = {
      id: 'bug-x',
      file: file.examinedFiles[0],
      lineRange: [1, 1],
      severity: 'suggestion',
      title: 'x',
    };
    const range = {
      ranged: true,
      base: file.base,
      head: file.head,
      worktreeHead: file.head,
      diffFiles: file.examinedFiles,
      worktreeClean: true,
    } as const;
    // The example passes; each listed code is produced by one input.
    expect(checkReviewerFindingsText(example, 'bug.json', range)).toEqual([]);
    const raised = new Set<string>();
    const add = (text: string | undefined, r: Parameters<typeof checkReviewerFindingsText>[2]) =>
      checkReviewerFindingsText(text, 'bug.json', r).forEach((f) => raised.add(f.code));
    add(undefined, { ranged: false });
    add('{', { ranged: false });
    add(JSON.stringify({ ...file, examinedFiles: [] }), { ranged: false });
    add(JSON.stringify({ ...file, findings: [finding, finding] }), { ranged: false });
    add(example, { ...range, diffFiles: undefined });
    add(example, { ...range, diffFiles: [] });
    add(example, { ...range, head: '1'.repeat(40), worktreeHead: '1'.repeat(40) });
    add(example, { ...range, worktreeHead: '2'.repeat(40) });
    add(example, { ...range, worktreeClean: false });
    add(example, { ...range, base: '3'.repeat(40) });
    add(JSON.stringify({ ...file, reviewerId: 'not-a-reviewer' }), { ranged: false });
    add(example, { ...range, diffFiles: ['other.ts'] });
    // Unit 5b: a blocking finding of the security reviewer with no exploit.
    const unproven = {
      ...finding,
      severity: 'critical',
      findingClass: 'other',
      escapedFrom: 'none',
    };
    add(JSON.stringify({ ...file, reviewerId: 'security', findings: [unproven] }), {
      ranged: false,
    });
    expect([...raised].sort()).toEqual([...named].sort());
    expect(named).toHaveLength(13);
  });
});

describe('review round 3: the tier (A10)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  const tiers = () => section(md(), '#### Review tier and dispatch');
  it('A10: content is read as text, identity trailers only are excluded, light is the agent backend', () => {
    const text = tiers();
    expect(text).toMatch(
      /The diff's content is read as text whatever git attributes say: a file marked `-diff` or `binary` in a `\.gitattributes` file or in `\.git\/info\/attributes` is still matched/
    );
    expect(text).toMatch(
      /a trailer is an identity trailer when its key ends in `-by` \(any such key\), or is `Cc`, `Change-Id` or `Claude-Session`, compared without regard to case/
    );
    expect(text).toMatch(/Every other trailer is matched like the rest of the message/);
    expect(text).toMatch(
      /A `light` review always resolves to the agent backend, whatever the key says: the rule is in core \(`resolveReviewBackend`\)/
    );
    expect(md()).not.toMatch(/the `Key: value` lines of the last paragraph/);
  });
});

describe('review round 3: skill.yaml files say what the skills write and accept (A11)', () => {
  const SKILLS = resolve(SKILL_DIR, '..', '..');
  type Arg = { name: string; description: string };
  type SkillYaml = {
    cli: { args: Arg[] };
    phases?: Array<{ name: string; description: string }>;
    state: { persistent: boolean; files?: string[] };
  };
  const yamlOf = (platform: string, skill: string) =>
    readFileSync(resolve(SKILLS, platform, skill, 'skill.yaml'), 'utf-8');
  const load = (platform: string, skill: string) => parseYaml(yamlOf(platform, skill)) as SkillYaml;
  it('harness-autopilot lists the review artifacts it writes', () => {
    const files = load('claude-code', 'harness-autopilot').state.files ?? [];
    expect(files).toContain('.harness/sessions/*/reviews/*/*.json');
    const yaml = readFileSync(resolve(SKILL_DIR, '..', 'harness-autopilot', 'skill.yaml'), 'utf-8');
    expect(yaml).not.toMatch(/so it stays last/);
  });
  it('harness-autopilot describes the final review as the cold, full review', () => {
    const phase = load('claude-code', 'harness-autopilot').phases?.find(
      (p) => p.name === 'final_review'
    );
    expect(phase?.description).toMatch(
      /^Cold, full review of the whole change from the merge base \(one dispatch per reviewer, no prior findings, a gated receipt\); any later commit returns here$/
    );
    expect(phase?.description).not.toMatch(/Project-wide code review of cumulative changes/);
  });
  it('harness-code-review declares the reviewer id a dispatched brief names', () => {
    const args = load('claude-code', 'harness-code-review').cli.args;
    expect(args.map((a) => a.name)).toEqual(
      expect.arrayContaining(['review-dir', 'moment', 'reviewer', 'head'])
    );
    const reviewer = args.find((a) => a.name === 'reviewer')?.description ?? '';
    for (const id of ['compliance-bug', 'adversarial', 'typescript-strict', 'frontend-races']) {
      expect(reviewer, id).toContain(id);
    }
  });
  it('no description in the two files holds an angle bracket (it would reach generated docs)', () => {
    for (const skill of ['harness-autopilot', 'harness-code-review']) {
      const y = load('claude-code', skill);
      const texts = [...y.cli.args, ...(y.phases ?? [])].map((x) => x.description);
      for (const t of texts) expect(t, `${skill}: ${t}`).not.toMatch(/[<>]/);
    }
  });
});

describe("round 4: the identity-trailer rule is stated once, and it is the code's rule", () => {
  const REPO = resolve(SKILL_DIR, '..', '..', '..', '..');
  const ruleSentence = () =>
    /a trailer is an identity trailer when ([^.]*)\./.exec(
      section(md(), '#### Review tier and dispatch')
    )?.[1] ?? '';
  it('the keys the skill names are the alternatives of IDENTITY_TRAILER in tier-selector.ts', () => {
    const code = readFileSync(resolve(REPO, 'packages/core/src/review/tier-selector.ts'), 'utf-8');
    const pattern = /const IDENTITY_TRAILER = \/\^\(\?:([^)]*)\):\/i;/.exec(code)?.[1];
    expect(pattern).toBeDefined();
    const alternatives = (pattern ?? '').split('|');
    const literal = alternatives.filter((a) => /^[a-z-]+$/.test(a));
    const suffix = alternatives.filter((a) => !/^[a-z-]+$/.test(a));
    expect(suffix).toEqual(['[A-Za-z0-9-]+-by']);
    const named = [...ruleSentence().matchAll(/`([^`]+)`/g)].map((m) => m[1]!.toLowerCase());
    expect(named).toEqual(['-by', ...literal]);
    expect(ruleSentence()).toMatch(/compared without regard to case/);
  });
  it('the rule behaves as the skill says: identity trailers never force full, other trailers do', () => {
    const phase = (message: string, trailers: string[]) =>
      selectReviewTier({
        moment: 'phase',
        changedFiles: ['docs/a.md'],
        diffText: '',
        commitMessages: [message],
        commitTrailers: [trailers],
      }).tier;
    expect(phase('docs\n\nClaude-Session: token', ['Claude-Session: token'])).toBe('light');
    expect(phase('docs\n\nAcked-by: token', ['Acked-by: token'])).toBe('light');
    expect(
      phase('docs\n\nSecurity: the token check now runs first', [
        'Security: the token check now runs first',
      ])
    ).toBe('full');
  });
  // The changeset that shipped this rule is not read here: `changeset version`
  // deletes every changeset, so a test reading one fails on the release PR and
  // on main after it merges. Its wording was release-note copy, not the rule.
  it('no other skill restates the key list', () => {
    const autopilot = readFileSync(
      resolve(SKILL_DIR, '..', 'harness-autopilot', 'SKILL.md'),
      'utf-8'
    );
    expect(autopilot).not.toMatch(/Change-Id/);
    expect(autopilot).not.toMatch(/Reviewed-by|Acked-by|Co-Authored-By/);
    expect(autopilot).toMatch(
      /The command decides which commit-message trailers are left out of the match: identity trailers only, as harness-code-review "Review tier and dispatch" states the rule/
    );
    expect(md().match(/a trailer is an identity trailer when/g)).toHaveLength(1);
  });
});

describe('round 4: code-review instructions of review round 4 are each pinned', () => {
  const receipt = () => section(md(), '### Review Receipt');
  const tiers = () => section(md(), '#### Review tier and dispatch');
  it('review-tier prints the base, reads the backend from the top, and a huge diff is full', () => {
    const text = tiers();
    expect(text).toMatch(
      /`review\.backend` is read from the `harness\.config\.json` at that top level too/
    );
    expect(text).toMatch(
      /A diff too large for git's output buffer gives `full` with the reason `diff-too-large`, never `light`/
    );
    expect(text).toMatch(
      /For a final review it also prints the base the receipt gate will demand, from the gate's own resolver/
    );
    // Unit 1 fix round 1, fix 7: a standalone review takes its base from its range; --session is final-only.
    expect(text).toMatch(
      /A standalone review takes its `diff\.base` from the range it reviews, resolved as Argument Resolution says[^:]*: a `commit-range` argument names that range, and its first commit is the base\./
    );
    expect(text).toMatch(
      /when none resolves it prints `Review base: unresolved \(no default-branch merge base: name the range to review explicitly …\)`: then pass the range as a `commit-range` argument/
    );
    expect(text).toMatch(
      /`--session` applies to `--moment final` only and is an error with any other moment, as `--base` is with any moment but `phase`\./
    );
    // Fix 8: a stacked branch names its target, and the gate is given the same one.
    expect(text).toMatch(
      /`--target <ref>` names the remote-tracking branch the reviewed branch merges into when that is not the default branch \(a stacked PR's base, such as `origin\/feat\/parent`\): the base is then the merge base with that ref\. Only a ref under `refs\/remotes\/` is accepted; a sha, a HEAD-relative name, a local branch or a tag gives `Review base: unresolved`\. The command prints the full ref \(`target` in JSON\), and a final receipt records it as `diff\.target`, which the gate reads\./
    );
    expect(text).toMatch(
      /`review\.backend` in the repository top's `harness\.config\.json` \(or the file the global `-c` option names\) is `"agent"` \(the default\) or `"pipeline"`; any other value is an error \(exit 1\)/
    );
  });
  it('reviewer ids are known ids', () => {
    const text = receipt();
    expect(text).toMatch(
      /- Every reviewer `id` is a known reviewer: `compliance`, `bug`, `security`, `architecture`, `adversarial`, `typescript-strict`, `frontend-races` or `compliance-bug`\. Any other id fails `UNKNOWN_REVIEWER`/
    );
  });
  it('the failure table states the round-4 conditions', () => {
    const rows = gateFailureRows(receipt());
    expect(rows.get('STARTING_COMMIT_UNKNOWN')).toMatch(
      /no default branch resolves, `diff\.baseSource` is `starting-commit`, and the session's starting commit is unknown/
    );
    expect(rows.get('FINAL_BASE_NOT_MERGE_BASE')).toMatch(
      /or no default branch resolves, `diff\.baseSource` is `starting-commit` and `diff\.base` is not the session's starting commit/
    );
    expect(rows.get('UNKNOWN_REVIEWER')).toMatch(/whether or not it is required or ran/);
  });
});

describe('unit 1 fix round 1: code-review instructions, each pinned', () => {
  const receipt = () => section(md(), '### Review Receipt');
  it('fix 9: a directory inside a session is read by the session rule before the standalone one', () => {
    expect(receipt()).toMatch(
      /the gate reads any directory directly under `\.harness\/reviews\/` as a standalone review, except one inside a session \(`sessions\/<slug>\/reviews\/<label>`\), which it reads by the session rule first\./
    );
  });
});

describe('unit 1 fix round 1: the self-check reviewer id and mode flags (fix 11)', () => {
  const receipt = () => section(md(), '### Review Receipt');
  it('the self-check prints UNKNOWN_REVIEWER for an id the gate would reject', () => {
    expect(receipt()).toMatch(
      /`UNKNOWN_REVIEWER` \(a `reviewerId` that is not a known reviewer, which the gate would reject\)/
    );
  });
  it('a flag the mode does not read is an error', () => {
    expect(receipt()).toMatch(
      /A flag the mode does not read is an error, never ignored: `--moment` with `--findings` exits 1, and so do `--base` or `--head` with a receipt path\./
    );
  });
});

describe('unit 1 fix round 1: identity trailers are compared by key and value (fix 12)', () => {
  it('states that spacing git normalises does not keep an identity trailer in the match', () => {
    expect(section(md(), '#### Review tier and dispatch')).toMatch(
      /A trailer of the message is matched to git's by its key and value as git parses them, not by its line text, so a trailer whose spacing git normalises \(`Signed-off-by :  A` prints as `Signed-off-by: A`\) is still left out\./
    );
  });
});

describe('unit 1 fix round 1: a review is bound to a clean tracked tree (fix 5)', () => {
  it('code-review says to commit or discard before the review', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /commit or discard every change to a tracked file before the review starts \(`git status --porcelain --untracked-files=no` prints nothing\); the gate fails `WORKTREE_DIRTY` otherwise\./
    );
  });
});

describe('unit 1 fix round 1: the phase base is recomputed (fix 1)', () => {
  it('the receipt rules say the gate recomputes a phase base and only checks a standalone one for ancestry', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /A `phase` receipt's base is the one harness-autopilot REVIEW step 1 prescribes, and the gate recomputes it from the session's earlier receipts and `startingCommit` \(`PHASE_BASE_MISMATCH`, `PHASE_BASE_UNKNOWN`\)\. A `standalone` receipt's base is only checked to be an ancestor of the head\./
    );
  });
});

describe('unit 1 fix round 1: a demotion to light is visible (fix 3)', () => {
  it('a session that cannot fan out records the computed tier and the demotion', () => {
    expect(section(md(), '#### Review tier and dispatch')).toMatch(
      /when that was `full` it also records `demotion: "no-subagent-tool"` and says in its output that the review ran below its computed tier\. A `light` receipt whose `computedTier` is `full` and that carries no demotion fails `TIER_DEMOTED`\./
    );
  });
  it('the receipt fields say when a demotion is valid', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /`demotion` is set only when `tier` is `light` and `computedTier` is `full` \(a standalone or final receipt may leave `computedTier` out: it is always computed `full`\), and its one value is `no-subagent-tool`/
    );
  });
});

describe('unit 1 fix round 1: no later-unit promise, the pipeline files, cold honesty (fixes 4, 13)', () => {
  const tiers = () => section(md(), '#### Review tier and dispatch');
  // Unit 5: the attribution step exists, so both modes now say who records it.
  it('fix 13 (unit 5): dispatched mode records no attribution; the single-context run records its own', () => {
    expect(tiers()).toMatch(
      /writes no receipt, runs no gate, records no attribution and skips Review Acceptance;/
    );
    expect(tiers()).toMatch(
      /then its own receipt \(`tier: "light"`, that single reviewer\), gate and attribution\./
    );
  });
  it('fix 13: the pipeline backend writes a findings file for every required reviewer', () => {
    expect(tiers()).toMatch(
      /Every required reviewer gets a file, with `"findings": \[\]` when its domain returned nothing: a required reviewer without one is `ran: false`, and the gate fails\./
    );
  });
  it('fix 4: a review run again after a fix in one context is not cold', () => {
    expect(tiers()).toMatch(
      /A review it runs again after a fix is in a context that has seen the earlier findings, so that receipt records `coldContext: false` and `priorFindingsSupplied: true`\./
    );
  });
});

describe('unit 1 fix round 1: the prose reviewer list is the contract list', () => {
  it('names exactly the full-tier, conditional and light reviewer ids of the types package', async () => {
    const types = await import('@harness-engineering/core');
    const listed = /- Every reviewer `id` is a known reviewer: ([^.]*)\./.exec(
      section(md(), '### Review Receipt')
    )?.[1];
    const named = [...(listed ?? '').matchAll(/`([a-z-]+)`/g)].map((m) => m[1]);
    expect(named.sort()).toEqual(
      [
        ...types.FULL_TIER_REVIEWER_IDS,
        ...types.CONDITIONAL_REVIEWER_IDS,
        types.LIGHT_TIER_REVIEWER_ID,
      ].sort()
    );
  });
});

describe('unit 1 fix round 2: a standalone base is advice (compliance-3)', () => {
  it('the integration bullet says the gate checks a standalone base only for ancestry', () => {
    expect(md()).toMatch(
      /for a final review the base the receipt gate will demand, and for a standalone review the advised base, the default-branch merge base, which the gate checks only for ancestry\./
    );
    expect(md()).not.toMatch(
      /for a standalone or final review the base the receipt gate will demand/
    );
  });
});

describe('unit 1 review round 3, fix 2: findings files are bound to the base', () => {
  it('a gate failure is re-run per code, by the Retry table harness-autopilot keeps (round 4)', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /`re-run`: act on every failure as the Retry table of harness-autopilot \(Review records, Retry\) says: re-run all, re-run named, rewrite the receipt from the files, or stop for the human\./
    );
  });
});

describe('unit 1 review round 3, fix 5: a light standalone review is a demotion', () => {
  it('TIER_DEMOTED covers a light standalone receipt whether or not computedTier is recorded', () => {
    expect(gateFailureRows(section(md(), '### Review Receipt')).get('TIER_DEMOTED')).toMatch(
      /or the review is standalone \(always computed `full`, whatever `computedTier` says or whether it is there\), `tier` is `light` and there is no `demotion`/
    );
  });
});

describe('unit 1 review round 3, suggestions: the final base and the light roster', () => {
  it('the receipt fields name diff.target as the final base when present', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /A `final` receipt's base must be the merge base with the default branch, or with the branch its `diff\.target` names/
    );
  });
  it('a light receipt lists no other reviewer', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /A `light` receipt requires exactly one reviewer, `compliance-bug`, and lists no other reviewer, required or not\./
    );
  });
});

describe('unit 1 review round 4, fix 2: pipeline domains that are no receipt reviewer', () => {
  it('learnings-domain findings stay outside the receipt and its counts', () => {
    expect(md()).toMatch(
      /Findings whose `domain` is `learnings` \(`PIPELINE_DOMAINS_OUTSIDE_RECEIPT`\), and any domain or subagent that is not a receipt reviewer id, are no reviewer's: write no findings file for them and leave them outside the receipt and its counts, as hook findings are; report them in the review output apart from the reviewers' findings\./
    );
  });
});

describe('unit 1 review round 4, fix 5: review-tier names the head and refuses an empty final range', () => {
  it('the tier paragraph states the Review head: line and the empty-final exit', () => {
    expect(md()).toMatch(
      /With a base it also prints `Review head: <sha>`, the commit the base was computed at; a final range that changes no files exits 1 \(`the final range <base>\.\.<head> is empty \(it changes no files\)`\), which harness-autopilot FINAL_REVIEW step 2 records as a final review skipped as empty\./
    );
  });
});

describe('unit 1 review round 4, fix 4: the self-check loop stops on a range or tree code', () => {
  it('the self-check paragraph separates file codes from range and tree codes', () => {
    const receipt = section(md(), '### Review Receipt');
    expect(receipt).toMatch(
      /Correct the file and run it again only for a code about the file's content \(`FINDINGS_FILE_MISSING`, `FINDINGS_FILE_INVALID`, `UNKNOWN_REVIEWER`, `EXAMINED_FILES_EMPTY`, `DUPLICATE_FINDING_ID`, `SECURITY_FINDING_UNPROVEN`, `FINDINGS_HEAD_MISMATCH`, `FINDINGS_BASE_MISMATCH`, `EXAMINED_OUTSIDE_DIFF`\), until it passes\. For `HEAD_MISMATCH`, `WORKTREE_DIRTY`, `EMPTY_DIFF`, `DIFF_UNRESOLVED` or any other code that is not about the file's content, do not edit the file: stop and report the code to the session that dispatched you, which owns the range and the tree\./
    );
    expect(receipt).not.toMatch(/Correct the file and run it again until it passes/);
  });
  it('the brief paragraph says the same', () => {
    expect(md()).toMatch(
      /and to run `harness check-review-receipt --findings <file> --base <base> --head <head>` on the file before returning, correcting the file only for a code about its content and otherwise stopping to report the code \(Reviewer findings files, self-check\)/
    );
  });
});

describe('unit 1 review round 4, fix 3: a standalone review is of the checked-out head', () => {
  it('Argument Resolution checks out the range end and replaces a start that is not an ancestor', () => {
    expect(section(md(), '## Argument Resolution')).toMatch(
      /A standalone review reviews the checked-out HEAD: when the range's end is not HEAD \(a PR by number, or a range such as `abc123\.\.def456`\), check that end out first, in a worktree of its own \(`git worktree add <dir> <end>`\), and run the review there\. When the range's start is not an ancestor of its end \(`git merge-base --is-ancestor <start> <end>` exits 1, as for `origin\/main\.\.HEAD` after main moved past the fork point\), the base is not the range's start: it is the merge base with the default branch that `harness review-tier --moment standalone` prints on its `Review base:` line\./
    );
  });
  it('the tier paragraph takes the standalone base after that resolution', () => {
    expect(md()).toMatch(
      /A standalone review takes its `diff\.base` from the range it reviews, resolved as Argument Resolution says \(its end checked out, a start that is not an ancestor of the end replaced by the merge base\): a `commit-range` argument names that range, and its first commit is the base\./
    );
  });
  it('a standalone gate that fails on the range stops instead of re-running', () => {
    expect(section(md(), '### Review Receipt')).toMatch(
      /For a standalone review, `HEAD_MISMATCH`, `DIFF_BASE_NOT_ANCESTOR`, `DIFF_UNRESOLVED` and `EMPTY_DIFF` are not re-run: the range was resolved wrongly or is empty\. Stop and report the code; a later run resolves the range again as Argument Resolution says\. Resolving a range again after it was resolved wrongly is not narrowing it to pass\./
    );
  });
});

describe('unit 1 review round 4, fix 9: the dispatched-mode arguments carry the base', () => {
  it('skill.yaml declares base beside head', () => {
    const args = (
      parseYaml(readFileSync(resolve(SKILL_DIR, 'skill.yaml'), 'utf-8')) as {
        cli: { args: Array<{ name: string; description: string }> };
      }
    ).cli.args;
    const names = args.map((a) => a.name);
    expect(names.indexOf('base')).toBe(names.indexOf('head') - 1);
    expect(args.find((a) => a.name === 'base')?.description).toBe(
      "The reviewed range's base as a 40-character sha, named with review-dir; written as base in the findings file"
    );
  });
  it('Argument Resolution names the base and head arguments', () => {
    expect(section(md(), '## Argument Resolution')).toMatch(
      /The brief also names the `moment`, the reviewed `base` and `head` \(the `base` and `head` arguments, each a 40-character sha, written as `base` and `head` in your findings file\) and your reviewer id\./
    );
  });
});

describe('unit 1 review round 4, fixes 6-8: the spec, changeset and docs match the gate', () => {
  const ROOT = resolve(SKILL_DIR, '..', '..', '..', '..');
  const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf-8');
  const SPEC = 'docs/changes/shift-left-pipeline-fidelity/proposal.md';
  const GATE_DOCS = [
    SPEC,
    'AGENTS.md',
    'docs/knowledge/core/review-receipts.md',
    'docs/knowledge/decisions/0139-review-receipts-are-claims-recomputed-by-gates.md',
  ];
  it('the spec types the findings file base and names the round 3-4 codes', () => {
    const spec = read(SPEC);
    expect(spec).toMatch(
      /interface ReviewerFindingsFile \{[^}]*\n {2}base: string; \/\/ the base of the range the reviewer was given; must equal the receipt's diff\.base/
    );
    for (const code of [
      'FINDINGS_BASE_MISMATCH',
      'TARGET_OWN_BRANCH',
      'RECEIPT_OUTSIDE_REPO',
      'FINDINGS_PATH_INVALID',
      'GATE_ERROR',
    ])
      expect(spec, code).toContain(`\`${code}\``);
    expect(spec).toMatch(/or while the review is standalone \(always computed `full`/);
    expect(spec).toMatch(/\| Unit 1 review rounds 3 and 4: a findings file carries `base`/);
  });
  // This used to read the changeset, which `changeset version` deletes. The
  // rules it checked are asserted on the durable docs that state them instead.
  it('the gate docs state the worktree rule, the findings base and the target rule', () => {
    for (const doc of [...GATE_DOCS, 'agents/skills/claude-code/harness-code-review/SKILL.md']) {
      const text = read(doc);
      expect(text, doc).toMatch(
        /another\s+worktree[^.]*`RECEIPT_OUTSIDE_REPO`|`RECEIPT_OUTSIDE_REPO`[^.]*another\s+worktree/
      );
      expect(text, doc).toContain('`FINDINGS_BASE_MISMATCH`');
      expect(text, doc).toContain('`TARGET_OWN_BRANCH`');
      expect(text, doc).not.toMatch(/whatever the caller's directory/);
    }
  });
  it('every doc with the gate list documents the empty-phase (or empty-final) exit', () => {
    for (const doc of GATE_DOCS)
      expect(read(doc), doc).toMatch(
        /without\s+a\s+passing\s+receipt,\s+a\s+human\s+override,\s+or\s+a\s+recorded\s+empty-phase\s+\(or\s+empty-final\)\s+skip/
      );
  });
  it('the SHA-256 object format is stated as unsupported', () => {
    for (const doc of ['AGENTS.md', 'docs/knowledge/core/review-receipts.md'])
      expect(read(doc), doc).toMatch(/SHA-256 object format (?:are|is) not\s+supported/);
  });
});

describe('unit 4: pre-merge-brief reads the stamp back from the PR body', () => {
  const SKILLS = resolve(SKILL_DIR, '..', '..');
  const brief = (platform = 'claude-code') =>
    readFileSync(resolve(SKILLS, platform, 'pre-merge-brief', 'SKILL.md'), 'utf-8');
  const yamlOf = (platform: string) =>
    readFileSync(resolve(SKILLS, platform, 'pre-merge-brief', 'skill.yaml'), 'utf-8');
  type Yaml = { cli: { args: Array<{ name: string; description: string }> } };
  it('names seven sections in the order the command prints them', () => {
    expect(brief()).toContain(
      'the seven-section brief (marker + header, then Diff summary → Review verdict → **Review provenance** → **Signal status** → Outcome evaluation → Guardian diff-coverage → **👀 Worth your eyes**)'
    );
    expect(brief()).not.toMatch(/six-section/);
  });
  it('says the section is the PR body unverified, and what unavailable means', () => {
    const text = brief();
    expect(text).toContain(
      'always opens the section with the line `_As stated in the PR body by its author; not verified by CI (review receipts are machine-local)._`'
    );
    expect(text).toMatch(
      /A body with no stamp, or with the renderer's own no-review stamp, reads `no pipeline review recorded`/
    );
    expect(text).toContain(
      'A stamp that was found but none of whose lines could be read (a stamp from another harness version, say) reads `A stamp was found but none of its lines could be read (N dropped); it may come from another harness version.`'
    );
    expect(text).toMatch(
      /A body that could not be read \(`gh` failed, or replied with something that is not a pull request\) reads `unavailable \/ not configured`, which is a different statement: it does not say no review ran/
    );
    expect(text).toContain('[--pr <number>]');
    expect(text).toMatch(/`--pr <number>` \(the PR to read and comment on/);
  });
  it('states the strict --pr rule, how a stamp is recognised and the three unread states', () => {
    const text = brief();
    expect(text).toMatch(
      /digits only, so `#12`, `0` or `007` exits 1 with `--pr must be a pull request number \(digits only\)` and nothing is read or posted/
    );
    expect(text).toContain(
      'opens with the heading `### Review provenance` outside HTML comments, code blocks and raw HTML blocks'
    );
    for (const state of ['`conflicting`', '`too-large`', '`ambiguous` with its reason'])
      expect(text, state).toContain(state);
    expect(text).toContain('never `no pipeline review recorded` and never a pass');
    expect(text).toContain('`N line(s) of the stamp are over its size bounds and are not shown.`');
    expect(text).toContain(
      "it compares the PR head with the head the `final-all` row reviewed (its Diff cell), whatever that row's Gate cell says"
    );
    expect(text).toContain(
      "`The PR head is <sha>; this stamp's final review is at <sha> (gate: <gate>). Commits after <sha> are not covered.`"
    );
    expect(text).toContain('A stamp with no `final-all` row states no final review of the PR');
    expect(text).not.toMatch(/no row of this stamp passed at it/);
    expect(text).toMatch(
      /a brief still longer than 60,000 characters is cut at a line end, section by section/
    );
    expect(text).toContain('the Review provenance section is never cut');
    expect(text).toMatch(/show 50 items and then `\+N more`/);
    expect(text).not.toMatch(/the last such pair is read|Only the last complete marker pair/);
  });
  it('declares pr in all four platform copies, which are identical', () => {
    const canonical = yamlOf('claude-code');
    const pr = (parseYaml(canonical) as Yaml).cli.args.find((a) => a.name === 'pr');
    expect(pr?.description).toMatch(/digits only/);
    expect(pr?.description).toMatch(/Any other value exits 1/);
    for (const platform of ['cursor', 'gemini-cli', 'codex']) {
      expect(yamlOf(platform), platform).toBe(canonical);
      expect(brief(platform), platform).toBe(brief());
    }
  });
  it('no description in skill.yaml holds an angle bracket (it would reach generated docs)', () => {
    for (const a of (parseYaml(yamlOf('claude-code')) as Yaml).cli.args)
      expect(a.description, a.name).not.toMatch(/[<>]/);
  });
});
