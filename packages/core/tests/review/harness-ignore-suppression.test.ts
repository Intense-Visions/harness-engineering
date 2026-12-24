import { describe, it, expect } from 'vitest';
import { runSecurityAgent } from '../../src/review/agents/security-agent';
import { validateFindings } from '../../src/review/validate-findings';
import { buildExclusionSet } from '../../src/review/exclusion-set';
import type { ContextBundle, ContextFile, ReviewFinding } from '../../src/review/types';

/**
 * Regression for #1302 — the heuristic review path must honor `// harness-ignore
 * SEC-XXX-NNN` annotations exactly as the mechanical/SecurityScanner path does.
 *
 * Scenario: the workspace already reviewed and justified a security finding with
 * a `harness-ignore` annotation. The mechanical SecurityScanner drops it (so it
 * is absent from the ExclusionSet — modelled here by an empty exclusion set).
 * The heuristic security agent re-scans the raw pattern and must NOT re-report
 * the annotated finding, while an un-annotated finding on another line survives.
 */

const projectRoot = '/project';

// Line 3 (safe) carries a prior-line harness-ignore for SEC-INJ-002 (SQL concat).
// Line 4 (unsafe) has the identical injection shape but no annotation.
const FILE_PATH = 'src/db.ts';
const FILE_CONTENT = [
  /* 1 */ 'export function buildQueries(userName: string, adminName: string) {',
  /* 2 */ '  // harness-ignore SEC-INJ-002: values are parameterized upstream, reviewed 2026-08',
  /* 3 */ '  const safe = query("SELECT id FROM users WHERE name = " + userName);',
  /* 4 */ '  const unsafe = query("SELECT id FROM admins WHERE name = " + adminName);',
  /* 5 */ '  return [safe, unsafe];',
  /* 6 */ '}',
  '',
].join('\n');

function makeBundle(): ContextBundle {
  const changed: ContextFile = {
    path: FILE_PATH,
    content: FILE_CONTENT,
    reason: 'changed',
    lines: FILE_CONTENT.split('\n').length,
  };
  return {
    domain: 'security',
    changeType: 'feature',
    changedFiles: [changed],
    contextFiles: [],
    commitHistory: [],
    diffLines: changed.lines,
    contextLines: 0,
  };
}

describe('#1302 heuristic path honors harness-ignore', () => {
  it('the security agent detects both SQL-injection lines at base', () => {
    const findings = runSecurityAgent(makeBundle());
    const sql = findings.filter((f) => f.cweId === 'CWE-89');
    // Sanity: the heuristic detector fires on both concat lines (3 and 4).
    expect(sql.map((f) => f.lineRange[0]).sort()).toEqual([3, 4]);
  });

  it('drops the annotated finding but keeps the un-annotated one through VALIDATE', async () => {
    const rawFindings: ReviewFinding[] = runSecurityAgent(makeBundle());

    const changedFileContents = new Map<string, string>([[FILE_PATH, FILE_CONTENT]]);

    const validated = await validateFindings({
      findings: rawFindings,
      // Mechanical path already suppressed SEC-INJ-002 via the annotation, so it
      // is NOT present in the exclusion set — this is the exact bug condition.
      exclusionSet: buildExclusionSet([]),
      projectRoot,
      changedFileContents,
    });

    const sqlLines = validated.filter((f) => f.cweId === 'CWE-89').map((f) => f.lineRange[0]);

    // Annotated line 3 must be suppressed; un-annotated line 4 must survive.
    expect(sqlLines).not.toContain(3);
    expect(sqlLines).toContain(4);
  });
});

/**
 * The hardcoded-secret heuristic must carry the scanner rule its line actually
 * matches, so the annotation the scanner honors silences it on the review floor
 * too. It used to be tagged SEC-SEC-001 (the AWS access key rule), so the
 * scanner's own SEC-SEC-002 annotation on `DEFAULT_API_KEY = 'lm-studio'`
 * (packages/orchestrator/src/agent/local-model-resolver.ts) never matched and
 * the floor reported a critical on every PR touching that file.
 */
describe('hardcoded-secret findings honor the scanner rule their annotation names', () => {
  const SECRET_FILE = 'src/config.ts';
  // Lines are spaced by blank lines: an annotation also covers the line BELOW
  // it (the scanner's prior-line convention), so adjacent fixtures would bleed.
  const SECRET_CONTENT = [
    /* 1 */ "const DEFAULT_API_KEY = 'lm-studio'; // harness-ignore SEC-SEC-002: LM Studio documented no-auth placeholder, not a real secret",
    /* 2 */ '',
    /* 3 */ "const REAL_API_KEY = 'sk_live_9f8e7d6c5b4a39281706';",
    /* 4 */ '',
    /* 5 */ "const WRONG_RULE_API_KEY = 'zq81mfh3kd9qwe7'; // harness-ignore SEC-SEC-001: wrong rule for this line",
    /* 6 */ '',
    /* 7 */ "const BARE_API_KEY = 'pq72nfj4le0rty8'; // harness-ignore",
    /* 8 */ '',
    /* 9 */ '// harness-ignore SEC-SEC-002: fixture value, reviewed',
    /* 10 */ "const ABOVE_API_KEY = 'mn63bvc2xz5lkj9';",
    /* 11 */ '',
    /* 12 */ "const DB_PASSWORD = 'hunter2hunter2'; // harness-ignore SEC-SEC-004: local dev database only",
    /* 13 */ '',
    /* 14 */ "const NO_REASON_API_KEY = 'rt94gkm5np1uio7'; // harness-ignore SEC-SEC-002",
    /* 15 */ '',
    /* 16 */ "const EMPTY_REASON_API_KEY = 'vb27hjk8wq3asd6'; // harness-ignore SEC-SEC-002:",
    '',
  ].join('\n');

  function secretBundle(): ContextBundle {
    const changed: ContextFile = {
      path: SECRET_FILE,
      content: SECRET_CONTENT,
      reason: 'changed',
      lines: SECRET_CONTENT.split('\n').length,
    };
    return {
      domain: 'security',
      changeType: 'feature',
      changedFiles: [changed],
      contextFiles: [],
      commitHistory: [],
      diffLines: changed.lines,
      contextLines: 0,
    };
  }

  async function validatedSecretLines(): Promise<number[]> {
    const validated = await validateFindings({
      findings: runSecurityAgent(secretBundle()),
      exclusionSet: buildExclusionSet([]),
      projectRoot,
      changedFileContents: new Map([[SECRET_FILE, SECRET_CONTENT]]),
    });
    return validated
      .filter((f) => f.cweId === 'CWE-798')
      .map((f) => f.lineRange[0])
      .sort((a, b) => a - b);
  }

  it('the detector fires on every secret line before VALIDATE (positive control)', () => {
    const lines = runSecurityAgent(secretBundle())
      .filter((f) => f.cweId === 'CWE-798')
      .map((f) => f.lineRange[0])
      .sort((a, b) => a - b);
    expect(lines).toEqual([1, 3, 5, 7, 10, 12, 14, 16]);
  });

  it('tags each finding with the scanner rule that matches its line', () => {
    const byLine = new Map(
      runSecurityAgent(secretBundle())
        .filter((f) => f.cweId === 'CWE-798')
        .map((f) => [f.lineRange[0], f.securityRuleId])
    );
    expect(byLine.get(1)).toBe('SEC-SEC-002');
    expect(byLine.get(12)).toBe('SEC-SEC-004');
  });

  it('silences only lines whose annotation names the matching rule', async () => {
    // 1: same-line SEC-SEC-002 (the lm-studio line), 10: prior-line SEC-SEC-002,
    // 12: same-line SEC-SEC-004 on a password. All suppressed.
    // 3: no annotation, 5: names the wrong rule, 7: names no rule,
    // 14 and 16: name the right rule but give no reason. All kept.
    expect(await validatedSecretLines()).toEqual([3, 5, 7, 14, 16]);
  });
});

/**
 * A line can match several scanner secret rules at once: `apiKey = "sk-ant-…"`
 * is both SEC-SEC-002 (generic assignment) and SEC-SEC-006 (Anthropic key). The
 * scanner reports each, so an annotation for one leaves the other reported. The
 * floor must agree: it silences the line only when every matching rule carries a
 * justified annotation, so a generic-placeholder annotation never silences a
 * real provider key.
 *
 * Provider tokens are assembled at runtime so no key-shaped literal sits in this
 * file for a secret scanner (or push protection) to trip on.
 */
describe('a line matching several scanner rules is silenced only when every one is annotated', () => {
  const ANTHROPIC = 'sk-ant-' + 'api03-' + 'Q'.repeat(30);
  const GITHUB = 'ghp' + '_' + 'R'.repeat(40);
  const FILE = 'src/keys.ts';
  const CONTENT = [
    /* 1 */ `const apiKey = "${ANTHROPIC}"; // harness-ignore SEC-SEC-002: placeholder`,
    /* 2 */ '',
    /* 3 */ `const ghToken = "${GITHUB}"; // harness-ignore SEC-SEC-002: placeholder`,
    /* 4 */ '',
    /* 5 */ '// harness-ignore SEC-SEC-002: placeholder',
    /* 6 */ `const accessToken = "${ANTHROPIC}";`,
    /* 7 */ '',
    /* 8 */ `const anthropicApiKey = "${ANTHROPIC}"; // harness-ignore SEC-SEC-006: test fixture`,
    /* 9 */ '',
    /* 10 */ '// harness-ignore SEC-SEC-002: documented fixture assignment',
    /* 11 */ `const fixtureApiKey = "${ANTHROPIC}"; // harness-ignore SEC-SEC-006: test fixture`,
    /* 12 */ '',
    // No scanner secret rule matches a bare `secret = "…"`: the floor treats it as SEC-SEC-002.
    /* 13 */ "const secret = 'abcdefghij12'; // harness-ignore SEC-SEC-002: fixture value",
    /* 14 */ '',
    /* 15 */ "const secret = 'klmnopqrst34'; // harness-ignore SEC-SEC-001: wrong rule",
    /* 16 */ '',
    // Same-line annotation without a reason wins over a justified one on the line above.
    /* 17 */ '// harness-ignore SEC-SEC-002: reviewed placeholder',
    /* 18 */ "const OTHER_API_KEY = 'uvwxyzab56cd'; // harness-ignore SEC-SEC-002",
    '',
  ].join('\n');

  function bundle(): ContextBundle {
    const changed: ContextFile = {
      path: FILE,
      content: CONTENT,
      reason: 'changed',
      lines: CONTENT.split('\n').length,
    };
    return {
      domain: 'security',
      changeType: 'feature',
      changedFiles: [changed],
      contextFiles: [],
      commitHistory: [],
      diffLines: changed.lines,
      contextLines: 0,
    };
  }

  const secretFindings = (findings: ReviewFinding[]) =>
    findings.filter((f) => f.cweId === 'CWE-798');

  it('the detector fires on every secret line before VALIDATE (positive control)', () => {
    const lines = secretFindings(runSecurityAgent(bundle()))
      .map((f) => f.lineRange[0])
      .sort((a, b) => a - b);
    expect(lines).toEqual([1, 3, 6, 8, 11, 13, 15, 18]);
  });

  it('tags the most specific rule and records every rule the line matches', () => {
    const byLine = new Map(
      secretFindings(runSecurityAgent(bundle())).map((f) => [f.lineRange[0], f])
    );
    expect(byLine.get(1)?.securityRuleId).toBe('SEC-SEC-006');
    expect(byLine.get(1)?.securityRuleIds).toEqual(['SEC-SEC-002', 'SEC-SEC-006']);
    expect(byLine.get(3)?.securityRuleId).toBe('SEC-SEC-009');
    expect(byLine.get(13)?.securityRuleId).toBe('SEC-SEC-002');
  });

  it('keeps a provider key whose annotation covers only some of its rules', async () => {
    const validated = await validateFindings({
      findings: runSecurityAgent(bundle()),
      exclusionSet: buildExclusionSet([]),
      projectRoot,
      changedFileContents: new Map([[FILE, CONTENT]]),
    });
    const kept = secretFindings(validated)
      .map((f) => f.lineRange[0])
      .sort((a, b) => a - b);
    // Kept: 1 (sk-ant, SEC-SEC-002 only), 3 (ghp_, SEC-SEC-002 only), 6 (sk-ant,
    // SEC-SEC-002 on the line above only), 8 (SEC-SEC-006 only; 002 still
    // matches), 15 (fallback rule is SEC-SEC-002, annotation names 001), 18 (the
    // reason-less same-line annotation wins over the justified one above).
    // Silenced: 11 (002 above + 006 on the line: every rule covered) and 13
    // (no scanner rule matches; the SEC-SEC-002 fallback is annotated).
    expect(kept).toEqual([1, 3, 6, 8, 15, 18]);
  });
});
