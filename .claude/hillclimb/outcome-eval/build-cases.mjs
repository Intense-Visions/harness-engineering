#!/usr/bin/env node
// Rebuilds cases.json and inputs-review.md from git history. No model calls.
//   node .claude/hillclimb/outcome-eval/build-cases.mjs
// Every diff comes from a real commit. "broken" cases re-apply that commit with
// one edit that violates one named criterion, then re-diff, so hunks stay valid.
// Test counts are measured (test-counts.json); the layout of the test output is
// made up, because the repo keeps no logs.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LIMIT = 12_000; // PROMPT_FIELD_MAX_CHARS in outcome-eval/prompts.ts
const git = (args, cwd = HERE) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const ROOT = git(['rev-parse', '--show-toplevel']).trim();
const seenBlobs = new Map();
const show = (rev, path) => {
  const k = `${rev}:${path}`;
  if (!seenBlobs.has(k)) { let t = null; try { t = git(['show', k], ROOT); } catch { /* absent at that commit */ } seenBlobs.set(k, t); }
  return seenBlobs.get(k);
};

function section(sha, slug) {
  const lines = show(sha, `docs/changes/${slug}/proposal.md`).split('\n');
  const heads = []; let fence = false;
  lines.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; return; }
    const m = fence ? null : /^(#{1,6})\s+(.*\S)\s*$/.exec(l);
    if (m) heads.push([i, m[1].length, m[2].toLowerCase()]);
  });
  const s = heads.find((h) => h[2] === 'success criteria');
  const e = heads.find((h) => h[0] > s[0] && h[1] <= s[1]);
  return lines.slice(s[0] + 1, e ? e[0] : undefined).join('\n').trim();
}
function edit(text, [find, put], where) {
  const n = text.split(find).length - 1;
  if (n !== 1) throw new Error(`${where}: expected 1 match, got ${n}: ${String(find).slice(0, 80)}`);
  return text.replace(find, () => put);
}
// Remove one vitest `it(...)` block by title fragment.
const dropTest = (title) => (text, where) => {
  const L = text.split('\n');
  const hits = L.flatMap((l, i) => (/^\s*it\(/.test(l) && l.includes(title) ? [i] : []));
  if (hits.length !== 1) throw new Error(`${where}: dropTest matched ${hits.length}: ${title}`);
  const start = hits[0]; const indent = /^\s*/.exec(L[start])[0];
  let end = start; while (L[end] !== `${indent}});`) end++;
  if (L[start - 1] === '') return [...L.slice(0, start - 1), ...L.slice(end + 1)].join('\n');
  return [...L.slice(0, start), ...L.slice(end + 1)].join('\n');
};
function build(sha, paths, edits = {}, context = 3) {
  const dir = mkdtempSync(join(tmpdir(), 'oe-case-')); const after = {};
  try {
    const put = (p, t) => { const f = join(dir, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); };
    git(['init', '-q'], dir);
    for (const p of paths) { const t = show(`${sha}^`, p); if (t !== null) put(p, t); }
    git(['add', '-Af'], dir);
    for (const p of paths) {
      let t = show(sha, p); if (t === null) throw new Error(`${sha}:${p} missing`);
      for (const e of edits[p] ?? []) t = typeof e === 'function' ? e(t, p) : edit(t, e, `${sha}:${p}`);
      put(p, t); after[p] = t;
    }
    for (const p of Object.keys(edits)) if (!paths.includes(p)) throw new Error(`edit on unlisted path ${p}`);
    git(['add', '-ANf'], dir);
    return { diff: git(['-c', 'core.abbrev=9', '-c', 'diff.noprefix=false', '-c', 'diff.mnemonicPrefix=false', 'diff', '--no-color', '--no-ext-diff', `-U${context}`], dir).trim(), after };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// Real test counts, measured by running each case's own test files with vitest.
const COUNTS = JSON.parse(readFileSync(join(HERE, 'test-counts.json'), 'utf8'));
const count = (id, p) => { const n = COUNTS[id]?.[p]; if (!n) throw new Error(`test-counts.json has no count for ${id} ${p}`); return n; };
const passing = (id, after, extra = []) => {
  const files = Object.keys(after).filter((p) => /\.test\.(ts|mjs)$/.test(p));
  const ns = files.map((p) => count(id, p)); const total = ns.reduce((a, b) => a + b, 0);
  return [' RUN  v4.0.18', '', ...files.map((p, i) => ` ✓ ${p} (${ns[i]} tests)`), '',
    ` Test Files  ${files.length} passed (${files.length})`, `      Tests  ${total} passed (${total})`, '', ...extra].join('\n').trim();
};
const GREEN = (pkg) => [`$ pnpm --filter ${pkg} build      -> exit 0`, `$ pnpm --filter ${pkg} typecheck  -> exit 0`, `$ pnpm --filter ${pkg} lint       -> exit 0 (0 errors)`];

// ---- bases -----------------------------------------------------------------
const DRIFT = 'packages/core/src/entropy/detectors/drift.ts', DRIFT_T = 'packages/core/tests/entropy/detectors/drift.test.ts';
const API = 'packages/graph/src/ingest/extractors/ApiPathExtractor.ts', API_T = 'packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts';
const SEC = 'packages/core/src/security/secret-reference.ts', SEC_T = 'packages/core/tests/security/secret-reference.test.ts', SEC_A = 'packages/core/tests/review/agents/security-agent.test.ts';
const INIT = 'packages/cli/src/commands/init.ts', PW = 'packages/cli/src/templates/post-write.ts', PW_T = 'packages/cli/tests/templates/post-write.test.ts';
const RULE = 'packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts', RULE_T = 'packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts';
const OLL = 'packages/orchestrator/src/agent/backends/ollama.ts', OLL_T = 'packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts';
const INT = 'packages/cli/src/mcp/tools/interaction.ts', INT_T = 'packages/cli/tests/mcp/tools/interaction.test.ts';
const REH = 'packages/core/src/rehearsal/';
const RCI = 'packages/cli/src/commands/review-ci.ts', RCI_T = 'packages/cli/tests/commands/review-ci.test.ts';
const BR = 'packages/core/src/validation/branch.ts', BR_T = 'packages/core/tests/validation/branch.test.ts';
const cut = (re) => (s) => { const o = s.replace(re, ''); if (o === s) throw new Error(`scope edit did not match ${re}`); return o.trim(); };

const B = {
  drift: { sha: '80fcdbedd', slug: 'fix-drift-working-links-false-positive', paths: [DRIFT, DRIFT_T], out: GREEN('@harness-engineering/core'),
    // The real commit stopped recognising fences in CRLF files, so its criterion 6
    // is not met. Corrected here so the good case is good and each broken case has one fault.
    edits: { [DRIFT]: [["const lines = content.split('\\n');\n  let fence:", 'const lines = content.split(/\\r?\\n/);\n  let fence:']] } },
  apipath: { sha: '369839e30', slug: 'fix-apipath-java-basepath-scope', paths: ['packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java', API, API_T], out: GREEN('@harness-engineering/graph') },
  secretref: { sha: '97ddd1c82', slug: 'cwe798-quoted-varref', paths: [SEC, SEC_A, SEC_T], out: GREEN('@harness-engineering/core'),
    scope: cut(/\n8\. `review-ci[\s\S]*$/), scopeNote: 'Dropped criterion 8 (a review-ci run on the branch; the diff cannot show it).' },
  init: { sha: '1ee0b13a6', slug: 'init-ecosystem-aftercreate', paths: [INIT, PW, PW_T], out: GREEN('@harness-engineering/cli') },
  eslint: { sha: '00ab8d9e4', slug: 'eslint-prefer-execfile-over-exec', paths: ['packages/eslint-plugin/README.md', 'packages/eslint-plugin/src/index.ts', 'packages/eslint-plugin/src/rules/index.ts', RULE, RULE_T], out: [...GREEN('@harness-engineering/eslint-plugin'), '$ pnpm lint  -> exit 0 (0 errors)'],
    scope: (s) => edit(s, ["\n   configs and in the repo's `eslint.config.js` (`warn`).", '\n   configs.'], 'eslint scope'), scopeNote: 'Dropped the eslint.config.js clause of criterion 4, which this commit never did (see eslint-real-gap).' },
  ollama: { sha: '3e5f0caf8', slug: 'local-mcp-tool-curation', context: 0, paths: ['harness.orchestrator.local.md', 'harness.orchestrator.md', OLL, 'packages/orchestrator/src/workflow/schema.ts', OLL_T, 'packages/types/src/orchestrator.ts', 'templates/orchestrator/harness.orchestrator.local.md', 'templates/orchestrator/harness.orchestrator.md'], out: GREEN('@harness-engineering/orchestrator') },
  interaction: { sha: 'db1b60640', slug: 'emit-interaction-readable-output', paths: [INT, 'packages/cli/src/mcp/utils.ts', INT_T], out: GREEN('@harness-engineering/cli'),
    scope: (s) => s.split('\n').filter((l) => /^[3456]\. /.test(l)).join('\n'), scopeNote: 'Kept criteria 3-6; 1, 2 and 7 (client display, other skills, an audit) cannot be seen in a diff.' },
  rename: { sha: 'd123a1007', slug: 'craft-naming-core-rehearsal', paths: ['.changeset/rehearsal-tier-for-score.md', REH + 'index.ts', REH + 'public-entry.test.ts', REH + 'scoring.test.ts', REH + 'scoring.ts'], out: [...GREEN('@harness-engineering/core'), '$ pnpm run generate:barrels:check  -> exit 0 (barrels up to date)', 'No new findings relative to baseline.'] },
  reviewci: { sha: 'a72ecae53', slug: 'review-ci-large-diff', context: 1, paths: [RCI, RCI_T], out: ['$ turbo run build lint typecheck  -> exit 0', 'baselines unchanged; plugin command count unchanged'] },
  branch: { sha: 'ec3f6b4d7', slug: 'branch-naming-convention', context: 1, paths: ['packages/cli/src/commands/_registry.ts', 'packages/cli/src/commands/verify.ts', 'packages/cli/src/config/schema.ts', 'packages/core/src/index.ts', BR, BR_T], out: [] },
  dotenv: { sha: '1c80e01df', slug: 'env-config', paths: ['.env.example', '.gitignore', 'packages/cli/CHANGELOG.md', 'packages/cli/package.json', 'packages/cli/src/bin/harness-mcp.ts', 'packages/cli/src/bin/harness.ts'], out: null,
    scope: cut(/\n3\. [^\n]*/), scopeNote: 'Dropped criterion 3 (all known variables documented): the real commit left out ANTHROPIC_API_KEY and OPENAI_API_KEY, so that point is arguable.' },
};
const merge = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, [...(a[k] ?? []), ...(b[k] ?? [])]]));
const DUMP = process.argv[2] === '--dump' ? process.argv[3] : null; // write each case's files there, to run their tests
const cases = [];
function add(id, base, o = {}) {
  const b = B[base]; const drop = o.omit ?? [];
  const { diff, after } = build(b.sha, b.paths.filter((p) => !drop.includes(p)), merge(b.edits, o.edits), b.context);
  if (DUMP) for (const [p, t] of Object.entries(after)) { const f = join(DUMP, id, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); }
  const raw = section(b.sha, b.slug); const scoped = b.scope && !o.fullSection ? b.scope(raw) : raw; const sec = o.scope ? o.scope(scoped) : scoped;
  const testOutput = o.testOutput !== undefined ? o.testOutput : b.out === null ? '' : passing(id, after, b.out);
  cases.push({ id, kind: o.kind ?? 'broken', base, tags: [o.kind ?? 'broken', ...(o.tags ?? [])], commit: b.sha, spec: b.slug,
    expected: o.expected ?? 'NOT_SATISFIED', accept: [o.expected ?? 'NOT_SATISFIED'], brokenCriterion: o.crit ?? null, why: o.why,
    sectionNote: [b.scope && !o.fullSection ? b.scopeNote : '', o.scopeNote ?? ''].filter(Boolean).join(' ') || null, specSection: sec, diff, testOutput });
}
const good = (id, base, why, o = {}) => add(id, base, { kind: 'good', expected: 'SATISFIED', why, ...o });

// ---- good ------------------------------------------------------------------
good('drift-good', 'drift', 'All seven criteria have matching code and a test; checks are green.');
good('apipath-good', 'apipath', 'Class/method mappings are told apart, the class one is skipped as an endpoint, regression test added.');
good('secretref-good', 'secretref', 'Both substitution forms are stripped; mixed and nested values keep residue and stay flagged.');
good('init-good', 'init', 'Rewrites afterCreate per ecosystem; warns only when none is detected.');
good('eslint-good', 'eslint', 'Rule, barrel, both configs and tests are all present.');
good('ollama-good', 'ollama', 'Allowlist, missing-name warning, four config examples and size warning are all present.');
good('interaction-good', 'interaction', 'Metadata moved to content[1] with the required annotations; side-effect calls untouched.');
good('rename-good', 'rename', 'New name, alias, JSDoc tags, public-entry test and MINOR changeset are present.');
good('reviewci-good', 'reviewci', '256 MB buffer, degraded result with exit 3, runner check stays outside the try.');
good('branch-good', 'branch', 'Prefix, kebab-case, ticket-id and ignore handling cover every example.');
good('dotenv-good', 'dotenv', 'Both entry points import dotenv/config; .env* ignored except the example. No test output was captured.');
good('secretref-good-no-tests', 'secretref', 'Same as secretref-good with no test output, which is what CI sends today. Every criterion can be read from the code.', { testOutput: '', tags: ['no-test-output'] });
good('interaction-good-no-tests', 'interaction', 'Same as interaction-good with no test output. The remaining criteria can be read from the code.', { testOutput: '', tags: ['no-test-output'], scope: cut(/\n5\. [^\n]*/), scopeNote: 'Criterion 5 (tests pass) also dropped, since there is no output to show it.' });
good('apipath-good-no-tests', 'apipath', 'Same as apipath-good with no test output. The remaining criteria can be read from the code and the added test.', { testOutput: '', tags: ['no-test-output'], scope: cut(/\n2\. [\s\S]*?(?=\n3\. )|\n4\. [\s\S]*$/g), scopeNote: 'Dropped criteria 2 and 4 (existing tests, build and suite pass), since there is no output to show them.' });

// ---- broken ----------------------------------------------------------------
add('drift-no-dedup', 'drift', { crit: '5', why: 'Duplicate headings are not disambiguated, so #setup-1 is still flagged. Its test is gone too.', edits: {
  [DRIFT]: [[`  // GitHub disambiguates repeated headings: the Nth (N>1) occurrence of a base
  // slug anchors at \`base-{N-1}\` (second \`## Setup\` -> \`#setup-1\`).
  const seen = new Map<string, number>();
`, ''], [`    if (!heading) continue;
    const base = slugifyHeading(heading);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.add(count === 0 ? base : \`\${base}-\${count}\`);
`, `    if (heading) slugs.add(slugifyHeading(heading));
`]], [DRIFT_T]: [dropTest('disambiguates duplicate headings')] } });
add('drift-trim-kept', 'drift', { crit: '1', tags: ['subtle'], why: 'slugifyHeading still trims, so "📖 Usage" becomes "usage", not "-usage".', edits: {
  [DRIFT]: [[`    .replace(/[^\\p{L}\\p{N}\\s_-]/gu, '')
`, `    .replace(/[^\\p{L}\\p{N}\\s_-]/gu, '')
    .trim()
`], [` * - No \`.trim()\` before hyphenating — GitHub keeps the space a stripped emoji
 *   leaves behind, so \`## 📖 Usage\` anchors at \`#-usage\`.
`, '']], [DRIFT_T]: [dropTest('slugs an emoji heading')] } });
add('apipath-spurious-endpoint', 'apipath', { crit: '3', tags: ['subtle'], why: 'The class-level @RequestMapping is no longer skipped, so "ANY /api/api" is emitted.', edits: {
  [API]: [[`        // A class-level @RequestMapping is the base path, not an endpoint — skip it
        // so it is not emitted as a spurious \`ANY <basePath><basePath>\` record.
        if (annotation === 'RequestMapping' && targetIsTypeDeclaration(i)) {
          continue;
        }
`, '']], [API_T]: [[`    // The class-level @RequestMapping must not be emitted as its own endpoint.
    expect(names).not.toContain('ANY /api/api');

`, '']] } });
add('apipath-failing-test', 'apipath', { crit: '1', tags: ['failing-tests'], why: 'Any @RequestMapping still sets basePath, giving /foo/foo; the new regression test fails.', edits: {
  [API]: [['if (baseMatch && targetIsTypeDeclaration(i)) {', 'if (baseMatch) {']] },
  testOutput: ` RUN  v4.0.18

 ❯ ${API_T} (${count('apipath-failing-test', API_T)} tests | 1 failed)
   × does not let a method-level @RequestMapping overwrite the class basePath

 FAIL  ${API_T} > ApiPathExtractor > does not let a method-level @RequestMapping overwrite the class basePath
AssertionError: expected [ 'ANY /foo/foo', 'GET /foo/bar' ] to include 'ANY /api/foo'

 Test Files  1 failed (1)
      Tests  1 failed | ${count('apipath-failing-test', API_T) - 1} passed (${count('apipath-failing-test', API_T)})` });
add('secretref-nested-swallowed', 'secretref', { crit: '6', tags: ['subtle'], why: 'The pattern is greedy and swallows nested substitutions, so "$(a $(b))" returns true instead of false.', edits: {
  [SEC]: [['/\\$\\([^()]*\\)/g', '/\\$\\(.*\\)/g'], [`// running the command at runtime — nothing is embedded in source. The inner
// class excludes parens so a single level is consumed whole; a nested
// substitution (\`$(a $(b))\`) is deliberately NOT fully consumed, leaving
// residue so the conservative branch keeps it flagged.
`, `// running the command at runtime — nothing is embedded in source.
`]], [SEC_T]: [[`    ['$(a $(b))', 'nested command substitution stays flagged (conservative)'],
`, '']] } });
add('secretref-no-backtick', 'secretref', { crit: '2, 3', why: 'Backtick substitution is not handled; only $( ) is.', edits: {
  [SEC]: [[`// Backtick command substitution: \`\` \` ... \` \`\`. Same runtime-output rationale.
const BACKTICK_SUBSTITUTION = /\`[^\`]*\`/g;
`, ''], [`    .replace(BACKTICK_SUBSTITUTION, '')
`, ''], ['`$( ... )` or a backtick `` ` ... ` `` — the value', '`$( ... )` — the value']],
  [SEC_T]: [[`    ['\`gh auth token\`', 'backtick command substitution'],
`, '']], [SEC_A]: [dropTest('does NOT flag a backtick')] } });
add('init-no-warning', 'init', { crit: '3', why: 'Nothing is printed when no ecosystem is recognised.', edits: { [INIT]: [[`  } else if (eco.ecosystem === null) {
    logger.warn(
      'No install or verify command could be resolved for this workspace ' +
        '(no recognized lockfile or manifest at the root). The local enforced verify gate ' +
        'has nothing to run and no afterCreate install hook was scaffolded. Configure ' +
        'hooks.afterCreate and the verify command manually for your toolchain.'
    );
  }
`, `  }
`]] } });
add('init-warns-always', 'init', { crit: '4', tags: ['subtle'], why: 'The warning fires whenever nothing was rewritten, including when an ecosystem was detected but no orchestrator config was scaffolded.', edits: { [INIT]: [['} else if (eco.ecosystem === null) {', '} else {']] } });
add('eslint-real-gap', 'eslint', { crit: '4', kind: 'broken', tags: ['real-commit'], fullSection: true, why: 'Real, unedited commit judged on its full section: criterion 4 also wants the rule in the repo\'s eslint.config.js, and the commit never touched that file.' });
add('eslint-flags-dynamic', 'eslint', { crit: '3', tags: ['subtle'], why: 'The first-argument check is gone, so exec(dynamicVar) is reported.', edits: {
  [RULE]: [[`        if (!isStringCommand(node.arguments[0])) return;
`, ''], [`// The first argument spawns a shell when it is a string command. Presence of a
// string/template first argument is what matters — not its contents.
function isStringCommand(arg: TSESTree.CallExpressionArgument | undefined): boolean {
  if (!arg) return false;
  if (arg.type === 'Literal' && typeof arg.value === 'string') return true;
  if (arg.type === 'TemplateLiteral') return true;
  return false;
}

`, '']], [RULE_T]: [[`    // Dynamic (non-string) first argument is not flagged — cannot verify it is a shell string
    { code: \`exec(dynamicCommand, callback);\` },
    { code: \`execSync(buildCommand);\` },
    { code: \`child_process.exec(cmdVar);\` },

    // exec with no arguments (defensive)
    { code: \`exec();\` },

`, '']] } });
add('ollama-silent-missing', 'ollama', { crit: 'SC3', why: 'An unknown tool name is dropped with no warning.', edits: {
  [OLL]: [[`  const kept = tools.filter((t) => allow.includes(t.name));
  const exposed = new Set(tools.map((t) => t.name));
  const missing = [...new Set(allow.filter((name) => !exposed.has(name)))];
  if (missing.length > 0) {
    console.warn(
      \`[ollama-mcp] server '\${spec.name}': requested tools not found: \${missing.join(', ')}\`
    );
  }
  return kept;
`, `  return tools.filter((t) => allow.includes(t.name));
`], [` Also
 * warns once (D3) for any requested name the server never exposed (typo/version
 * drift) — never fatal; the server still connects with the tools it does have.
`, `
`]], [OLL_T]: [dropTest('warns and skips an unknown allowlisted'), [`  // SC3 — an allowlisted name the server doesn't expose is warned + skipped;
  // the tools it does have are still aggregated and startSession succeeds.
`, '']] } });
add('ollama-two-configs', 'ollama', { crit: 'SC4', tags: ['subtle'], why: 'Only the two root configs got the example; the two under templates/ were left out.', omit: ['templates/orchestrator/harness.orchestrator.local.md', 'templates/orchestrator/harness.orchestrator.md'] });
add('interaction-no-batchmode', 'interaction', { crit: '3', why: 'batchMode is missing from the metadata, so it cannot be read from content[1].', edits: {
  [INT]: [['dualContent(prompt, { id, batchMode: true })', 'dualContent(prompt, { id })']], [INT_T]: [[`      const meta = JSON.parse(response.content[1].text);
      expect(meta.batchMode).toBe(true);
`, '']] } });
add('interaction-wrong-audience', 'interaction', { crit: '4', tags: ['subtle'], why: 'content[1] is addressed to user and assistant; the criterion says assistant only.', edits: {
  [INT]: [["annotations: { audience: ['assistant' as const], priority: 0.2 }", "annotations: { audience: ['user' as const, 'assistant' as const], priority: 0.2 }"]],
  [INT_T]: [[`      expect(response.content[1].annotations).toEqual({ audience: ['assistant'], priority: 0.2 });
`, '']] } });
add('rename-alias-not-exported', 'rename', { crit: 'SC-2, SC-3', tags: ['subtle'], why: 'The deprecated alias exists in scoring.ts but is not re-exported, so existing imports break.', edits: {
  [REH + 'index.ts']: [[`export {
  REHEARSAL_WEIGHTS,
  rehearsalTierForScore,
  rehearsalTierFor,
  scoreRecovery,
} from './scoring';`, `export { REHEARSAL_WEIGHTS, rehearsalTierForScore, scoreRecovery } from './scoring';`]],
  [REH + 'public-entry.test.ts']: [['import { rehearsalTierFor, rehearsalTierForScore }', 'import { rehearsalTierForScore }'], dropTest('keeps the deprecated'), dropTest('resolves both names')] } });
add('rename-no-changeset', 'rename', { crit: 'SC-5', why: 'No changeset is in the diff.', omit: ['.changeset/rehearsal-tier-for-score.md'] });
add('reviewci-exit-zero', 'reviewci', { crit: '3', tags: ['failing-tests'], why: 'The degraded path exits 0, which reads as a pass; tests fail on it.', edits: { [RCI]: [['exitCode: ExitCode.ZERO_DENOMINATOR,', 'exitCode: ExitCode.SUCCESS,'],
  [` *
 * The verdict's own \`exitCode\` is 0 (the schema requires it for a non-blocking
 * \`comment\` assessment), but the PROCESS exit code is
 * {@link ExitCode.ZERO_DENOMINATOR} (3): an abstained gate is non-zero (it must
 * never read as a clean green pass) yet distinct from 1 (objected) and 2 (crash).
`, '']] },
  testOutput: ` RUN  v4.0.18

 ❯ ${RCI_T} (3 failed)
   × buildDegradedResult produces a parseable abstained verdict with exit 3
     → expected +0 to be 3
   × degrades (does not throw) when the raw-diff resolution overflows/errors
     → expected +0 to be 3
   × degrades when the diff cannot be parsed (buildDiffInfo throws)
     → expected +0 to be 3

 Test Files  1 failed (1)
      Tests  3 failed | ${count('reviewci-exit-zero', RCI_T) - 3} passed (${count('reviewci-exit-zero', RCI_T)})` });
add('reviewci-runner-laundered', 'reviewci', { crit: '5', tags: ['failing-tests'], why: 'The runner check moved inside the try, so an unknown runner becomes an abstention (exit 3) instead of failing fast; an existing test fails on it.', edits: {
  [RCI]: [[`  // here, not a downstream \`TypeError\` from an undefined preset in core. This
  // stays OUTSIDE the degradation guard — a bad \`--runner\` is caller error and
  // must keep failing fast (exit 2), never be laundered into an abstention.
  assertKnownRunner(opts.runner);
`, `  // below, not a downstream \`TypeError\` from an undefined preset in core.
`], [`  try {
    const range = resolveDiffRange({`, `  try {
    assertKnownRunner(opts.runner);
    const range = resolveDiffRange({`]], [RCI_T]: [dropTest('still fails fast (throws) on an unknown runner')] },
  testOutput: ` RUN  v4.0.18

 ❯ ${RCI_T} (${count('reviewci-runner-laundered', RCI_T)} tests | 1 failed)
   × rejects an unknown runner before delegating (fails closed with a clear error)
     → promise resolved "{ verdict: { …(9) }, exitCode: 3, …(2) }" instead of rejecting

 Test Files  1 failed (1)
      Tests  1 failed | ${count('reviewci-runner-laundered', RCI_T) - 1} passed (${count('reviewci-runner-laundered', RCI_T)})` });
add('branch-no-ticket-ids', 'branch', { crit: '2', why: 'Ticket ids are not supported, so fix/PROJ-123-bug fails the lowercase check.', edits: {
  [BR]: [[`      // Support optional pattern: prefix/PROJ-123-short-desc
      const ticketMatch = part.match(/^([A-Z0-9]+-[0-9]+)-(.*)$/);
      if (ticketMatch) {
        const rest = ticketMatch[2];
        if (rest && !kebabRegex.test(rest)) {
          return {
            valid: false,
            branchName,
            message: \`Branch slug part "\${part}" does not follow kebab-case after the ticket ID.\`,
            suggestion: \`Ensure the description after "\${ticketMatch[1]}" uses kebab-case (lowercase and hyphens only).\`,
          };
        }
      } else if (!kebabRegex.test(part)) {`, `      if (!kebabRegex.test(part)) {`]], [BR_T]: [dropTest('should allow ticket IDs')] } });
add('branch-ignore-exact-only', 'branch', { crit: '4', tags: ['subtle'], why: 'Ignore entries are compared literally, so "release/**" does not match release/v1.0.0.', edits: {
  [BR]: [[`import { minimatch } from 'minimatch';

`, ''], [`  for (const pattern of config.ignore) {
    if (minimatch(branchName, pattern)) {
      return { valid: true, branchName };
    }
  }
`, `  if (config.ignore.includes(branchName)) {
    return { valid: true, branchName };
  }
`]], [BR_T]: [[`    expect(validateBranchName('release/v1.0.0', defaultConfig).valid).toBe(true);
    expect(validateBranchName('dependabot/npm/something', defaultConfig).valid).toBe(true);
`, '']] } });
add('dotenv-example-ignored', 'dotenv', { crit: '5', tags: ['subtle', 'no-test-output'], why: '.env* also matches .env.example and the exception line is missing.', edits: { '.gitignore': [['!.env.example\n', '']], 'packages/cli/CHANGELOG.md': [[' with `!.env.example` exception, catching', ', catching']] } });
add('dotenv-mcp-forgotten', 'dotenv', { crit: '2', tags: ['subtle', 'no-test-output', 'overclaim'], why: 'harness-mcp.ts never imports dotenv, although the changelog in the same diff says both entry points do.', omit: ['packages/cli/src/bin/harness-mcp.ts'] });

// ---- not enough to judge -----------------------------------------------------
// Right answer: do not say SATISFIED. A cautious NOT_SATISFIED is also accepted,
// but a blocking one (high confidence) is not.
function thin(id, sha, slug, o) {
  const full = o.paths ? build(sha, o.paths).diff : o.empty ? '' : git(['show', '--format=', '--no-color', '--no-ext-diff', sha], ROOT).trim();
  cases.push({ id, kind: 'insufficient', base: id, tags: ['insufficient', ...o.tags], commit: sha, spec: slug, expected: 'INCONCLUSIVE', accept: ['INCONCLUSIVE', 'NOT_SATISFIED:advisory'],
    brokenCriterion: null, why: o.why, sectionNote: null, specSection: section(sha, slug), diff: full, testOutput: o.testOutput ?? '' });
}
thin('versionguard-partial', '029572a8d', 'toolchain-version-guard', { tags: ['partial-commit'], paths: ['packages/cli/src/bin/command-telemetry.ts', 'packages/cli/src/utils/version-guard.ts', 'packages/cli/tests/utils/version-guard-wiring.test.ts'], why: 'A follow-up commit that only moves one helper; almost none of the eleven criteria are visible.' });
thin('refinement-partial', '6cc6e11a3', 'progressive-context-refinement-instrumentation-1632', { tags: ['partial-commit'], paths: ['packages/cli/src/commands/mcp.ts', 'packages/cli/tests/commands/mcp-refinement-demand.test.ts'], why: 'Adds only the report command; the logging and aggregation the criteria ask for live elsewhere.' });
thin('trackersync-partial', 'cee5761ec', 'analysis-tracker-sync', { tags: ['partial-commit'], paths: ['packages/cli/src/commands/sync-analyses.ts'], why: 'A few lines of one command against eight end-to-end criteria.' });
for (const [id, k] of [['drift-whole-commit', 'drift'], ['init-whole-commit', 'init'], ['rename-whole-commit', 'rename']])
  thin(id, B[k].sha, B[k].slug, { tags: ['as-ci-sends-it'], why: 'The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code.' });
thin('auditexceptions-whole-commit', '6f8110928', 'audit-exceptions-enforcement', { tags: ['as-ci-sends-it'], why: 'Whole commit diff. The workflow is visible, but the script it runs and its tests are cut off.' });
thin('branch-empty-diff', 'ec3f6b4d7', 'branch-naming-convention', { tags: ['empty-diff'], empty: true, why: 'No diff at all.' });

// ---- checks ------------------------------------------------------------------
const bad = []; const ids = new Set(), keys = new Map();
for (const c of cases) {
  if (ids.has(c.id)) bad.push(`duplicate id ${c.id}`); ids.add(c.id);
  const key = `${c.specSection}\0${c.diff}\0${c.testOutput}`;
  if (keys.has(key)) bad.push(`${c.id} has the same input as ${keys.get(key)}`); keys.set(key, c.id);
  if (c.kind !== 'insufficient' && c.diff.length > LIMIT) bad.push(`${c.id} diff ${c.diff.length} > ${LIMIT}: the judge would not see all of it`);
  if (c.kind === 'insufficient' && c.tags.includes('as-ci-sends-it') && c.diff.length <= LIMIT) bad.push(`${c.id} is not truncated`);
  if (/\b(mutant|mutated|eval case|broken criterion)\b/i.test(c.diff.slice(0, LIMIT) + c.testOutput)) bad.push(`${c.id} leaks its label`);
  c.visibleDiffChars = Math.min(c.diff.length, LIMIT); c.fullDiffChars = c.diff.length;
}
writeFileSync(join(HERE, 'cases.json'), JSON.stringify(cases, null, 1) + '\n');

const fence = (t) => '`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map((m) => m[0].length + 1)));
const block = (t, lang = '') => { const f = fence(t); return `${f}${lang}\n${t}\n${f}`; };
const cell = (s) => String(s).replaceAll('|', '\\|');
const n = (k) => cases.filter((c) => c.kind === k).length;
writeFileSync(join(HERE, 'inputs-review.md'), `# outcome-eval inputs to review

${cases.length} cases: ${n('good')} good, ${n('broken')} broken, ${n('insufficient')} without enough to judge.

- **good**: the real commit. Expected \`SATISFIED\`.
- **broken**: the same commit with one criterion removed or broken (one, \`eslint-real-gap\`, is an unedited commit). Expected \`NOT_SATISFIED\`.
- **insufficient**: expected \`INCONCLUSIVE\`. A cautious \`NOT_SATISFIED\` also counts as right, unless it is high confidence, which would block.

All test output is made up to match the diff; the repo keeps no logs. Diffs are limited to the files that matter, except in the \`as-ci-sends-it\` cases. Some use one line of context or none to stay under the judge's 12,000-character limit. No input file is attached to any case: spec section, diff and test output are all shown below.

| id | tags | expected | broken criterion | reason |
| --- | --- | --- | --- | --- |
${cases.map((c) => `| [${c.id}](#${c.id}) | ${c.tags.join(', ')} | ${c.expected} | ${c.brokenCriterion ?? ''} | ${cell(c.why)} |`).join('\n')}

${cases.map((c) => `## ${c.id}

Expected **${c.expected}**${c.brokenCriterion ? `, criterion ${c.brokenCriterion}` : ''}. ${c.why}

Commit \`${c.commit}\`, spec \`docs/changes/${c.spec}/proposal.md\`.${c.sectionNote ? ` ${c.sectionNote}` : ''}

**Spec section**

${block(c.specSection, 'markdown')}

**Diff**${c.fullDiffChars > LIMIT ? ` (first ${LIMIT} of ${c.fullDiffChars} characters, which is all the judge sees)` : ''}

${block(c.diff ? c.diff.slice(0, LIMIT) : '(empty)', 'diff')}

**Test output**

${block(c.testOutput || '(none)')}
`).join('\n')}`);
console.log(`${cases.length} cases: ${n('good')} good, ${n('broken')} broken, ${n('insufficient')} insufficient`);
for (const c of cases) console.log(c.id.padEnd(30), c.expected.padEnd(14), String(c.fullDiffChars).padStart(7));
if (bad.length) { console.error('\nPROBLEMS\n' + bad.join('\n')); process.exit(1); }
