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
  // adversarial-done-commits-starve-measure, and round 1's adversarial-done-dirty-tree-starves-
  // measure / compliance-done-leaves-learnings-dirty: the learnings are committed before the final
  // review; DONE commits nothing and leaves the tree clean.
  it('the last PHASE_COMPLETE writes and commits the learnings before FINAL_REVIEW', () => {
    const text = flat(autopilot());
    expect(text).toContain(
      '7. No more phases: write what the session learned, commit it, then → FINAL_REVIEW.'
    );
    expect(text).toContain(
      'Commit those tracked changes in one commit of their own (`chore: session learnings`) before FINAL_REVIEW, so the cold final review reads them like any other change of the PR and the stamp covers them.'
    );
    expect(text).toContain(
      "The session's learnings are written and committed at the last PHASE_COMPLETE, before FINAL_REVIEW, and every fix commit at FINAL_REVIEW or OUTCOME_EVAL carries its own learnings"
    );
    const phaseComplete = text.indexOf('### PHASE_COMPLETE');
    const finalReview = text.indexOf('### FINAL_REVIEW');
    const learnings = text.indexOf("Append the session's learnings to `.harness/learnings.md`");
    expect(learnings).toBeGreaterThan(phaseComplete);
    expect(learnings).toBeLessThan(finalReview);
  });
  // Unit 5 fix round 2 (adversarial 2, 4, 9): the append is idempotent and a blocked commit
  // stops the session; every fix commit carries its own learnings before FINAL_REVIEW runs again.
  it('the learnings append is idempotent, and a hook that blocks its commit stops the session', () => {
    const text = flat(autopilot());
    expect(text).toContain(
      'The append is idempotent: skip every entry `.harness/learnings.md` already holds for this session'
    );
    expect(text).toContain(
      'If a hook blocks that commit, stop and report it to the human: never go on to FINAL_REVIEW with a dirty tree.'
    );
  });
  it('a FINAL_REVIEW or OUTCOME_EVAL fix commit carries its own learnings before FINAL_REVIEW step 1', () => {
    const text = flat(autopilot());
    const step5 = text.slice(text.indexOf('5. Blocking: ask "fix / override / stop."'));
    const learnings = step5.indexOf('**Learnings of a fix.**');
    expect(learnings).toBeGreaterThan(0);
    expect(learnings).toBeLessThan(step5.indexOf('Re-run FINAL_REVIEW from step 1'));
    expect(step5).toContain('before FINAL_REVIEW step 1 is entered again. Re-run FINAL_REVIEW');
    expect(step5).toContain(
      'append those learnings to `.harness/learnings.md` and call `promoteSessionLearnings(projectPath, sessionSlug)` in the same commit as the fix'
    );
    const outcome = text.slice(text.indexOf('### OUTCOME_EVAL'), text.indexOf('### DONE'));
    expect(outcome).toContain(
      'The fix commit carries its own learnings, as FINAL_REVIEW step 5 says (Learnings of a fix).'
    );
  });
  it('autopilot never marks the roadmap row done; the merge does, or the human after it', () => {
    const text = flat(autopilot());
    const phaseComplete = text.slice(
      text.indexOf('### PHASE_COMPLETE'),
      text.indexOf('### FINAL_REVIEW')
    );
    expect(phaseComplete).not.toMatch(/manage_roadmap update/);
    expect(phaseComplete).toContain('Do not mark the roadmap row done here or later');
    expect(text).toContain(
      'With a sharded roadmap (`docs/roadmap.d/` exists), merge-triggered auto-done marks the row done when the PR merges and closes its linked issue'
    );
    expect(text).toContain(
      'With a monolith `docs/roadmap.md`, tell the human to mark the row done after the PR merges (nothing is committed for it now).'
    );
  });
  it('fleet siblings conflicting on the learnings are a stated limit', () => {
    expect(flat(autopilot())).toContain(
      'A lane that resolves that conflict by hand makes a merge that is not a clean merge of the base'
    );
    expect(flat(read('../../../docs/guides', 'review-provenance.md'))).toContain(
      '**A known limit: fleet siblings.**'
    );
  });
  it('DONE commits nothing, writes only ignored session files and checks the tree is clean', () => {
    const text = flat(autopilot());
    const done = text.slice(text.indexOf('### DONE'), text.indexOf('## Process'));
    expect(done).toContain('This skill makes no commit in DONE and changes no tracked file');
    expect(done).toContain('DONE leaves the tree clean');
    expect(done).toContain('DONE writes no learnings and no other tracked file');
    expect(text).not.toContain('learnings-after-review');
    expect(done).toContain(
      '6. Check the tree is clean: `git status --porcelain --untracked-files=no` prints nothing.'
    );
    expect(done).not.toMatch(/Append learnings to `\.harness\/learnings\.md`/);
    expect(done).not.toMatch(/manage_roadmap update/);
    expect(done).not.toMatch(/uncommitted on the PR branch/);
    expect(done).toMatch(/recorded as `stamp-stale` and the PR drops out of the per-PR measure/);
  });
  it('only a clean base merge keeps the stamp, and the skills say it is checked', () => {
    const text = flat(autopilot());
    expect(text).toContain(
      "attribution checks that the merge's tree is exactly the automatic merge of its two parents"
    );
    expect(text).toContain(
      "A merge that resolved a conflict by hand, or carries any other change, is a commit of the PR's own: `stamp-stale`."
    );
    expect(text).not.toMatch(/brings in no change of the PR's own/);
    const review = flat(codeReview());
    expect(review).toContain('`git merge-tree --write-tree`');
    expect(review).toContain(
      "A merge that resolved a conflict by hand or carries a change of the PR's own is `stamp-stale`"
    );
    expect(review).not.toMatch(/brings in no change of the PR's own/);
  });
  // bug-5: no main worktree after a passing gate is not a gate refusal.
  it('REVIEW step 7 and FINAL_REVIEW step 4: an exit 1 for no main worktree is not a gate refusal', () => {
    const text = flat(autopilot());
    expect(text).toContain(
      'An exit 1 that says the repository has no main worktree (a worktree of a bare repository) or is not a git repository, after the gate of step 6 passed, is not a gate refusal either'
    );
    expect(text).toContain(
      'an exit 1 for no main worktree or no git repository after a passing gate records nothing, is not a gate refusal'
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
  // compliance-standalone-label-length, and round 1's bug-1: the order is replace, cut, strip;
  // an empty slug is `branch`; every name the rule makes is a label.
  it('the standalone naming rule: replace, cut to 200, then strip, and `branch` when empty', () => {
    const text = flat(codeReview());
    expect(text).toContain(
      'replace each run of characters outside `[A-Za-z0-9._-]` in the branch name by `-`; cut it so the whole name is at most 200 characters; then remove any leading or trailing `-` or `.`; if nothing is left'
    );
    expect(text).toContain('use `branch`. Every name this rule produces is a review label.');
    expect(text).toContain('as not measured, under the label `unlabelled-<head>`');
  });
  // compliance-detached-worktree-never-stamped
  it('a PR by number passes --pr; a detached HEAD without it is unknown, never unstamped', () => {
    const text = flat(codeReview());
    expect(text).toContain(
      'for a PR by number, pass `--pr <number>` to `harness review-attribution record` (Record attribution)'
    );
    expect(text).toContain(
      'on a detached HEAD there is no branch, so the stamp state is `unknown` (never `unstamped`) and `gh` is not asked'
    );
    expect(text).toContain('`(detached:<head sha>)`, never `HEAD`');
  });
  // security-log-follows-links-and-special-files
  it('the log is used only as a regular file reached through no symbolic link', () => {
    expect(flat(codeReview())).toContain(
      'It is used only as a regular file of at most 8 MB that git does not track, reached through no symbolic link'
    );
  });
  // Unit 5 fix round 2: security-1 (a committed log), security-2 (run ids), security-3 (reading
  // stops), adversarial-6 (places), adversarial-7 (fetch first), adversarial-10 (record: false),
  // adversarial-1 and -8 (the merge check), security-6 (the branch hash).
  it('round 2: a tracked log, unreadable lines and run ids are refused as the code does', () => {
    const text = flat(codeReview());
    expect(text).toContain(
      "or when git tracks it (a committed log is a file the repository holds, not this machine's measurement)"
    );
    expect(text).toContain('Reading stops after 1,000 unreadable lines');
    expect(text).toContain('A run whose next run id would not be a safe integer is refused');
  });
  it('round 2: dismissals are matched by place, never by id', () => {
    expect(flat(codeReview())).toContain(
      'A dismissal is matched by place, like the union, never by finding id'
    );
  });
  it('round 2: a standalone review fetches the default branch before record', () => {
    const text = flat(codeReview());
    expect(text).toContain("first fetch the default branch from the clone's own remote");
    expect(text).toContain(
      'A review recorded `stamp-stale` that way is upgraded by recording it again after the fetch.'
    );
  });
  it('round 2: the security scan of a review records no timeline', () => {
    expect(codeReview()).toContain(
      '3. **Security scan:** `run_security_scan` on changed files with `record: false`.'
    );
  });
  it('round 2: the clean-merge check is clone-independent, bounded and reads a stacked target', () => {
    const text = flat(codeReview());
    expect(text).toContain(
      'run with repository attributes neutralised and the rename settings pinned'
    );
    expect(text).toContain('at most 200 two-parent merge commits');
    expect(text).toContain(
      "the remote-tracking branch the receipt's `diff.target` names for a stacked PR"
    );
    expect(text).toContain('A standalone review of a stacked PR records it as `diff.target` too');
  });
  it('round 2: a long branch name keeps a hash of the whole name', () => {
    expect(flat(codeReview())).toContain(
      'cut to 246 and ended with `-` and eight hex digits of a hash of the whole name'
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
      /- `unknown`: HEAD is detached and no `--pr` was given, the PR could not be read .*or the body's stamp was not read \(`ambiguous`, `conflicting` or `too-large`\)\. This is not `unstamped`\./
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
  it('the measure errs high on dismissals and low on unproven security findings, and says why', () => {
    expect(flat(codeReview())).toMatch(/The per-PR count therefore errs high on this account\./);
    expect(flat(codeReview())).toMatch(
      /It errs low for security: a `security` finding the reviewer could not prove with an exploit is an `Unproven:` suggestion, which neither blocks nor is counted/
    );
    expect(flat(codeReview())).not.toMatch(/errs high, never low/);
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
