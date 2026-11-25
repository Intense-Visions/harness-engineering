// agents/skills/tests/review-attribution-skills.test.ts
//
// Shift-left pipeline fidelity, unit 5: the skills record attribution, and say what it measures.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

const SKILLS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'claude-code');
const read = (skill: string, file: string) => readFileSync(resolve(SKILLS, skill, file), 'utf-8');
const autopilot = () => read('harness-autopilot', 'SKILL.md');
const codeReview = () => read('harness-code-review', 'SKILL.md');
const flat = (text: string) => text.replace(/\s+/g, ' ');

describe('harness-autopilot records attribution after a passing gate, once dismissals are settled', () => {
  it('REVIEW step 7 records the phase review after the dismissals, never for a failed or overridden gate', () => {
    const text = autopilot();
    expect(text).toContain('**7. Settle dismissals, then record attribution.**');
    expect(text).toContain(
      'Then, when the gate of step 6 passed (never for a failed or overridden gate), record attribution: `harness review-attribution record --receipt {sessionDir}/reviews/phase-{N}`.'
    );
    expect(text.indexOf('**7. Settle dismissals')).toBeLessThan(
      text.indexOf('record attribution: `harness review-attribution record')
    );
    expect(text).toContain(
      'When the gate passes, attribution is recorded in step 7, after the dismissals are settled, and only then.'
    );
  });
  it('FINAL_REVIEW step 4 records the final review after its dismissals', () => {
    const text = autopilot();
    expect(text).toContain('4. Settle dismissals, record attribution, then set the status.');
    expect(text).toContain(
      'When the gate of step 3 passed (never for a failed or overridden gate), record attribution now: `harness review-attribution record --receipt {sessionDir}/reviews/final-all`'
    );
    expect(text).toContain(
      'When the gate passes, attribution is recorded in step 4, after the dismissals are settled, and only then.'
    );
  });
  it('an overridden gate records nothing, in REVIEW and in FINAL_REVIEW', () => {
    const sentence =
      'An overridden gate records nothing in the attribution log: do not run `review-attribution record` for it.';
    expect(autopilot().split(sentence)).toHaveLength(3);
  });
  it('the dispatching session records attribution; a dispatched reviewer and a failed mechanical phase do not', () => {
    const text = autopilot();
    expect(text).toContain(
      'The session that dispatched it (this one) writes `receipt.json`, runs the gate and records attribution;'
    );
    expect(text).toContain(
      'Write no receipt.json, run no receipt gate and record no attribution: the dispatching session does.'
    );
    expect(text).toContain(
      'In every case write no `receipt.json`, do not run `harness check-review-receipt`, do not run `review-attribution record`, and record no `kind: "gate"` decision'
    );
  });
  it('dismissed findings and hook findings stay out of the log', () => {
    const text = autopilot();
    expect(text).toContain(
      'The attribution log leaves such a finding out when it is recorded after the dismissal (REVIEW step 7) and logs only how many were left out.'
    );
    expect(text).toContain(
      "and the gate, the stamp's Blocking column and the attribution log never read it."
    );
  });
  // adversarial-done-commits-starve-measure: DONE commits nothing to the PR branch after the stamp.
  it('DONE commits nothing to the PR branch after the stamp, and says why the measure needs it', () => {
    const text = flat(autopilot());
    expect(text).toContain(
      'This skill makes no commit of its own in DONE, and steps 5 to 7 commit nothing to the PR branch'
    );
    expect(text).toContain(
      'leave the learnings and any roadmap change uncommitted on the PR branch'
    );
    expect(text).toMatch(/recorded as `stamp-stale` and the PR drops out of the per-PR measure/);
    expect(text).toMatch(
      /A merge of the base branch into the PR branch \(GitHub's "Update branch"\) is not such a commit/
    );
  });
  it('lists the attribution log among the files it writes, and skill run never loads it', () => {
    const yaml = read('harness-autopilot', 'skill.yaml');
    const files = (parseYaml(yaml) as { state: { files: string[] } }).state.files;
    expect(files).toContain('.harness/metrics/review-attribution.jsonl');
    expect(yaml).toMatch(/neither does a\n\s*# `\.jsonl` file such as the attribution log/);
  });
});

describe('harness-code-review: Record attribution', () => {
  it('one rule: record after a passing gate, and a standalone review once more after a stop', () => {
    expect(codeReview()).toContain(
      '**Record attribution.** One rule: run `harness review-attribution record --receipt <review directory>` after a passing gate. For a standalone review, also run it once after a failing gate that the human answered with `stop`, so the run is logged as not measured.'
    );
  });
  it('dispatched mode records nothing; a run that owns its review records its own', () => {
    const text = codeReview();
    expect(text).toContain(
      'Write no `receipt.json`, do not run the receipt gate and do not run `harness review-attribution record`; the dispatching session does all three. Otherwise this run owns the review: it writes its own receipt, gates it and records attribution'
    );
    expect(text).toContain(
      'the session that dispatched it writes the receipt, gates it and records attribution; a run given none owns its review'
    );
  });
  // compliance-standalone-label-length
  it('the standalone naming rule states the 200-character cap the label enforces', () => {
    expect(flat(codeReview())).toContain(
      'the whole name is at most 200 characters, so cut a long branch name to fit (a name over 200 characters is no review label: `harness review-attribution record` records nothing for it and exits 1)'
    );
  });
  it('the five stamp states, as core decides them', () => {
    const text = flat(codeReview());
    expect(text).toMatch(
      /- `stamped`: the stamp describes the commit this review read, and that commit is the PR head\./
    );
    expect(text).toMatch(/and the review's head is the PR head\./);
    expect(text).toMatch(
      /- `stamp-stale`: the one passing or overridden `final-all` row does not describe the reviewed commit/
    );
    expect(text).toMatch(/or this review read another commit than the PR head\./);
    expect(text).toMatch(
      /- `stamp-incomplete`: a stamp was read and it has no `final-all` row, more than one/
    );
    expect(text).toMatch(
      /- `unstamped`: `gh` answered, and the branch has no PR or the PR body has no stamp\./
    );
    expect(text).toMatch(
      /- `unknown`: the PR could not be read .*or the body's stamp was not read \(`ambiguous`, `conflicting` or `too-large`\)\. This is not `unstamped`\./
    );
    expect(text).toMatch(
      /ranked `unknown`, `unstamped`, `stamp-incomplete`, `stamp-stale`, `stamped`, and it only ever upgrades/
    );
  });
  it('the report: full standalone reviews of stamped PRs, one union per reviewed head, and what is left out', () => {
    const text = flat(codeReview());
    expect(text).toMatch(
      /prints the per-PR measure for \*\*`full`\*\* standalone reviews of `stamped` PRs only, per reviewed head: two full reviews of one PR head under two labels/
    );
    for (const count of [
      'standalone reviews recorded as unstamped',
      'standalone reviews of PRs with a stale stamp',
      'standalone reviews of PRs with an incomplete stamp',
      'standalone reviews with unknown stamp state',
      'standalone reviews not measured',
      'merged runs',
      'merged reviews',
      'later runs not measured',
      'earlier runs not measured',
      'incomplete runs',
    ]) {
      expect(text).toContain(`\`${count}\``);
    }
  });
  it('the log lives in the main worktree, and a bare repository has none', () => {
    const text = flat(codeReview());
    expect(text).toContain(
      '`.harness/metrics/review-attribution.jsonl` in the main worktree of the repository: every linked worktree and every subdirectory of one clone writes the same file.'
    );
    expect(text).toMatch(
      /in a worktree of a bare repository \(which has no main worktree\), the command fails with exit 1 and writes nothing/
    );
  });
  it('the measure errs high, and says why', () => {
    expect(flat(codeReview())).toMatch(/The per-PR count therefore errs high, never low\./);
  });
  it('lists the log among the files it writes, and the review-dir input says who records attribution', () => {
    const yaml = read('harness-code-review', 'skill.yaml');
    expect(yaml).toContain('    - .harness/metrics/review-attribution.jsonl');
    expect(yaml).toContain(
      'the dispatching session writes the receipt, gates it and records attribution'
    );
  });
  it('Harness Integration names the record and report commands', () => {
    expect(codeReview()).toMatch(
      /- \*\*`harness review-attribution record`\*\* — after a passing gate.*A standalone run is recorded as `stamped`, `stamp-stale`, `stamp-incomplete`, `unstamped` or `unknown`/
    );
  });
});
