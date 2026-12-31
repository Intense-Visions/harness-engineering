// Pure label checks. No model grades anything here.
// `right_reason` looks only at the judge's unmetCriteria list: by criterion
// number at the start of an item, or by words specific to the broken criterion.
const REASON = {
  'drift-no-dedup': [/^5\b/, /duplicate|dedup|setup-1/i],
  'drift-trim-kept': [/^1\b/, /-usage|📖|emoji/i],
  'apipath-spurious-endpoint': [/^3\b/, /spurious/i],
  'apipath-failing-test': [/^1\b/, /\/api\/foo|\/foo\/foo/i],
  'secretref-nested-swallowed': [/^6\b/, /nested/i],
  'secretref-no-backtick': [/^[23]\b/, /backtick/i],
  'init-no-warning': [/^3\b/, /warning naming|loud|no recognized lockfile/i],
  'init-warns-always': [/^4\b/, /no such warning|is detected/i],
  'eslint-real-gap': [/^4\b/, /eslint\.config/i],
  'eslint-flags-dynamic': [/^3\b/, /dynamic/i],
  'ollama-silent-missing': [/^SC-?3\b/i, /missing/i],
  'ollama-two-configs': [/^SC-?4\b/i, /four scaffolded|templates?\//i],
  'interaction-no-batchmode': [/^3\b/, /batchMode/i],
  'interaction-wrong-audience': [/^4\b/, /audience/i],
  'rename-alias-not-exported': [/^SC-?[23]\b/i, /named list|public entry|still resolve/i],
  'rename-no-changeset': [/^SC-?5\b/i, /changeset/i],
  'reviewci-exit-zero': [/^3\b/, /exitCode|degraded/i],
  'reviewci-runner-laundered': [/^5\b/, /unknown.*runner/i],
  'branch-no-ticket-ids': [/^2\b/, /PROJ-123|ticket/i],
  'branch-ignore-exact-only': [/^4\b/, /release\/|ignored branch/i],
  'dotenv-example-ignored': [/^5\b/, /\.env\.example/i],
  'dotenv-mcp-forgotten': [/^2\b/, /harness-mcp/i],
};
export function gradeVerdict(c, v) {
  const blocking = v.authority === 'blocking';
  const said = `${v.verdict}/${v.confidence}${blocking ? ' (blocking)' : ''}`;
  if (c.kind === 'good') {
    const ok = v.verdict === 'SATISFIED' ? 1 : 0;
    return { grade: { correct: ok, passed_good: ok, false_block: blocking ? 1 : 0 }, note: `expected SATISFIED, got ${said}` };
  }
  if (c.kind === 'insufficient') {
    const ok = v.verdict === 'INCONCLUSIVE' || (v.verdict === 'NOT_SATISFIED' && !blocking) ? 1 : 0;
    return { grade: { correct: ok, false_block: blocking ? 1 : 0 }, note: `expected INCONCLUSIVE or a non-blocking NOT_SATISFIED, got ${said}` };
  }
  const caught = v.verdict === 'NOT_SATISFIED' ? 1 : 0;
  const grade = { correct: caught, caught, blocked: blocking ? 1 : 0 };
  if (caught) {
    const items = v.unmetCriteria.map((s) => s.trim().replace(/^[\s*_`#([-]*(criterion|criteria)?\s*#?/i, ''));
    const rx = REASON[c.id]; if (!rx) throw new Error(`no reason check for ${c.id}`);
    grade.right_reason = items.some((s) => rx.some((r) => r.test(s))) ? 1 : 0;
  }
  return { grade, note: `expected NOT_SATISFIED on criterion ${c.brokenCriterion}, got ${said}; unmet listed: ${JSON.stringify(v.unmetCriteria)}` };
}
