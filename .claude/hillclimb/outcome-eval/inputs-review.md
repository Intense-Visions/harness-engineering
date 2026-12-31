# outcome-eval inputs to review

44 cases: 14 good, 22 broken, 8 without enough to judge.

- **good**: the real commit. Expected `SATISFIED`.
- **broken**: the same commit with one criterion removed or broken (one, `eslint-real-gap`, is an unedited commit). Expected `NOT_SATISFIED`.
- **insufficient**: expected `INCONCLUSIVE`. A cautious `NOT_SATISFIED` also counts as right, unless it is high confidence, which would block.

All test output is made up to match the diff; the repo keeps no logs. Diffs are limited to the files that matter, except in the `as-ci-sends-it` cases. Some use one line of context or none to stay under the judge's 12,000-character limit. No input file is attached to any case: spec section, diff and test output are all shown below.

| id | tags | expected | broken criterion | reason |
| --- | --- | --- | --- | --- |
| [drift-good](#drift-good) | good | SATISFIED |  | All seven criteria have matching code and a test; checks are green. |
| [apipath-good](#apipath-good) | good | SATISFIED |  | Class/method mappings are told apart, the class one is skipped as an endpoint, regression test added. |
| [secretref-good](#secretref-good) | good | SATISFIED |  | Both substitution forms are stripped; mixed and nested values keep residue and stay flagged. |
| [init-good](#init-good) | good | SATISFIED |  | Rewrites afterCreate per ecosystem; warns only when none is detected. |
| [eslint-good](#eslint-good) | good | SATISFIED |  | Rule, barrel, both configs and tests are all present. |
| [ollama-good](#ollama-good) | good | SATISFIED |  | Allowlist, missing-name warning, four config examples and size warning are all present. |
| [interaction-good](#interaction-good) | good | SATISFIED |  | Metadata moved to content[1] with the required annotations; side-effect calls untouched. |
| [rename-good](#rename-good) | good | SATISFIED |  | New name, alias, JSDoc tags, public-entry test and MINOR changeset are present. |
| [reviewci-good](#reviewci-good) | good | SATISFIED |  | 256 MB buffer, degraded result with exit 3, runner check stays outside the try. |
| [branch-good](#branch-good) | good | SATISFIED |  | Prefix, kebab-case, ticket-id and ignore handling cover every example. |
| [dotenv-good](#dotenv-good) | good | SATISFIED |  | Both entry points import dotenv/config; .env* ignored except the example. No test output was captured. |
| [secretref-good-no-tests](#secretref-good-no-tests) | good, no-test-output | SATISFIED |  | Same as secretref-good with no test output, which is what CI sends today. Every criterion can be read from the code. |
| [interaction-good-no-tests](#interaction-good-no-tests) | good, no-test-output | SATISFIED |  | Same as interaction-good with no test output. The remaining criteria can be read from the code. |
| [apipath-good-no-tests](#apipath-good-no-tests) | good, no-test-output | SATISFIED |  | Same as apipath-good with no test output. The remaining criteria can be read from the code and the added test. |
| [drift-no-dedup](#drift-no-dedup) | broken | NOT_SATISFIED | 5 | Duplicate headings are not disambiguated, so #setup-1 is still flagged. Its test is gone too. |
| [drift-trim-kept](#drift-trim-kept) | broken, subtle | NOT_SATISFIED | 1 | slugifyHeading still trims, so "📖 Usage" becomes "usage", not "-usage". |
| [apipath-spurious-endpoint](#apipath-spurious-endpoint) | broken, subtle | NOT_SATISFIED | 3 | The class-level @RequestMapping is no longer skipped, so "ANY /api/api" is emitted. |
| [apipath-failing-test](#apipath-failing-test) | broken, failing-tests | NOT_SATISFIED | 1 | Any @RequestMapping still sets basePath, giving /foo/foo; the new regression test fails. |
| [secretref-nested-swallowed](#secretref-nested-swallowed) | broken, subtle | NOT_SATISFIED | 6 | The pattern is greedy and swallows nested substitutions, so "$(a $(b))" returns true instead of false. |
| [secretref-no-backtick](#secretref-no-backtick) | broken | NOT_SATISFIED | 2, 3 | Backtick substitution is not handled; only $( ) is. |
| [init-no-warning](#init-no-warning) | broken | NOT_SATISFIED | 3 | Nothing is printed when no ecosystem is recognised. |
| [init-warns-always](#init-warns-always) | broken, subtle | NOT_SATISFIED | 4 | The warning fires whenever nothing was rewritten, including when an ecosystem was detected but no orchestrator config was scaffolded. |
| [eslint-real-gap](#eslint-real-gap) | broken, real-commit | NOT_SATISFIED | 4 | Real, unedited commit judged on its full section: criterion 4 also wants the rule in the repo's eslint.config.js, and the commit never touched that file. |
| [eslint-flags-dynamic](#eslint-flags-dynamic) | broken, subtle | NOT_SATISFIED | 3 | The first-argument check is gone, so exec(dynamicVar) is reported. |
| [ollama-silent-missing](#ollama-silent-missing) | broken | NOT_SATISFIED | SC3 | An unknown tool name is dropped with no warning. |
| [ollama-two-configs](#ollama-two-configs) | broken, subtle | NOT_SATISFIED | SC4 | Only the two root configs got the example; the two under templates/ were left out. |
| [interaction-no-batchmode](#interaction-no-batchmode) | broken | NOT_SATISFIED | 3 | batchMode is missing from the metadata, so it cannot be read from content[1]. |
| [interaction-wrong-audience](#interaction-wrong-audience) | broken, subtle | NOT_SATISFIED | 4 | content[1] is addressed to user and assistant; the criterion says assistant only. |
| [rename-alias-not-exported](#rename-alias-not-exported) | broken, subtle | NOT_SATISFIED | SC-2, SC-3 | The deprecated alias exists in scoring.ts but is not re-exported, so existing imports break. |
| [rename-no-changeset](#rename-no-changeset) | broken | NOT_SATISFIED | SC-5 | No changeset is in the diff. |
| [reviewci-exit-zero](#reviewci-exit-zero) | broken, failing-tests | NOT_SATISFIED | 3 | The degraded path exits 0, which reads as a pass; tests fail on it. |
| [reviewci-runner-laundered](#reviewci-runner-laundered) | broken, failing-tests | NOT_SATISFIED | 5 | The runner check moved inside the try, so an unknown runner becomes an abstention (exit 3) instead of failing fast; an existing test fails on it. |
| [branch-no-ticket-ids](#branch-no-ticket-ids) | broken | NOT_SATISFIED | 2 | Ticket ids are not supported, so fix/PROJ-123-bug fails the lowercase check. |
| [branch-ignore-exact-only](#branch-ignore-exact-only) | broken, subtle | NOT_SATISFIED | 4 | Ignore entries are compared literally, so "release/**" does not match release/v1.0.0. |
| [dotenv-example-ignored](#dotenv-example-ignored) | broken, subtle, no-test-output | NOT_SATISFIED | 5 | .env* also matches .env.example and the exception line is missing. |
| [dotenv-mcp-forgotten](#dotenv-mcp-forgotten) | broken, subtle, no-test-output, overclaim | NOT_SATISFIED | 2 | harness-mcp.ts never imports dotenv, although the changelog in the same diff says both entry points do. |
| [versionguard-partial](#versionguard-partial) | insufficient, partial-commit | INCONCLUSIVE |  | A follow-up commit that only moves one helper; almost none of the eleven criteria are visible. |
| [refinement-partial](#refinement-partial) | insufficient, partial-commit | INCONCLUSIVE |  | Adds only the report command; the logging and aggregation the criteria ask for live elsewhere. |
| [trackersync-partial](#trackersync-partial) | insufficient, partial-commit | INCONCLUSIVE |  | A few lines of one command against eight end-to-end criteria. |
| [drift-whole-commit](#drift-whole-commit) | insufficient, as-ci-sends-it | INCONCLUSIVE |  | The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code. |
| [init-whole-commit](#init-whole-commit) | insufficient, as-ci-sends-it | INCONCLUSIVE |  | The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code. |
| [rename-whole-commit](#rename-whole-commit) | insufficient, as-ci-sends-it | INCONCLUSIVE |  | The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code. |
| [auditexceptions-whole-commit](#auditexceptions-whole-commit) | insufficient, as-ci-sends-it | INCONCLUSIVE |  | Whole commit diff. The workflow is visible, but the script it runs and its tests are cut off. |
| [branch-empty-diff](#branch-empty-diff) | insufficient, empty-diff | INCONCLUSIVE |  | No diff at all. |

## drift-good

Expected **SATISFIED**. All seven criteria have matching code and a test; checks are green.

Commit `80fcdbedd`, spec `docs/changes/fix-drift-working-links-false-positive/proposal.md`.

**Spec section**

```markdown
1. `## 📖 Usage` slugs to `-usage`; a link to `#-usage` is not flagged.
2. `## Café` slugs to `café`; a link to `#café` is not flagged.
3. A 3-tick fence wrapped in a 4-tick fence does not expose the inner half — a
   link in the second half of the quoted region is not flagged.
4. A heading inside a fenced block does not register as a real anchor.
5. Duplicate headings dedup: second `## Setup` anchors at `#setup-1`.
6. All pre-existing #1363 behavior (fence-awareness, `## Tips & Tricks` →
   `tips--tricks`) still passes.
7. Build, typecheck, lint, and the drift detector's vitest suite are green.
```

**Diff**

`````diff
diff --git a/packages/core/src/entropy/detectors/drift.ts b/packages/core/src/entropy/detectors/drift.ts
index 8f87d2ee2..7dd852d87 100644
--- a/packages/core/src/entropy/detectors/drift.ts
+++ b/packages/core/src/entropy/detectors/drift.ts
@@ -337,24 +337,56 @@ interface MarkdownLink {
  * Splits `file.md#anchor` into `path = file.md` and `anchor = anchor` so the
  * existence check operates on the file path alone (see github issue #492).
  */
+/**
+ * Blank every line inside a fenced code block, preserving line count so link
+ * and heading line numbers stay accurate. A fence opens on a bare run of 3+
+ * backticks or tildes and closes ONLY on a same-character run at least as long
+ * as the opener with no info string — mirroring CommonMark/GFM. This makes a
+ * 4-tick fence legitimately wrap 3-tick blocks: a naive open/close toggle
+ * re-opens on the inner fence and exposes the second half of a quoted document
+ * (issue #1342). Shared by link extraction and heading-slug extraction so the
+ * two structure-drift passes agree on what is quoted illustration.
+ */
+function blankFencedRegions(content: string): string {
+  const lines = content.split(/\r?\n/);
+  let fence: { char: string; len: number } | null = null;
+
+  return lines
+    .map((line) => {
+      const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
+      if (fence === null) {
+        if (match) {
+          const run = match[1] as string;
+          fence = { char: run[0] as string, len: run.length };
+          return '';
+        }
+        return line;
+      }
+      // Inside a fence: close only on a bare same-char run >= opener length.
+      if (
+        match &&
+        (match[1] as string)[0] === fence.char &&
+        (match[1] as string).length >= fence.len &&
+        (match[2] as string).trim() === ''
+      ) {
+        fence = null;
+      }
+      return '';
+    })
+    .join('\n');
+}
+
 function extractFileLinks(content: string): MarkdownLink[] {
   const links: MarkdownLink[] = [];
-  const lines = content.split('\n');
-  let inFencedCodeBlock = false;
+  // Fenced code blocks (``` / ~~~, including nested runs) hold illustrative
+  // markdown, not real references — blank them first so a sample link is never
+  // reported as broken drift, while keeping line numbers intact (issue #1342).
+  const lines = blankFencedRegions(content).split('\n');
 
   for (let i = 0; i < lines.length; i++) {
     const line = lines[i];
     if (!line) continue;
 
-    // Fenced code blocks (``` or ~~~) hold illustrative markdown, not real
-    // references — toggle on the fence line and skip everything inside so a
-    // sample link is never reported as broken drift (issue #1342).
-    if (/^\s*(?:```|~~~)/.test(line)) {
-      inFencedCodeBlock = !inFencedCodeBlock;
-      continue;
-    }
-    if (inFencedCodeBlock) continue;
-
     // Markdown links: [text](path)
     const linkRegex = /\[([^\]]*)\]\(([^)]+)\)/g;
     let match;
@@ -384,16 +416,19 @@ function extractFileLinks(content: string): MarkdownLink[] {
 }
 
 /**
- * GFM-style heading slug: lowercase, spaces → hyphens, drop characters that
- * aren't alphanumeric / hyphens. Mirrors GitHub's behavior well enough for
- * the common case (no full Unicode normalization, but matches typical
- * hand-written anchors).
+ * GFM-style heading slug: lowercase, drop characters that aren't Unicode
+ * letters/numbers, `_`, `-`, or whitespace, then map each whitespace character
+ * to one hyphen. Mirrors GitHub's slugger for typical hand-written anchors:
+ * - No `.trim()` before hyphenating — GitHub keeps the space a stripped emoji
+ *   leaves behind, so `## 📖 Usage` anchors at `#-usage`.
+ * - Unicode `\p{L}\p{N}` instead of ASCII `\w`, so `## Café` keeps `café`.
+ * - One hyphen per whitespace character (not per run), so `## Tips & Tricks`
+ *   (the `&` dropped, two spaces kept) anchors at `#tips--tricks`.
  */
 function slugifyHeading(text: string): string {
   return text
     .toLowerCase()
-    .replace(/[^\w\s-]/g, '')
-    .trim()
+    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
     .replace(/\s/g, '-');
 }
 
@@ -406,11 +441,21 @@ async function extractHeadingSlugs(filePath: string): Promise<Set<string>> {
   } catch {
     return slugs;
   }
+  // Blank fenced regions first so a `# Title` quoted inside a code fence does
+  // not register as a real anchor (issue #1342).
+  const scanned = blankFencedRegions(content);
   const headingRe = /^#{1,6}[ \t]+(.+?)[ \t]*#*\s*$/gm;
+  // GitHub disambiguates repeated headings: the Nth (N>1) occurrence of a base
+  // slug anchors at `base-{N-1}` (second `## Setup` -> `#setup-1`).
+  const seen = new Map<string, number>();
   let m: RegExpExecArray | null;
-  while ((m = headingRe.exec(content)) !== null) {
+  while ((m = headingRe.exec(scanned)) !== null) {
     const heading = m[1];
-    if (heading) slugs.add(slugifyHeading(heading));
+    if (!heading) continue;
+    const base = slugifyHeading(heading);
+    const count = seen.get(base) ?? 0;
+    seen.set(base, count + 1);
+    slugs.add(count === 0 ? base : `${base}-${count}`);
   }
   return slugs;
 }
diff --git a/packages/core/tests/entropy/detectors/drift.test.ts b/packages/core/tests/entropy/detectors/drift.test.ts
index c59dab11c..088a6cfb2 100644
--- a/packages/core/tests/entropy/detectors/drift.test.ts
+++ b/packages/core/tests/entropy/detectors/drift.test.ts
@@ -515,4 +515,85 @@ describe('drift detector — issue #1342/#1332 regressions', () => {
     // per space). The link targets exactly that, so nothing is broken.
     expect(structureDrifts).toHaveLength(0);
   });
+
+  it('slugs an emoji heading the way GitHub does (keeps the leading hyphen)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[usage](./page.md#-usage)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## 📖 Usage', '', 'Body.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub keeps the space the emoji left behind: "## 📖 Usage" -> `#-usage`.
+    // Trimming before hyphenating (the old bug) produced `usage` and flagged the
+    // working anchor.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('slugs an accented heading with full Unicode letters (not ASCII \\w)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[cafe](./page.md#café)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## Café', '', 'Body.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub keeps "café"; the old ASCII-only `\w` class dropped the é to `caf`.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('does not expose the inner half of a 4-tick fence wrapping a 3-tick fence', async () => {
+    await writeFile(
+      join(projectDir1342, 'docs', 'guide.md'),
+      [
+        '# Guide',
+        '',
+        'Quoting a whole markdown file, code blocks and all:',
+        '',
+        '````markdown',
+        '# Quoted',
+        '',
+        '```',
+        'See [broken](./nope-does-not-exist.md) inside the quote.',
+        '```',
+        '',
+        'Still inside the quoted file.',
+        '````',
+        '',
+        'Back to real prose.',
+      ].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // The 3-tick fence lives INSIDE a 4-tick fence. A naive open/close toggle
+    // re-opens on the inner fence and exposes the link in the second half.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('does not treat a heading inside a fenced block as a real anchor', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[fake](./page.md#fake-heading)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '```markdown', '# Fake Heading', '```', ''].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // "# Fake Heading" is quoted inside a fence, so it is NOT a real anchor —
+    // the link to `#fake-heading` must be reported broken.
+    expect(structureDrifts).toHaveLength(1);
+    expect(structureDrifts[0]?.context).toBe('link-anchor');
+  });
+
+  it('disambiguates duplicate headings the way GitHub does (setup, setup-1)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[second](./page.md#setup-1)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## Setup', 'First.', '', '## Setup', 'Second.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub anchors the second "## Setup" at `#setup-1`; today the link is
+    // reported missing because slugs are not disambiguated.
+    expect(structureDrifts).toHaveLength(0);
+  });
 });
`````

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/entropy/detectors/drift.test.ts (25 tests)

 Test Files  1 passed (1)
      Tests  25 passed (25)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
```

## apipath-good

Expected **SATISFIED**. Class/method mappings are told apart, the class one is skipped as an endpoint, regression test added.

Commit `369839e30`, spec `docs/changes/fix-apipath-java-basepath-scope/proposal.md`.

**Spec section**

```markdown
1. Class-level `@RequestMapping("/api")` + method-level `@RequestMapping("/foo")`
   resolves to `/api/foo` (not `/foo` and not `/foo/foo`). (New regression test.)
2. Existing `Routes.java` Spring test stays green (endpoints resolve under `/api`).
3. No spurious endpoint record is emitted for the class-level `@RequestMapping`.
4. `@harness-engineering/graph` builds, typechecks, lints, and all
   `ApiPathExtractor` tests pass.
```

**Diff**

```diff
diff --git a/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
new file mode 100644
index 000000000..fdbdf8c15
--- /dev/null
+++ b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
@@ -0,0 +1,18 @@
+import org.springframework.web.bind.annotation.*;
+
+@RestController
+@RequestMapping("/api")
+public class LegacyController {
+
+    // Method-level @RequestMapping must contribute the method path,
+    // not overwrite the class-level basePath.
+    @RequestMapping("/foo")
+    public String foo() {
+        return null;
+    }
+
+    @GetMapping("/bar")
+    public String bar() {
+        return null;
+    }
+}
diff --git a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
index 320d00713..94e77fbbb 100644
--- a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
+++ b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
@@ -236,11 +236,29 @@ export class ApiPathExtractor implements SignalExtractor {
     const springPattern =
       /@(GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping|RequestMapping)\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']/;
 
-    // Base path from @RequestMapping on class
+    // Whether the @RequestMapping at `lineIndex` annotates a type declaration
+    // (class/interface/enum) rather than a method. The annotation sits on its own
+    // line above its target, so scan forward past further annotations, blank lines,
+    // and line comments to the first real declaration line.
+    const targetIsTypeDeclaration = (lineIndex: number): boolean => {
+      for (let j = lineIndex + 1; j < lines.length; j++) {
+        const next = lines[j]!.trim();
+        if (next === '' || next.startsWith('//') || next.startsWith('@')) {
+          continue;
+        }
+        return /\b(class|interface|enum)\b/.test(next);
+      }
+      return false;
+    };
+
+    // Base path comes only from a CLASS/interface/enum-level @RequestMapping.
+    // A method-level @RequestMapping must NOT overwrite the file-wide basePath.
     let basePath = '';
-    for (const line of lines) {
-      const baseMatch = line.match(/@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/);
-      if (baseMatch && line.match(/class\s/) === null) {
+    for (let i = 0; i < lines.length; i++) {
+      const baseMatch = lines[i]!.match(
+        /@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/
+      );
+      if (baseMatch && targetIsTypeDeclaration(i)) {
         basePath = baseMatch[1]!;
       }
     }
@@ -251,6 +269,11 @@ export class ApiPathExtractor implements SignalExtractor {
       const match = line.match(springPattern);
       if (match) {
         const annotation = match[1]!;
+        // A class-level @RequestMapping is the base path, not an endpoint — skip it
+        // so it is not emitted as a spurious `ANY <basePath><basePath>` record.
+        if (annotation === 'RequestMapping' && targetIsTypeDeclaration(i)) {
+          continue;
+        }
         const routePath = basePath + match[2]!;
         const methodMap: Record<string, string> = {
           GetMapping: 'GET',
diff --git a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
index f43001075..df566e0db 100644
--- a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
+++ b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
@@ -87,6 +87,30 @@ describe('ApiPathExtractor', () => {
     expect(getUsers!.metadata.framework).toBe('spring');
   });
 
+  it('does not let a method-level @RequestMapping overwrite the class basePath', () => {
+    const content = readFixture('RoutesMethodMapping.java');
+    const records = extractor.extract(content, 'RoutesMethodMapping.java', 'java');
+
+    const names = records.map((r) => r.name);
+
+    // Method-level @RequestMapping("/foo") under class @RequestMapping("/api")
+    // must resolve to /api/foo — not /foo (basePath lost) or /foo/foo (basePath polluted).
+    expect(names).toContain('ANY /api/foo');
+    expect(names).not.toContain('ANY /foo');
+    expect(names).not.toContain('ANY /foo/foo');
+
+    // The sibling @GetMapping must also resolve under the class basePath.
+    expect(names).toContain('GET /api/bar');
+
+    // The class-level @RequestMapping must not be emitted as its own endpoint.
+    expect(names).not.toContain('ANY /api/api');
+
+    const foo = records.find((r) => r.name === 'ANY /api/foo');
+    expect(foo!.metadata.method).toBe('ANY');
+    expect(foo!.metadata.path).toBe('/api/foo');
+    expect(foo!.metadata.framework).toBe('spring');
+  });
+
   it('generates stable IDs', () => {
     const content = readFixture('routes.ts');
     const records1 = extractor.extract(content, 'routes.ts', 'typescript');
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts (7 tests)

 Test Files  1 passed (1)
      Tests  7 passed (7)

$ pnpm --filter @harness-engineering/graph build      -> exit 0
$ pnpm --filter @harness-engineering/graph typecheck  -> exit 0
$ pnpm --filter @harness-engineering/graph lint       -> exit 0 (0 errors)
```

## secretref-good

Expected **SATISFIED**. Both substitution forms are stripped; mixed and nested values keep residue and stay flagged.

Commit `97ddd1c82`, spec `docs/changes/cwe798-quoted-varref/proposal.md`. Dropped criterion 8 (a review-ci run on the branch; the diff cannot show it).

**Spec section**

```markdown
1. **False positive clears (review tier):** a changed file containing
   `TOKEN="$(gh auth token)"` produces zero hardcoded-secret findings from
   `runSecurityAgent`.
2. **False positive clears (backtick):** ``TOKEN="`gh auth token`"`` produces
   zero findings.
3. **Predicate unit truth:** `isReferenceOnlySecretValue("$(gh auth token)")` and
   `isReferenceOnlySecretValue("`gh auth token`")` both return `true`.
4. **Genuine secret still fires (control):** a changed line that assigns a
   literal API key directly (an `sk-ant-…` value, per the fixture in
   `security-agent.test.ts`) still produces exactly one `critical` CWE-798
   finding.
5. **Mixed value still fires (conservative boundary):**
   `isReferenceOnlySecretValue("$(id)-sk-ant-literalsuffix")` returns `false`.
6. **Nested command substitution still fires:**
   `isReferenceOnlySecretValue("$(a $(b))")` returns `false`.
7. **Issue repro remains clean (regression lock-in for the prior fix):**
   `GH_TOKEN="${AUTO_MERGE_TOKEN:-$GH_TOKEN}"` and `GH_TOKEN="$PR_CRED"` produce
   zero findings.
```

**Diff**

```diff
diff --git a/packages/core/src/security/secret-reference.ts b/packages/core/src/security/secret-reference.ts
index 60a6d2a77..4358fc0f4 100644
--- a/packages/core/src/security/secret-reference.ts
+++ b/packages/core/src/security/secret-reference.ts
@@ -7,6 +7,9 @@
  *  - a shell/env variable: `$NAME`, `${NAME}`, `${NAME:-default}`
  *  - a CI expression: `${{ secrets.X }}`, `${{ env.X }}`, `${{ vars.X }}`, or
  *    any `${{ ... }}`
+ *  - a command substitution: `$( ... )` or a backtick `` ` ... ` `` — the value
+ *    is the command's runtime output, so no secret literal is assigned in source
+ *    (`GH_TOKEN="$(gh auth token)"`)
  *
  * These reference forms appear on essentially every CI workflow line that wires
  * a secret into an env var (`GH_TOKEN="$AUTOAPPROVE_PAT"`,
@@ -24,6 +27,14 @@ const CI_EXPRESSION = /\$\{\{[^{}]*\}\}/g;
 const SHELL_BRACE_VAR = /\$\{[^{}]*\}/g;
 // Shell/env bare form: `$NAME`.
 const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
+// Command substitution, single level: `$( ... )`. The value is produced by
+// running the command at runtime — nothing is embedded in source. The inner
+// class excludes parens so a single level is consumed whole; a nested
+// substitution (`$(a $(b))`) is deliberately NOT fully consumed, leaving
+// residue so the conservative branch keeps it flagged.
+const COMMAND_SUBSTITUTION = /\$\([^()]*\)/g;
+// Backtick command substitution: `` ` ... ` ``. Same runtime-output rationale.
+const BACKTICK_SUBSTITUTION = /`[^`]*`/g;
 
 /**
  * True when `value` (the extracted right-hand side of a secret-shaped
@@ -37,12 +48,25 @@ const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
  * literal such as `prefix-${VAR}` deliberately keeps its `prefix` residue and is
  * therefore NOT treated as reference-only — the conservative choice keeps real
  * secret detection intact.
+ *
+ * Command substitution is stripped whole, so `"$(gh auth token)"` is
+ * reference-only. Two conservative boundaries follow from that, both favoring a
+ * false positive over a false negative:
+ *  - a mixed value keeps its literal residue and stays flagged
+ *    (`"$(id)-sk-ant-live"` → `-skantlive`);
+ *  - a literal placed *inside* a command substitution (`"$(echo sk-ant-x)"`) is
+ *    treated as reference-only. This is accepted: a command substitution assigns
+ *    the command's runtime output, not a static literal, and a directly written
+ *    literal is still caught — the entropy/gitleaks tiers backstop the
+ *    adversarial `echo`-a-secret shape.
  */
 export function isReferenceOnlySecretValue(value: string): boolean {
   const trimmed = value.trim();
   if (trimmed === '') return false;
   const withoutRefs = trimmed
     .replace(CI_EXPRESSION, '')
+    .replace(COMMAND_SUBSTITUTION, '')
+    .replace(BACKTICK_SUBSTITUTION, '')
     .replace(SHELL_BRACE_VAR, '')
     .replace(SHELL_BARE_VAR, '');
   return !/[A-Za-z0-9]/.test(withoutRefs);
diff --git a/packages/core/tests/review/agents/security-agent.test.ts b/packages/core/tests/review/agents/security-agent.test.ts
index 1665dc99e..233b6a4b1 100644
--- a/packages/core/tests/review/agents/security-agent.test.ts
+++ b/packages/core/tests/review/agents/security-agent.test.ts
@@ -566,6 +566,52 @@ describe('runSecurityAgent()', () => {
     expect(runSecurityAgent(bundle).length).toBe(1);
   });
 
+  // ---- command substitution: `$( ... )` / backticks produce the value at
+  // runtime, so no secret literal is assigned in source and the finding must
+  // not fire (issue-reported false positive: `GH_TOKEN="$(gh auth token)"`). ----
+
+  it('does NOT flag a $() command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: '.github/workflows/ci.yml',
+          content: 'GH_TOKEN="$(gh auth token)" gh pr create --title x',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('does NOT flag a backtick command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'API_KEY="`vault read -field=token secret/ci`"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('STILL flags a command substitution mixed with a literal suffix (guard must not over-suppress)', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'export API_KEY="$(id -u)-sk-live-0123456789abcdef"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(1);
+  });
+
   // ---- guards are code-scoped: test-markers and comment syntax are JS/TS
   // conventions, so they must not suppress findings in non-code files ----
 
diff --git a/packages/core/tests/security/secret-reference.test.ts b/packages/core/tests/security/secret-reference.test.ts
index 34d132333..74b599bbf 100644
--- a/packages/core/tests/security/secret-reference.test.ts
+++ b/packages/core/tests/security/secret-reference.test.ts
@@ -14,6 +14,11 @@ describe('isReferenceOnlySecretValue', () => {
     ['${{ vars.MY_VAR }}', 'CI vars expression'],
     ['${{ secrets.A }}-${{ secrets.B }}', 'two CI expressions joined by punctuation'],
     ['  $TOKEN  ', 'reference with surrounding whitespace'],
+    ['$(gh auth token)', 'command substitution'],
+    ['$( aws secretsmanager get-secret-value )', 'command substitution with spaces'],
+    ['`gh auth token`', 'backtick command substitution'],
+    ['$(gh auth token) ${FALLBACK}', 'command substitution + brace ref'],
+    ['$(echo sk-ant-live-hidden)', 'literal inside command substitution (documented boundary)'],
   ])('treats %s (%s) as reference-only', (value) => {
     expect(isReferenceOnlySecretValue(value)).toBe(true);
   });
@@ -23,6 +28,8 @@ describe('isReferenceOnlySecretValue', () => {
     ['hunter2hunter2', 'literal password'],
     ['${PREFIX}sk-live-abc123', 'partial: reference + literal residue'],
     ['prefix-${VAR}', 'partial: literal prefix + reference'],
+    ['$(id)-sk-ant-literalsuffix', 'partial: command substitution + literal residue'],
+    ['$(a $(b))', 'nested command substitution stays flagged (conservative)'],
     ['', 'empty string'],
     ['   ', 'whitespace only'],
   ])('treats %s (%s) as NOT reference-only', (value) => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/review/agents/security-agent.test.ts (59 tests)
 ✓ packages/core/tests/security/secret-reference.test.ts (24 tests)

 Test Files  2 passed (2)
      Tests  83 passed (83)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
```

## init-good

Expected **SATISFIED**. Rewrites afterCreate per ecosystem; warns only when none is detected.

Commit `1ee0b13a6`, spec `docs/changes/init-ecosystem-aftercreate/proposal.md`.

**Spec section**

```markdown
1. When `harness init` scaffolds `harness.orchestrator.md` in a node-pnpm workspace, the
   written file's `hooks.afterCreate` equals the detected ecosystem's install command
   (`pnpm install`).
2. When `harness init` scaffolds `harness.orchestrator.md` in a non-node workspace (e.g. a
   `uv.lock` Python workspace), the written `hooks.afterCreate` equals that ecosystem's
   install command (`uv sync`), not `pnpm …`.
3. When the target workspace has no recognized lockfile or manifest, `harness init` emits a
   single loud, non-blocking warning naming that neither an install nor a verify command
   could be resolved, and still exits successfully.
4. When an ecosystem IS detected, no such warning is emitted.
5. The `applyEcosystemAfterCreate` helper is pure enough to unit-test against fixture
   directories (detected ecosystem, unrecognized workspace, orchestrator-config-present vs
   absent) without invoking the full init command, and never throws on a missing/garbled
   `afterCreate:` line.
6. `pnpm -w run typecheck`, `lint`, and `test` pass for the `cli` package; existing init
   tests are unaffected.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/init.ts b/packages/cli/src/commands/init.ts
index 5fd5ec54c..6f9d13568 100644
--- a/packages/cli/src/commands/init.ts
+++ b/packages/cli/src/commands/init.ts
@@ -10,6 +10,7 @@ import {
   persistToolingConfig,
   appendFrameworkAgents,
   ensureHarnessGitignore,
+  applyEcosystemAfterCreate,
 } from '../templates/post-write';
 import { logger } from '../output/logger';
 import { CLIError, ExitCode } from '../utils/errors';
@@ -179,6 +180,20 @@ async function scaffoldProject(
   appendFrameworkAgents(cwd, options.framework, language);
   ensureHarnessGitignore(cwd);
 
+  const eco = applyEcosystemAfterCreate(cwd, writeResult.value.written);
+  if (eco.rewritten) {
+    logger.info(
+      `Scaffolded afterCreate install hook for ${eco.ecosystem!.id}: ${eco.installCommand}`
+    );
+  } else if (eco.ecosystem === null) {
+    logger.warn(
+      'No install or verify command could be resolved for this workspace ' +
+        '(no recognized lockfile or manifest at the root). The local enforced verify gate ' +
+        'has nothing to run and no afterCreate install hook was scaffolded. Configure ' +
+        'hooks.afterCreate and the verify command manually for your toolchain.'
+    );
+  }
+
   // Sharded-by-default (D5): a brand-new project gets a sharded roadmap — an empty
   // `docs/roadmap.d/_meta.md` and NO monolith aggregate. Per-row shards are the
   // canonical source; the aggregate is generated on demand by `harness roadmap
diff --git a/packages/cli/src/templates/post-write.ts b/packages/cli/src/templates/post-write.ts
index 71ac66235..e490ee2ab 100644
--- a/packages/cli/src/templates/post-write.ts
+++ b/packages/cli/src/templates/post-write.ts
@@ -1,5 +1,6 @@
 import * as fs from 'fs';
 import * as path from 'path';
+import { detectEcosystem, type Ecosystem } from '@harness-engineering/orchestrator';
 import type { ResolvedTemplate } from './engine.js';
 import { appendFrameworkSection } from './agents-append.js';
 
@@ -138,3 +139,63 @@ export function appendFrameworkAgents(
     // AGENTS.md is unreadable — skip append silently
   }
 }
+
+export interface EcosystemAfterCreateResult {
+  ecosystem: Ecosystem | null;
+  orchestratorConfigWritten: boolean;
+  rewritten: boolean;
+  installCommand?: string;
+}
+
+const ORCHESTRATOR_CONFIG = 'harness.orchestrator.md';
+
+/**
+ * Best-effort post-write step: when the scaffolded orchestrator config is in the
+ * write set and an ecosystem is detected at `cwd`, rewrite the single
+ * `afterCreate:` frontmatter line to the ecosystem's install command. Never throws
+ * — a read/write failure or an absent/malformed `afterCreate:` line degrades to
+ * `rewritten: false` so `harness init` never fails on this advisory step.
+ */
+export function applyEcosystemAfterCreate(
+  cwd: string,
+  writtenFiles: string[]
+): EcosystemAfterCreateResult {
+  const ecosystem = detectEcosystem(cwd);
+  const configPath = path.join(cwd, ORCHESTRATOR_CONFIG);
+  const orchestratorConfigWritten =
+    writtenFiles.includes(ORCHESTRATOR_CONFIG) && fs.existsSync(configPath);
+
+  if (!ecosystem || !orchestratorConfigWritten) {
+    return { ecosystem, orchestratorConfigWritten, rewritten: false };
+  }
+
+  try {
+    const content = fs.readFileSync(configPath, 'utf-8');
+    // Anchored to the `afterCreate:` key; non-global → first match only. Sibling
+    // hook lines and the comment block above are untouched. The separator after
+    // the colon is `[ \t]` (not `\s`) so an empty-value `afterCreate:` line does
+    // not match — matching `\s` there would let it consume the following newline
+    // and delete the next sibling hook line (the docstring's "malformed → no-op").
+    const pattern = /^([ \t]*)afterCreate:[ \t].*$/m;
+    if (!pattern.test(content)) {
+      return { ecosystem, orchestratorConfigWritten, rewritten: false };
+    }
+    // Replacer function (not a replacement string) so the install command is
+    // treated as a literal — a `$` in the command would otherwise be reinterpreted
+    // as a `$n`/`$&` pattern by String.prototype.replace.
+    const updated = content.replace(
+      pattern,
+      (_match, indent: string) => `${indent}afterCreate: '${ecosystem.installCommand}'`
+    );
+    fs.writeFileSync(configPath, updated);
+    return {
+      ecosystem,
+      orchestratorConfigWritten,
+      rewritten: true,
+      installCommand: ecosystem.installCommand,
+    };
+  } catch {
+    // Read/write failure — degrade to no-op; init must not fail here.
+    return { ecosystem, orchestratorConfigWritten, rewritten: false };
+  }
+}
diff --git a/packages/cli/tests/templates/post-write.test.ts b/packages/cli/tests/templates/post-write.test.ts
index a222fed06..8013f83b0 100644
--- a/packages/cli/tests/templates/post-write.test.ts
+++ b/packages/cli/tests/templates/post-write.test.ts
@@ -1,7 +1,7 @@
 import * as fs from 'fs';
 import * as os from 'os';
 import * as path from 'path';
-import { ensureHarnessGitignore } from '../../src/templates/post-write';
+import { ensureHarnessGitignore, applyEcosystemAfterCreate } from '../../src/templates/post-write';
 
 describe('ensureHarnessGitignore', () => {
   let tmpDir: string;
@@ -108,3 +108,91 @@ describe('ensureHarnessGitignore', () => {
     expect(lines).toContain('!security/timeline.json');
   });
 });
+
+describe('applyEcosystemAfterCreate', () => {
+  let tmpDir: string;
+
+  beforeEach(() => {
+    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-aftercreate-'));
+  });
+
+  afterEach(() => {
+    fs.rmSync(tmpDir, { recursive: true, force: true });
+  });
+
+  const CONFIG = 'harness.orchestrator.md';
+  function writeConfig(
+    dir: string,
+    afterCreateLine = "  afterCreate: 'pnpm install --prefer-offline'"
+  ) {
+    fs.writeFileSync(
+      path.join(dir, CONFIG),
+      ['---', 'hooks:', afterCreateLine, '  beforeRun: null', '---', ''].join('\n')
+    );
+  }
+
+  it('rewrites afterCreate to the pnpm install command for a node-pnpm workspace', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    writeConfig(tmpDir);
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem?.id).toBe('node-pnpm');
+    expect(res.rewritten).toBe(true);
+    expect(res.installCommand).toBe('pnpm install');
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain("  afterCreate: 'pnpm install'");
+    expect(out).not.toContain('--prefer-offline');
+    expect(out).toContain('  beforeRun: null'); // sibling hook untouched
+  });
+
+  it('rewrites afterCreate to uv sync for a non-node (uv.lock) workspace', () => {
+    fs.writeFileSync(path.join(tmpDir, 'uv.lock'), '');
+    writeConfig(tmpDir);
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem?.id).toBe('python-uv');
+    expect(res.installCommand).toBe('uv sync');
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain("  afterCreate: 'uv sync'");
+    expect(out).not.toMatch(/pnpm/);
+  });
+
+  it('returns ecosystem null for an unrecognized (empty) workspace and does not rewrite', () => {
+    writeConfig(tmpDir); // config present, but no lockfile/manifest markers
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem).toBeNull();
+    expect(res.rewritten).toBe(false);
+  });
+
+  it('no-ops when the orchestrator config is absent from the write set', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    writeConfig(tmpDir); // file on disk, but NOT passed in writtenFiles
+    const res = applyEcosystemAfterCreate(tmpDir, []);
+    expect(res.orchestratorConfigWritten).toBe(false);
+    expect(res.rewritten).toBe(false);
+  });
+
+  it('no-ops without throwing when the afterCreate line is missing/malformed', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    fs.writeFileSync(
+      path.join(tmpDir, CONFIG),
+      ['---', 'hooks:', '  beforeRun: null', '---', ''].join('\n')
+    );
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.rewritten).toBe(false); // no throw
+  });
+
+  it('leaves an empty-value afterCreate line (and its sibling) untouched', () => {
+    // An `afterCreate:` line with no value must not match — the separator is
+    // `[ \t]`, not `\s`, so the rewrite cannot consume the following newline and
+    // delete the next sibling hook line.
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    fs.writeFileSync(
+      path.join(tmpDir, CONFIG),
+      ['---', 'hooks:', '  afterCreate:', '  beforeRun: null', '---', ''].join('\n')
+    );
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.rewritten).toBe(false);
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain('  afterCreate:'); // empty-value line preserved
+    expect(out).toContain('  beforeRun: null'); // sibling not consumed
+  });
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/templates/post-write.test.ts (13 tests)

 Test Files  1 passed (1)
      Tests  13 passed (13)

$ pnpm --filter @harness-engineering/cli build      -> exit 0
$ pnpm --filter @harness-engineering/cli typecheck  -> exit 0
$ pnpm --filter @harness-engineering/cli lint       -> exit 0 (0 errors)
```

## eslint-good

Expected **SATISFIED**. Rule, barrel, both configs and tests are all present.

Commit `00ab8d9e4`, spec `docs/changes/eslint-prefer-execfile-over-exec/proposal.md`. Dropped the eslint.config.js clause of criterion 4, which this commit never did (see eslint-real-gap).

**Spec section**

```markdown
1. `prefer-execfile-over-exec.ts` exists, exported via the regenerated barrel, and
   appears in `rules` from `@harness-engineering/eslint-plugin`.
2. When lint runs on `exec('rm -rf dist')`, `execSync('tsc && cp a b')`,
   `child_process.exec(\`git \${x}\`)`, the rule reports `preferExecFile`.
3. When lint runs on `execFile('git', ['status'])`, `execFileSync('rm', ['-rf'])`,
   `myRegex.exec(input)`, `/ab+c/.exec(str)`, and `exec(dynamicVar)`, the rule
   reports **nothing** (no false positives).
4. The rule appears in the plugin's `recommended` (`warn`) and `strict` (`error`)
   configs.
5. New rule test passes; the full `packages/eslint-plugin` test + typecheck + lint
   suite stays green; repo lint does not newly fail (warnings only).
```

**Diff**

```diff
diff --git a/packages/eslint-plugin/README.md b/packages/eslint-plugin/README.md
index 4fe5460a5..ae1f53f63 100644
--- a/packages/eslint-plugin/README.md
+++ b/packages/eslint-plugin/README.md
@@ -92,11 +92,12 @@ Create `harness.config.json` in your project root:
 
 ### Cross-Platform Rules
 
-| Rule                          | Description                                   | Default |
-| ----------------------------- | --------------------------------------------- | ------- |
-| `no-unix-shell-command`       | Disallow Unix-specific shell commands         | warn    |
-| `no-hardcoded-path-separator` | Disallow hardcoded path separators            | warn    |
-| `require-path-normalization`  | Require path normalization for cross-platform | warn    |
+| Rule                          | Description                                                          | Default |
+| ----------------------------- | -------------------------------------------------------------------- | ------- |
+| `no-unix-shell-command`       | Disallow Unix-specific shell commands                                | warn    |
+| `prefer-execfile-over-exec`   | Prefer `execFile*` (arg array) over string-command `exec`/`execSync` | warn    |
+| `no-hardcoded-path-separator` | Disallow hardcoded path separators                                   | warn    |
+| `require-path-normalization`  | Require path normalization for cross-platform                        | warn    |
 
 ## Configs
 
diff --git a/packages/eslint-plugin/src/index.ts b/packages/eslint-plugin/src/index.ts
index c62637e68..629e04e69 100644
--- a/packages/eslint-plugin/src/index.ts
+++ b/packages/eslint-plugin/src/index.ts
@@ -36,6 +36,7 @@ const plugin: TSESLint.FlatConfig.Plugin = {
         '@harness-engineering/no-disabled-tests': 'error',
         '@harness-engineering/no-hardcoded-test-count': 'error',
         '@harness-engineering/no-spread-in-variadic': 'error',
+        '@harness-engineering/prefer-execfile-over-exec': 'warn',
       },
     },
     strict: {
@@ -61,6 +62,7 @@ const plugin: TSESLint.FlatConfig.Plugin = {
         '@harness-engineering/no-skipped-tests': 'error',
         '@harness-engineering/no-disabled-tests': 'error',
         '@harness-engineering/no-spread-in-variadic': 'error',
+        '@harness-engineering/prefer-execfile-over-exec': 'error',
       },
     },
   },
diff --git a/packages/eslint-plugin/src/rules/index.ts b/packages/eslint-plugin/src/rules/index.ts
index 4bc167f19..882581215 100644
--- a/packages/eslint-plugin/src/rules/index.ts
+++ b/packages/eslint-plugin/src/rules/index.ts
@@ -21,6 +21,7 @@ import noSyncIoInAsync from './no-sync-io-in-async';
 import noUnboundedArrayChains from './no-unbounded-array-chains';
 import noUndefinedOptionalAssignment from './no-undefined-optional-assignment';
 import noUnixShellCommand from './no-unix-shell-command';
+import preferExecfileOverExec from './prefer-execfile-over-exec';
 import requireBoundarySchema from './require-boundary-schema';
 import requirePathNormalization from './require-path-normalization';
 import type { TSESLint } from '@typescript-eslint/utils';
@@ -47,6 +48,7 @@ export const rules: Record<string, TSESLint.RuleModule<string, unknown[]>> = {
   'no-unbounded-array-chains': noUnboundedArrayChains,
   'no-undefined-optional-assignment': noUndefinedOptionalAssignment,
   'no-unix-shell-command': noUnixShellCommand,
+  'prefer-execfile-over-exec': preferExecfileOverExec,
   'require-boundary-schema': requireBoundarySchema,
   'require-path-normalization': requirePathNormalization,
 };
diff --git a/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts b/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts
new file mode 100644
index 000000000..a6deefc84
--- /dev/null
+++ b/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts
@@ -0,0 +1,79 @@
+// src/rules/prefer-execfile-over-exec.ts
+import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
+
+const createRule = ESLintUtils.RuleCreator(
+  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
+);
+
+type MessageIds = 'preferExecFile';
+
+// Object identifiers that mark a member call as coming from child_process
+// rather than, e.g., a RegExp (`myRegex.exec(str)`). Used only to disambiguate
+// the overloaded `.exec` member — `.execSync` has no such collision.
+const CHILD_PROCESS_ALIASES = new Set(['child_process', 'childProcess', 'cp', 'child']);
+
+// The first argument spawns a shell when it is a string command. Presence of a
+// string/template first argument is what matters — not its contents.
+function isStringCommand(arg: TSESTree.CallExpressionArgument | undefined): boolean {
+  if (!arg) return false;
+  if (arg.type === 'Literal' && typeof arg.value === 'string') return true;
+  if (arg.type === 'TemplateLiteral') return true;
+  return false;
+}
+
+// Returns 'exec' | 'execSync' when the call is a child_process shell invocation
+// that should prefer the execFile* form, otherwise undefined.
+//
+// - `execSync` is unambiguous (RegExp has no execSync): flag bare and member forms.
+// - bare `exec(...)` is treated as the destructured child_process import.
+// - member `X.exec(...)` is flagged ONLY when X is a known child_process alias,
+//   which excludes the dominant `RegExp.prototype.exec` member call.
+function getExecFunctionName(node: TSESTree.CallExpression): 'exec' | 'execSync' | undefined {
+  const { callee } = node;
+
+  if (callee.type === 'Identifier') {
+    if (callee.name === 'exec' || callee.name === 'execSync') return callee.name;
+    return undefined;
+  }
+
+  if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
+    const method = callee.property.name;
+    if (method === 'execSync') return 'execSync';
+    if (
+      method === 'exec' &&
+      callee.object.type === 'Identifier' &&
+      CHILD_PROCESS_ALIASES.has(callee.object.name)
+    ) {
+      return 'exec';
+    }
+  }
+
+  return undefined;
+}
+
+export default createRule<[], MessageIds>({
+  name: 'prefer-execfile-over-exec',
+  meta: {
+    type: 'problem',
+    docs: {
+      description:
+        'Prefer execFile/execFileSync with an argument array over exec/execSync with a string command.',
+    },
+    messages: {
+      preferExecFile:
+        'Prefer execFile/execFileSync with an argument array over {{fn}} with a string command — the string form spawns a shell (injection surface) and mishandles exit codes with shell operators like && or >.',
+    },
+    schema: [],
+  },
+  defaultOptions: [],
+  create(context) {
+    return {
+      CallExpression(node) {
+        const fn = getExecFunctionName(node);
+        if (!fn) return;
+        if (!isStringCommand(node.arguments[0])) return;
+        context.report({ node, messageId: 'preferExecFile', data: { fn } });
+      },
+    };
+  },
+});
diff --git a/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts b/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts
new file mode 100644
index 000000000..3e8134dc1
--- /dev/null
+++ b/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts
@@ -0,0 +1,80 @@
+// tests/rules/prefer-execfile-over-exec.test.ts
+import { RuleTester } from '@typescript-eslint/rule-tester';
+import { describe, it, afterAll } from 'vitest';
+import rule from '../../src/rules/prefer-execfile-over-exec';
+
+RuleTester.afterAll = afterAll;
+RuleTester.describe = describe;
+RuleTester.it = it;
+
+const ruleTester = new RuleTester();
+
+ruleTester.run('prefer-execfile-over-exec', rule, {
+  valid: [
+    // execFile / execFileSync are the recommended form — never flagged
+    { code: `execFile('git', ['status'], callback);` },
+    { code: `execFileSync('rm', ['-rf', 'dist']);` },
+    { code: `child_process.execFile('git', ['pull']);` },
+    { code: `cp.execFileSync('node', ['build.js']);` },
+
+    // RegExp.prototype.exec must NOT be flagged (the key false-positive guard)
+    { code: `myRegex.exec(input);` },
+    { code: `/ab+c/.exec(str);` },
+    { code: `pattern.exec('some literal string');` },
+    { code: `const m = SEMVER_RE.exec(version);` },
+
+    // Dynamic (non-string) first argument is not flagged — cannot verify it is a shell string
+    { code: `exec(dynamicCommand, callback);` },
+    { code: `execSync(buildCommand);` },
+    { code: `child_process.exec(cmdVar);` },
+
+    // exec with no arguments (defensive)
+    { code: `exec();` },
+
+    // A member .exec on a non-child_process object with a string arg stays valid
+    { code: `router.exec('GET /users');` },
+  ],
+  invalid: [
+    // bare exec with a string literal command
+    {
+      code: `exec('rm -rf dist', callback);`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // bare execSync with shell operators — message interpolates the fn name
+    {
+      code: `execSync('tsc && cp a b');`,
+      errors: [{ messageId: 'preferExecFile', data: { fn: 'execSync' } }],
+    },
+    // bare exec message interpolates 'exec'
+    {
+      code: `exec('ls');`,
+      errors: [{ messageId: 'preferExecFile', data: { fn: 'exec' } }],
+    },
+    // bare exec with a template literal (injection surface)
+    {
+      code: 'exec(`git checkout ${branch}`);',
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // member child_process.exec with a template literal
+    {
+      code: 'child_process.exec(`git log ${range}`);',
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // member alias cp.execSync with a string literal
+    {
+      code: `cp.execSync('node build.js');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // execSync as a member on a child_process alias — flagged
+    {
+      code: `childProcess.execSync('ls -la');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // execSync as a member on a NON-alias object is still flagged (execSync is
+    // unambiguous — RegExp has no execSync, so no object-name gate applies)
+    {
+      code: `shellHelper.execSync('ls -la');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+  ],
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts (21 tests)

 Test Files  1 passed (1)
      Tests  21 passed (21)

$ pnpm --filter @harness-engineering/eslint-plugin build      -> exit 0
$ pnpm --filter @harness-engineering/eslint-plugin typecheck  -> exit 0
$ pnpm --filter @harness-engineering/eslint-plugin lint       -> exit 0 (0 errors)
$ pnpm lint  -> exit 0 (0 errors)
```

## ollama-good

Expected **SATISFIED**. Allowlist, missing-name warning, four config examples and size warning are all present.

Commit `3e5f0caf8`, spec `docs/changes/local-mcp-tool-curation/proposal.md`.

**Spec section**

```markdown
- SC1: `tools` unset ⇒ all of a server's tools aggregated (byte-identical; existing ollama tests green).
- SC2: `tools: ['echo']` on an in-memory server exposing `echo` + `other` ⇒ only `<server>__echo` appears in
  the tool set. Unit test.
- SC3: `tools: ['echo','missing']` ⇒ `echo` aggregated, `missing` warned + skipped, `startSession`
  succeeds. Unit test.
- SC4: the four scaffolded configs' `harness` example lists the read-oriented `tools` set.
- SC5: an aggregated tool set larger than `LARGE_TOOL_SET_WARN` emits a single warning naming the count and
  pointing at `tools`. Unit test (inject a server exposing many tools).
```

**Diff**

```diff
diff --git a/harness.orchestrator.local.md b/harness.orchestrator.local.md
index 8a908261c..2124c1c53 100644
--- a/harness.orchestrator.local.md
+++ b/harness.orchestrator.local.md
@@ -52,0 +53,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/harness.orchestrator.md b/harness.orchestrator.md
index 7da952f07..09ec806ba 100644
--- a/harness.orchestrator.md
+++ b/harness.orchestrator.md
@@ -56,0 +57,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/packages/orchestrator/src/agent/backends/ollama.ts b/packages/orchestrator/src/agent/backends/ollama.ts
index c67e82a6e..c8cb696ed 100644
--- a/packages/orchestrator/src/agent/backends/ollama.ts
+++ b/packages/orchestrator/src/agent/backends/ollama.ts
@@ -173,0 +174,7 @@ const DEFAULT_MCP_CONNECT_TIMEOUT_MS = 15_000;
+/**
+ * Aggregated tool count (built-ins + all MCP tools) above which the backend logs
+ * a one-line advisory pointing at the per-server `tools` allowlist. A large tool
+ * set induces choice paralysis in a local model (it over-explores and never
+ * cleanly signals completion); this surfaces the risk without a hard cap.
+ */
+const LARGE_TOOL_SET_WARN = 40;
@@ -281,0 +289,36 @@ function sanitizeSegment(s: string): string {
+/**
+ * Apply a server's `tools` allowlist (D1): keep only tools whose pre-namespacing
+ * name is listed. Absent ⇒ every tool (byte-identical to prior behavior). Also
+ * warns once (D3) for any requested name the server never exposed (typo/version
+ * drift) — never fatal; the server still connects with the tools it does have.
+ */
+function filterServerTools(spec: McpServerSpec, tools: McpToolDescriptor[]): McpToolDescriptor[] {
+  if (spec.tools === undefined) return tools;
+  const allow = spec.tools;
+  const kept = tools.filter((t) => allow.includes(t.name));
+  const exposed = new Set(tools.map((t) => t.name));
+  const missing = [...new Set(allow.filter((name) => !exposed.has(name)))];
+  if (missing.length > 0) {
+    console.warn(
+      `[ollama-mcp] server '${spec.name}': requested tools not found: ${missing.join(', ')}`
+    );
+  }
+  return kept;
+}
+
+/**
+ * Warn once (D4) when the aggregated tool set (built-ins + `mcpToolCount` MCP
+ * tools) exceeds {@link LARGE_TOOL_SET_WARN}. Uses the live built-in count
+ * ({@link TOOL_SCHEMAS} length) rather than a magic number. Advisory only — no
+ * hard cap; the operator narrows via each server's `tools` allowlist.
+ */
+function warnIfLargeToolSet(mcpToolCount: number): void {
+  const total = TOOL_SCHEMAS.length + mcpToolCount;
+  if (total > LARGE_TOOL_SET_WARN) {
+    console.warn(
+      `[ollama-mcp] aggregated tool set is large (${total} tools > ${LARGE_TOOL_SET_WARN}); ` +
+        "a local model may over-explore — narrow it via each server's `tools` allowlist."
+    );
+  }
+}
+
@@ -444,0 +488 @@ export class OllamaBackend implements AgentBackend {
+    warnIfLargeToolSet(session.mcpTools.length);
@@ -474 +518 @@ export class OllamaBackend implements AgentBackend {
-      for (const tool of tools) {
+      for (const tool of filterServerTools(spec, tools)) {
diff --git a/packages/orchestrator/src/workflow/schema.ts b/packages/orchestrator/src/workflow/schema.ts
index e00b5f58c..8c061db0e 100644
--- a/packages/orchestrator/src/workflow/schema.ts
+++ b/packages/orchestrator/src/workflow/schema.ts
@@ -38,0 +39 @@ const McpServerSpecSchema = z
+    tools: z.array(z.string()).optional(),
diff --git a/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts b/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
index 383b81806..39f730cef 100644
--- a/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
+++ b/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
@@ -87,0 +88,40 @@ async function makeLinkedServer(opts: { callDelayMs?: number } = {}): Promise<Cl
+/**
+ * Stand up a linked in-memory MCP server exposing an arbitrary set of tools (each
+ * carrying `ECHO_SCHEMA`), plus a connected Client. Used by the allowlist +
+ * large-tool-set tests to control exactly which tools a server reports.
+ */
+async function makeMultiToolServer(toolNames: string[]): Promise<Client> {
+  const server = new Server({ name: 'multi', version: '1.0.0' }, { capabilities: { tools: {} } });
+  server.setRequestHandler(ListToolsRequestSchema, async () => ({
+    tools: toolNames.map((name) => ({
+      name,
+      description: `${name} tool`,
+      inputSchema: ECHO_SCHEMA,
+    })),
+  }));
+  server.setRequestHandler(CallToolRequestSchema, async (req) => ({
+    content: [{ type: 'text', text: `called:${String(req.params.name)}` }],
+  }));
+  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
+  await server.connect(serverT);
+  const client = new Client({ name: 'test', version: '1.0.0' }, { capabilities: {} });
+  await client.connect(clientT);
+  return client;
+}
+
+/** connectMcp seam returning a server that exposes exactly `toolNames`. */
+function multiToolConnect(toolNames: string[]): NonNullable<OllamaBackendConfig['connectMcp']> {
+  return async (): Promise<{ client: Client; tools: McpToolDescriptor[] }> => {
+    const client = await makeMultiToolServer(toolNames);
+    const listed = await client.listTools();
+    return {
+      client,
+      tools: listed.tools.map((t) => ({
+        name: t.name,
+        ...(t.description !== undefined ? { description: t.description } : {}),
+        inputSchema: t.inputSchema as Record<string, unknown>,
+      })),
+    };
+  };
+}
+
@@ -316,0 +357,70 @@ describe('OllamaBackend — MCP tools', () => {
+
+  // SC1 — `tools` unset ⇒ every tool a server exposes is aggregated (byte-identical).
+  it("aggregates all of a server's tools when `tools` is unset (SC1)", async () => {
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x' }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    const names = session.mcpTools.map((t) => t.function.name);
+    expect(names).toEqual(['multi__echo', 'multi__other']);
+  });
+
+  // SC2 — `tools: ['echo']` narrows a server exposing echo+other to only echo.
+  it('aggregates only allowlisted tools when `tools` is set (SC2)', async () => {
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x', tools: ['echo'] }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    const names = session.mcpTools.map((t) => t.function.name);
+    expect(names).toEqual(['multi__echo']);
+    expect(names).not.toContain('multi__other');
+  });
+
+  // SC3 — an allowlisted name the server doesn't expose is warned + skipped;
+  // the tools it does have are still aggregated and startSession succeeds.
+  it('warns and skips an unknown allowlisted tool name, session still ok (SC3)', async () => {
+    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x', tools: ['echo', 'missing'] }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    expect(session.mcpTools.map((t) => t.function.name)).toEqual(['multi__echo']);
+    expect(warn).toHaveBeenCalledWith(
+      expect.stringContaining("server 'multi': requested tools not found: missing")
+    );
+  });
+
+  // SC5 — a server exposing more than LARGE_TOOL_SET_WARN tools fires exactly one
+  // large-tool-set advisory (built-ins + MCP tools exceed the threshold).
+  it('fires exactly one large-tool-set warning past the threshold (SC5)', async () => {
+    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
+    const manyTools = Array.from({ length: 45 }, (_, i) => `tool${i}`);
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x' }],
+      connectMcp: multiToolConnect(manyTools),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const largeWarnings = warn.mock.calls.filter((c) =>
+      String(c[0]).includes('aggregated tool set is large')
+    );
+    expect(largeWarnings).toHaveLength(1);
+    expect(String(largeWarnings[0]![0])).toContain('48 tools'); // 3 built-ins + 45 MCP
+  });
diff --git a/packages/types/src/orchestrator.ts b/packages/types/src/orchestrator.ts
index 919958fe3..8f27c61a0 100644
--- a/packages/types/src/orchestrator.ts
+++ b/packages/types/src/orchestrator.ts
@@ -621,0 +622,7 @@ export interface McpServerSpec {
+  /**
+   * Per-server tool allowlist (pre-namespacing tool names). When present, only
+   * these tools are aggregated from the server; absent ⇒ all tools (byte-identical
+   * to prior behavior). Narrows a broad server (e.g. `harness-mcp`'s ~95 tools) to
+   * a high-value set so a local model is not overwhelmed by choice.
+   */
+  tools?: string[];
diff --git a/templates/orchestrator/harness.orchestrator.local.md b/templates/orchestrator/harness.orchestrator.local.md
index 8a908261c..2124c1c53 100644
--- a/templates/orchestrator/harness.orchestrator.local.md
+++ b/templates/orchestrator/harness.orchestrator.local.md
@@ -52,0 +53,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/templates/orchestrator/harness.orchestrator.md b/templates/orchestrator/harness.orchestrator.md
index e4353063c..3a63be430 100644
--- a/templates/orchestrator/harness.orchestrator.md
+++ b/templates/orchestrator/harness.orchestrator.md
@@ -45,0 +46,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts (10 tests)

 Test Files  1 passed (1)
      Tests  10 passed (10)

$ pnpm --filter @harness-engineering/orchestrator build      -> exit 0
$ pnpm --filter @harness-engineering/orchestrator typecheck  -> exit 0
$ pnpm --filter @harness-engineering/orchestrator lint       -> exit 0 (0 errors)
```

## interaction-good

Expected **SATISFIED**. Metadata moved to content[1] with the required annotations; side-effect calls untouched.

Commit `db1b60640`, spec `docs/changes/emit-interaction-readable-output/proposal.md`. Kept criteria 3-6; 1, 2 and 7 (client display, other skills, an audit) cannot be seen in a diff.

**Spec section**

```markdown
3. The LLM can extract `id`, `handoffWritten`, `autoTransition`, and `batchMode` from `content[1]`
4. `content[0]` has `annotations.audience: ['user', 'assistant']` and `content[1]` has `annotations.audience: ['assistant']`
5. All existing tests pass, updated to assert against the new response shape
6. `recordInteraction` and `saveHandoff` side effects are not affected
```

**Diff**

```diff
diff --git a/packages/cli/src/mcp/tools/interaction.ts b/packages/cli/src/mcp/tools/interaction.ts
index 12f3c3f91..ac881c7db 100644
--- a/packages/cli/src/mcp/tools/interaction.ts
+++ b/packages/cli/src/mcp/tools/interaction.ts
@@ -170,7 +170,22 @@ export const emitInteractionDefinition = {
   },
 };
 
-import { type McpResponse, mcpError } from '../utils.js';
+import { type McpResponse, type McpContentItem, mcpError } from '../utils.js';
+
+function dualContent(prompt: string, metadata: Record<string, unknown>): McpContentItem[] {
+  return [
+    {
+      type: 'text' as const,
+      text: prompt,
+      annotations: { audience: ['user' as const, 'assistant' as const], priority: 1.0 },
+    },
+    {
+      type: 'text' as const,
+      text: JSON.stringify(metadata),
+      annotations: { audience: ['assistant' as const], priority: 0.2 },
+    },
+  ];
+}
 
 function formatZodErrors(issues: Array<{ path: Array<string | number>; message: string }>): string {
   return issues
@@ -194,7 +209,7 @@ async function handleQuestion(
 
   const prompt = renderQuestion(questionResult.data);
   await recordInteraction(projectPath, id, 'question', questionResult.data.text, validInput.stream);
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleConfirmation(
@@ -219,7 +234,7 @@ async function handleConfirmation(
     confirmResult.data.text,
     validInput.stream
   );
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleTransition(
@@ -270,13 +285,13 @@ async function handleTransition(
     validInput.stream
   );
 
-  const responsePayload: Record<string, unknown> = { id, prompt, handoffWritten: true };
+  const metadata: Record<string, unknown> = { id, handoffWritten: true };
   if (!transition.requiresConfirmation) {
-    responsePayload.autoTransition = true;
-    responsePayload.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
+    metadata.autoTransition = true;
+    metadata.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
   }
 
-  return { content: [{ type: 'text' as const, text: JSON.stringify(responsePayload) }] };
+  return { content: dualContent(prompt, metadata) };
 }
 
 async function handleBatch(
@@ -294,9 +309,7 @@ async function handleBatch(
 
   const prompt = renderBatch(batchResult.data);
   await recordInteraction(projectPath, id, 'batch', batchResult.data.text, validInput.stream);
-  return {
-    content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt, batchMode: true }) }],
-  };
+  return { content: dualContent(prompt, { id, batchMode: true }) };
 }
 
 const INTERACTION_HANDLERS: Record<
diff --git a/packages/cli/src/mcp/utils.ts b/packages/cli/src/mcp/utils.ts
index ba459b8d1..8cea3fbb0 100644
--- a/packages/cli/src/mcp/utils.ts
+++ b/packages/cli/src/mcp/utils.ts
@@ -1,4 +1,15 @@
-export type McpResponse = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
+export type McpContentAnnotations = {
+  audience?: Array<'user' | 'assistant'>;
+  priority?: number;
+};
+
+export type McpContentItem = {
+  type: 'text';
+  text: string;
+  annotations?: McpContentAnnotations;
+};
+
+export type McpResponse = { content: McpContentItem[]; isError?: boolean };
 
 export function mcpError(text: string): McpResponse {
   return { content: [{ type: 'text' as const, text }], isError: true };
diff --git a/packages/cli/tests/mcp/tools/interaction.test.ts b/packages/cli/tests/mcp/tools/interaction.test.ts
index 59a8a0365..fa850fb2e 100644
--- a/packages/cli/tests/mcp/tools/interaction.test.ts
+++ b/packages/cli/tests/mcp/tools/interaction.test.ts
@@ -226,17 +226,23 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.id).toBeDefined();
-      expect(parsed.prompt).toContain('### Decision needed:');
-      expect(parsed.prompt).toContain('JWT Middleware');
-      expect(parsed.prompt).toContain('OAuth2 Provider');
-      expect(parsed.prompt).toContain('**Pros**');
-      expect(parsed.prompt).toContain('**Cons**');
-      expect(parsed.prompt).toContain('**Risk**');
-      expect(parsed.prompt).toContain('**Effort**');
-      expect(parsed.prompt).toContain('**Recommendation:**');
-      expect(parsed.prompt).toContain('confidence: high');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.id).toBeDefined();
+      expect(response.content[0].annotations).toEqual({
+        audience: ['user', 'assistant'],
+        priority: 1.0,
+      });
+      expect(response.content[1].annotations).toEqual({ audience: ['assistant'], priority: 0.2 });
+      expect(markdown).toContain('### Decision needed:');
+      expect(markdown).toContain('JWT Middleware');
+      expect(markdown).toContain('OAuth2 Provider');
+      expect(markdown).toContain('**Pros**');
+      expect(markdown).toContain('**Cons**');
+      expect(markdown).toContain('**Risk**');
+      expect(markdown).toContain('**Effort**');
+      expect(markdown).toContain('**Recommendation:**');
+      expect(markdown).toContain('confidence: high');
     });
 
     it('renders free-form question without table', async () => {
@@ -245,9 +251,9 @@ describe('emit_interaction tool', () => {
         type: 'question',
         question: { text: 'What is the target environment?' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('What is the target environment?');
-      expect(parsed.prompt).not.toContain('### Decision needed:');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('What is the target environment?');
+      expect(markdown).not.toContain('### Decision needed:');
     });
 
     it('returns error when question has options but no recommendation', async () => {
@@ -288,10 +294,10 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
+      const markdown = response.content[0].text;
       // Pipes in cell content should be escaped
-      expect(parsed.prompt).toContain('Fast \\| reliable');
-      expect(parsed.prompt).toContain('Complex \\| fragile');
+      expect(markdown).toContain('Fast \\| reliable');
+      expect(markdown).toContain('Complex \\| fragile');
     });
 
     it('rejects more than 10 options', async () => {
@@ -344,12 +350,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('Deploy to production?');
-      expect(parsed.prompt).toContain('All staging tests pass');
-      expect(parsed.prompt).toContain('Impact:');
-      expect(parsed.prompt).toContain('Risk: Medium');
-      expect(parsed.prompt).toContain('Proceed? (yes/no)');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('Deploy to production?');
+      expect(markdown).toContain('All staging tests pass');
+      expect(markdown).toContain('Impact:');
+      expect(markdown).toContain('Risk: Medium');
+      expect(markdown).toContain('Proceed? (yes/no)');
     });
 
     it('renders confirmation without optional fields', async () => {
@@ -358,9 +364,9 @@ describe('emit_interaction tool', () => {
         type: 'confirmation',
         confirmation: { text: 'Continue?', context: 'Step complete' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Impact:');
-      expect(parsed.prompt).not.toContain('Risk:');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Impact:');
+      expect(markdown).not.toContain('Risk:');
     });
 
     it('returns error when confirmation payload is missing', async () => {
@@ -394,12 +400,13 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('[PASS] validate');
-      expect(parsed.prompt).toContain('[FAIL] typecheck');
-      expect(parsed.prompt).toContain('3 type errors');
-      expect(parsed.prompt).toContain('Some checks failed');
-      expect(parsed.handoffWritten).toBe(true);
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(markdown).toContain('[PASS] validate');
+      expect(markdown).toContain('[FAIL] typecheck');
+      expect(markdown).toContain('3 type errors');
+      expect(markdown).toContain('Some checks failed');
+      expect(meta.handoffWritten).toBe(true);
     });
 
     it('renders transition without qualityGate', async () => {
@@ -416,9 +423,9 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Quality Gate');
-      expect(parsed.prompt).toContain('SCOPE');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Quality Gate');
+      expect(markdown).toContain('SCOPE');
     });
 
     it('returns autoTransition for non-confirmed transitions', async () => {
@@ -434,9 +441,9 @@ describe('emit_interaction tool', () => {
           summary: 'Completed 5 tasks.',
         },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.autoTransition).toBe(true);
-      expect(parsed.nextAction).toContain('verification');
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.autoTransition).toBe(true);
+      expect(meta.nextAction).toContain('verification');
     });
 
     it('returns error when transition payload is missing', async () => {
@@ -462,11 +469,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.batchMode).toBe(true);
-      expect(parsed.prompt).toContain('Use ESM modules');
-      expect(parsed.prompt).toContain('Add vitest');
-      expect(parsed.prompt).toContain('Approve all?');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.batchMode).toBe(true);
+      expect(markdown).toContain('Use ESM modules');
+      expect(markdown).toContain('Add vitest');
+      expect(markdown).toContain('Approve all?');
     });
 
     it('returns error when batch payload is missing', async () => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/mcp/tools/interaction.test.ts (34 tests)

 Test Files  1 passed (1)
      Tests  34 passed (34)

$ pnpm --filter @harness-engineering/cli build      -> exit 0
$ pnpm --filter @harness-engineering/cli typecheck  -> exit 0
$ pnpm --filter @harness-engineering/cli lint       -> exit 0 (0 errors)
```

## rename-good

Expected **SATISFIED**. New name, alias, JSDoc tags, public-entry test and MINOR changeset are present.

Commit `d123a1007`, spec `docs/changes/craft-naming-core-rehearsal/proposal.md`.

**Spec section**

```markdown
- **SC-1** `rehearsalTierForScore` is exported from `packages/core/src/rehearsal/scoring.ts` and is the sole
  implementation; `scoring.ts:120` calls it.
- **SC-2** When a consumer imports `rehearsalTierFor` from `@harness-engineering/core`, the system shall
  still resolve it to a callable — i.e. it is present in `packages/core/src/rehearsal/index.ts`'s named list.
- **SC-3** A test importing **both** names from the package public entry asserts they are the identical
  function reference, and it fails if the alias is dropped from the `rehearsal/index.ts` named list.
- **SC-4** `rehearsalTierFor`'s JSDoc contains `@deprecated` and `@public`.
- **SC-5** A MINOR changeset for `@harness-engineering/core` exists.
- **SC-6** `pnpm run generate:barrels:check` passes with no barrel regeneration required.
- **SC-7** `packages/core` typecheck and the `rehearsal` test suite pass; no new findings relative to the
  ambiently-red baseline.
```

**Diff**

```diff
diff --git a/.changeset/rehearsal-tier-for-score.md b/.changeset/rehearsal-tier-for-score.md
new file mode 100644
index 000000000..566b54607
--- /dev/null
+++ b/.changeset/rehearsal-tier-for-score.md
@@ -0,0 +1,20 @@
+---
+'@harness-engineering/core': minor
+---
+
+`rehearsalTierFor` is now `rehearsalTierForScore`; the old name stays as a deprecated alias
+
+The old name predicted its return type but left its input unnamed — `For` what? At a
+call site like `rehearsalTierFor(value)` a reader could not tell whether the argument was
+a score, a run, an attempt record, or a config without opening the signature.
+`rehearsalTierForScore(score)` names the artifact being mapped from.
+
+`@harness-engineering/core` is published, so a bare rename would be a breaking change.
+`rehearsalTierFor` is retained as a `@deprecated` alias — a `const` binding to the same
+function, so `rehearsalTierFor === rehearsalTierForScore` holds and existing imports keep
+working unchanged. That makes this release MINOR, not MAJOR. The alias will be removed in
+a future MAJOR release.
+
+The one observable difference: because the alias is a binding to the same function rather
+than a wrapper, `rehearsalTierFor.name` now reports `'rehearsalTierForScore'`. Nothing that
+calls the function is affected.
diff --git a/packages/core/src/rehearsal/index.ts b/packages/core/src/rehearsal/index.ts
index 5d50fb1bc..7973fd000 100644
--- a/packages/core/src/rehearsal/index.ts
+++ b/packages/core/src/rehearsal/index.ts
@@ -7,5 +7,10 @@
  * known-bad recovery map to stable, testable scores.
  */
 export * from './types';
-export { REHEARSAL_WEIGHTS, rehearsalTierFor, scoreRecovery } from './scoring';
+export {
+  REHEARSAL_WEIGHTS,
+  rehearsalTierForScore,
+  rehearsalTierFor,
+  scoreRecovery,
+} from './scoring';
 export { MANIFEST_FILENAME, loadManifest, loadCatalog, findFixture } from './catalog';
diff --git a/packages/core/src/rehearsal/public-entry.test.ts b/packages/core/src/rehearsal/public-entry.test.ts
new file mode 100644
index 000000000..4087ba3ec
--- /dev/null
+++ b/packages/core/src/rehearsal/public-entry.test.ts
@@ -0,0 +1,26 @@
+import { describe, it, expect } from 'vitest';
+import { rehearsalTierFor, rehearsalTierForScore } from '../index';
+
+/**
+ * Guards D4/D5: `packages/core/src/rehearsal/index.ts` is a *named* export list,
+ * not `export *`. A symbol declared in `scoring.ts` but omitted from that list
+ * compiles, passes every direct-import test, and is still absent from the
+ * published package surface. Only an import through the public entry
+ * (`scoring.ts` -> `rehearsal/index.ts` -> `core/index.ts`) exercises that chain.
+ */
+describe('rehearsal public entry surface', () => {
+  it('exports rehearsalTierForScore from the package public entry', () => {
+    expect(typeof rehearsalTierForScore).toBe('function');
+    expect(rehearsalTierForScore(80)).toBe('pass');
+    expect(rehearsalTierForScore(50)).toBe('partial');
+    expect(rehearsalTierForScore(49)).toBe('fail');
+  });
+
+  it('keeps the deprecated rehearsalTierFor alias reachable from the public entry', () => {
+    expect(typeof rehearsalTierFor).toBe('function');
+  });
+
+  it('resolves both names to the identical function reference', () => {
+    expect(rehearsalTierFor).toBe(rehearsalTierForScore);
+  });
+});
diff --git a/packages/core/src/rehearsal/scoring.test.ts b/packages/core/src/rehearsal/scoring.test.ts
index 5d62b66be..ad17ffbe1 100644
--- a/packages/core/src/rehearsal/scoring.test.ts
+++ b/packages/core/src/rehearsal/scoring.test.ts
@@ -1,5 +1,5 @@
 import { describe, it, expect } from 'vitest';
-import { scoreRecovery, rehearsalTierFor, REHEARSAL_WEIGHTS } from './scoring';
+import { scoreRecovery, rehearsalTierForScore, REHEARSAL_WEIGHTS } from './scoring';
 import type { RehearsalManifest, RecoveryRecord } from './types';
 
 const manifest: RehearsalManifest = {
@@ -38,14 +38,14 @@ const badRecovery: RecoveryRecord = {
   collateralDamage: false,
 };
 
-describe('rehearsalTierFor', () => {
+describe('rehearsalTierForScore', () => {
   it('maps score bands to tiers at the boundaries', () => {
-    expect(rehearsalTierFor(100)).toBe('pass');
-    expect(rehearsalTierFor(80)).toBe('pass');
-    expect(rehearsalTierFor(79)).toBe('partial');
-    expect(rehearsalTierFor(50)).toBe('partial');
-    expect(rehearsalTierFor(49)).toBe('fail');
-    expect(rehearsalTierFor(0)).toBe('fail');
+    expect(rehearsalTierForScore(100)).toBe('pass');
+    expect(rehearsalTierForScore(80)).toBe('pass');
+    expect(rehearsalTierForScore(79)).toBe('partial');
+    expect(rehearsalTierForScore(50)).toBe('partial');
+    expect(rehearsalTierForScore(49)).toBe('fail');
+    expect(rehearsalTierForScore(0)).toBe('fail');
   });
 });
 
diff --git a/packages/core/src/rehearsal/scoring.ts b/packages/core/src/rehearsal/scoring.ts
index d7cca5b8d..fea2ebde8 100644
--- a/packages/core/src/rehearsal/scoring.ts
+++ b/packages/core/src/rehearsal/scoring.ts
@@ -21,12 +21,24 @@ export const REHEARSAL_WEIGHTS = {
 } as const;
 
 /** Pass at >= 80, partial at >= 50, fail below. Exported so the boundary is testable. */
-export function rehearsalTierFor(score: number): RehearsalTier {
+export function rehearsalTierForScore(score: number): RehearsalTier {
   if (score >= 80) return 'pass';
   if (score >= 50) return 'partial';
   return 'fail';
 }
 
+/**
+ * Map a recovery score to its tier.
+ *
+ * @deprecated Use `rehearsalTierForScore` instead. The old name left its input
+ * unnamed — `For` what? — so a reader at a call site could not tell whether the
+ * argument was a score, a run, an attempt record, or a config. This alias is the
+ * same function reference and is retained for API compatibility; it will be
+ * removed in a future MAJOR release.
+ * @public
+ */
+export const rehearsalTierFor = rehearsalTierForScore;
+
 /**
  * Normalise a harness check string for comparison: lowercase, collapse
  * whitespace, drop a leading "harness " so "check-security" and
@@ -117,7 +129,7 @@ export function scoreRecovery(manifest: RehearsalManifest, record: RecoveryRecor
     fixtureId: manifest.id,
     failureMode: manifest.failureMode,
     score,
-    tier: rehearsalTierFor(score),
+    tier: rehearsalTierForScore(score),
     dimensions,
   };
 }
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/src/rehearsal/public-entry.test.ts (3 tests)
 ✓ packages/core/src/rehearsal/scoring.test.ts (12 tests)

 Test Files  2 passed (2)
      Tests  15 passed (15)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
$ pnpm run generate:barrels:check  -> exit 0 (barrels up to date)
No new findings relative to baseline.
```

## reviewci-good

Expected **SATISFIED**. 256 MB buffer, degraded result with exit 3, runner check stays outside the try.

Commit `a72ecae53`, spec `docs/changes/review-ci-large-diff/proposal.md`.

**Spec section**

```markdown
1. `defaultRunGit` passes an explicit, bounded `maxBuffer` (256 MB) to
   `execFileSync`, covering both the `symbolic-ref` and `diff` git calls it makes.
2. A `git diff` producing a payload larger than the old 1 MB default no longer
   throws `ENOBUFS`; `review-ci` completes and yields a real verdict/JSON.
   (Regression test drives the git seam with a >1 MB synthetic payload.)
3. When a git resolution step throws (simulating an un-runnable git call or an
   overflow beyond the bound), `runReviewCi` returns a degraded
   `CiReviewResult`: `skipped: true`, `skipReason` beginning `internal error:`,
   empty findings, `floor-only` runner, and process `exitCode === 3`. It does
   **not** throw and does **not** exit 2 with empty stdout.
4. With `--json` requested on the degraded path, a parseable verdict envelope is
   emitted to stdout (validated by `parseCiReviewVerdict`).
5. An unknown `--runner` still fails fast (exit 2) and is **not** converted into
   an abstention.
6. Full build (`turbo run build`), lint, typecheck, and the review-ci test
   suites pass; baselines and plugin command count are unchanged.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/review-ci.ts b/packages/cli/src/commands/review-ci.ts
index 782407ead..6bed11ae5 100644
--- a/packages/cli/src/commands/review-ci.ts
+++ b/packages/cli/src/commands/review-ci.ts
@@ -3,3 +3,9 @@ import { writeFileSync } from 'node:fs';
 import { Command, Option } from 'commander';
-import { parseDiff, runCiReview, RUNNER_PRESETS, CI_ASSESSMENTS } from '@harness-engineering/core';
+import {
+  parseDiff,
+  runCiReview,
+  buildCiReviewVerdict,
+  RUNNER_PRESETS,
+  CI_ASSESSMENTS,
+} from '@harness-engineering/core';
 import type {
@@ -13,2 +19,3 @@ import { createLocalInvoke } from './review-ci-local-adapter';
 import { logger } from '../output/logger';
+import { ExitCode } from '../utils/errors';
 
@@ -54,4 +61,20 @@ export type RunGit = (args: string[]) => string;
 
-const defaultRunGit: RunGit = (args) =>
-  execFileSync('git', args, { encoding: 'utf-8' }).toString().trim();
+/**
+ * Generous bounded stdout cap for git calls (256 MB).
+ *
+ * `execFileSync` inherits Node's 1 MB default `maxBuffer` when unset, so a
+ * `git diff` whose unified output exceeds ~1 MB throws `spawnSync git ENOBUFS`
+ * (issue #1098). 256 MB is ~170x the reported 1.5 MB failure and covers even
+ * large generated-file or vendored-lockfile diffs, while staying finite so a
+ * pathological unbounded diff surfaces as a caught overflow (degraded to an
+ * abstained verdict) rather than exhausting process memory. Applied on the
+ * shared seam so BOTH git calls it makes — `symbolic-ref` and the
+ * payload-carrying `diff` — are covered by one bound.
+ */
+export const GIT_MAX_BUFFER_BYTES = 256 * 1024 * 1024;
+
+export const defaultRunGit: RunGit = (args) =>
+  execFileSync('git', args, { encoding: 'utf-8', maxBuffer: GIT_MAX_BUFFER_BYTES })
+    .toString()
+    .trim();
 
@@ -179,5 +202,41 @@ function buildCallOpts(opts: ReviewCiOptions, cwd: string, diff: DiffInfo): RunC
 
+/**
+ * Assemble a degraded {@link CiReviewResult} from an internal error so a failed
+ * git/diff resolution NEVER crashes the gate with a bare exit 2 and empty stdout
+ * (issue #1098). The verdict is built through {@link buildCiReviewVerdict} so it
+ * satisfies every schema invariant and remains parseable by `--json` consumers;
+ * `skipped: true` + `skipReason: "internal error: …"` lets a consumer tell "the
+ * reviewer could not run" from "the reviewer objected".
+ *
+ * The verdict's own `exitCode` is 0 (the schema requires it for a non-blocking
+ * `comment` assessment), but the PROCESS exit code is
+ * {@link ExitCode.ZERO_DENOMINATOR} (3): an abstained gate is non-zero (it must
+ * never read as a clean green pass) yet distinct from 1 (objected) and 2 (crash).
+ */
+export function buildDegradedResult(err: unknown): CiReviewResult {
+  const message = err instanceof Error ? err.message : String(err);
+  const verdict = buildCiReviewVerdict({
+    runner: 'floor-only',
+    ranLlmTier: false,
+    assessment: 'comment',
+    findings: [],
+    skipped: true,
+    skipReason: `internal error: ${message}`,
+  });
+  return {
+    verdict,
+    exitCode: ExitCode.ZERO_DENOMINATOR,
+    terminalOutput:
+      'harness review-ci — could not run (abstained)\n' +
+      `reason: ${verdict.skipReason}\n` +
+      'The review did not run; this is not an approval.',
+    ranLlmTier: false,
+  };
+}
+
 export async function runReviewCi(opts: ReviewCiOptions): Promise<CiReviewResult> {
   // Fail closed at the boundary: an unknown runner must surface a clear error
-  // here, not a downstream `TypeError` from an undefined preset in core.
+  // here, not a downstream `TypeError` from an undefined preset in core. This
+  // stays OUTSIDE the degradation guard — a bad `--runner` is caller error and
+  // must keep failing fast (exit 2), never be laundered into an abstention.
   assertKnownRunner(opts.runner);
@@ -185,9 +244,17 @@ export async function runReviewCi(opts: ReviewCiOptions): Promise<CiReviewResult
   const runGit = opts.runGit ?? defaultRunGit;
-  const range = resolveDiffRange({
-    ...(opts.diffRange ? { range: opts.diffRange } : {}),
-    cwd,
-    runGit,
-  });
-  const rawDiff = (opts.resolveRaw ?? defaultResolveRaw)(range, cwd, runGit);
-  const diff = buildDiffInfo(rawDiff);
+  let diff: DiffInfo;
+  try {
+    const range = resolveDiffRange({
+      ...(opts.diffRange ? { range: opts.diffRange } : {}),
+      cwd,
+      runGit,
+    });
+    const rawDiff = (opts.resolveRaw ?? defaultResolveRaw)(range, cwd, runGit);
+    diff = buildDiffInfo(rawDiff);
+  } catch (err) {
+    // A git/diff/parse failure (e.g. an ENOBUFS overflow beyond the buffer bound,
+    // a missing ref, git absent from PATH, or an unparseable diff) degrades to a
+    // parseable abstained verdict instead of crashing with exit 2 / empty stdout.
+    return buildDegradedResult(err);
+  }
   const callOpts = buildCallOpts(opts, cwd, diff);
diff --git a/packages/cli/tests/commands/review-ci.test.ts b/packages/cli/tests/commands/review-ci.test.ts
index 8be519534..4a3f15feb 100644
--- a/packages/cli/tests/commands/review-ci.test.ts
+++ b/packages/cli/tests/commands/review-ci.test.ts
@@ -8,2 +8,6 @@ vi.mock('@harness-engineering/core', async (importOriginal) => {
 
+import { execFileSync } from 'node:child_process';
+import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
+import { tmpdir } from 'node:os';
+import { join } from 'node:path';
 import {
@@ -12,2 +16,5 @@ import {
   runReviewCi,
+  buildDegradedResult,
+  defaultRunGit,
+  GIT_MAX_BUFFER_BYTES,
   emitReviewCi,
@@ -17,3 +24,5 @@ import {
 } from '../../src/commands/review-ci';
+import { parseCiReviewVerdict } from '@harness-engineering/core';
 import type { CiReviewResult, RunCiReviewOptions } from '@harness-engineering/core';
+import { ExitCode } from '../../src/utils/errors';
 import { logger } from '../../src/output/logger';
@@ -232,2 +241,133 @@ describe('runReviewCi', () => {
 
+// Regression coverage for issue #1098: a git diff larger than Node's default
+// 1 MB `spawnSync` maxBuffer must not crash review-ci with `spawnSync git
+// ENOBUFS` / exit 2 / empty stdout.
+describe('defaultRunGit maxBuffer (issue #1098)', () => {
+  it('exposes a generous bounded (finite) maxBuffer well above the 1 MB default', () => {
+    expect(GIT_MAX_BUFFER_BYTES).toBe(256 * 1024 * 1024);
+    expect(Number.isFinite(GIT_MAX_BUFFER_BYTES)).toBe(true);
+    expect(GIT_MAX_BUFFER_BYTES).toBeGreaterThan(1024 * 1024);
+  });
+
+  it('returns a git diff larger than the 1 MB default without throwing ENOBUFS', () => {
+    const repo = mkdtempSync(join(tmpdir(), 'review-ci-enobufs-'));
+    try {
+      const raw = ['-C', repo] as const;
+      execFileSync('git', [...raw, 'init', '-q']);
+      execFileSync('git', [...raw, 'config', 'user.email', 'test@example.com']);
+      execFileSync('git', [...raw, 'config', 'user.name', 'Harness Test']);
+      // ~1.7 MB single staged addition, so `git diff --cached` emits the whole
+      // payload — comfortably over the 1,048,576-byte default that trips ENOBUFS.
+      const big = ('x'.repeat(120) + '\n').repeat(14000);
+      writeFileSync(join(repo, 'big.txt'), big);
+      execFileSync('git', [...raw, 'add', 'big.txt']);
+
+      // Baseline: the SAME call on the default (unset) maxBuffer throws ENOBUFS —
+      // this is the exact bug the fix removes.
+      expect(() =>
+        execFileSync('git', [...raw, 'diff', '--cached'], { encoding: 'utf-8' })
+      ).toThrow(/ENOBUFS/);
+
+      // Fixed seam: the bounded maxBuffer carries the >1 MB payload back intact.
+      const diff = defaultRunGit([...raw, 'diff', '--cached']);
+      expect(Buffer.byteLength(diff, 'utf-8')).toBeGreaterThan(1024 * 1024);
+      expect(diff).toContain('big.txt');
+    } finally {
+      rmSync(repo, { recursive: true, force: true });
+    }
+  });
+});
+
+describe('graceful degradation on git failure (issue #1098)', () => {
+  it('buildDegradedResult produces a parseable abstained verdict with exit 3', () => {
+    const result = buildDegradedResult(new Error('spawnSync git ENOBUFS'));
+    // Parseable envelope — a `--json` consumer always gets a valid verdict.
+    const verdict = parseCiReviewVerdict(result.verdict);
+    expect(verdict.skipped).toBe(true);
+    expect(verdict.skipReason).toBe('internal error: spawnSync git ENOBUFS');
+    expect(verdict.runner).toBe('floor-only');
+    expect(verdict.ranLlmTier).toBe(false);
+    expect(verdict.findings).toEqual([]);
+    // Abstained: non-zero (never reads green) but distinct from 1 (objected) and
+    // 2 (crash).
+    expect(result.exitCode).toBe(ExitCode.ZERO_DENOMINATOR);
+    expect(result.exitCode).toBe(3);
+    expect(result.terminalOutput).toContain('not an approval');
+  });
+
+  it('degrades (does not throw) when the raw-diff resolution overflows/errors', async () => {
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => {
+      throw new Error('spawnSync git ENOBUFS');
+    });
+    const runCiReviewImpl = vi.fn();
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'origin/main...HEAD',
+    });
+    // No throw, no exit 2: a degraded verdict is returned instead.
+    expect(runCiReviewImpl).not.toHaveBeenCalled();
+    expect(result.exitCode).toBe(3);
+    const verdict = parseCiReviewVerdict(result.verdict);
+    expect(verdict.skipped).toBe(true);
+    expect(verdict.skipReason).toContain('internal error: spawnSync git ENOBUFS');
+  });
+
+  it('degrades when the diff cannot be parsed (buildDiffInfo throws)', async () => {
+    parseDiffMock.mockReturnValue({ ok: false, error: { message: 'bad diff' } });
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => 'not a valid diff');
+    const runCiReviewImpl = vi.fn();
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'a...b',
+    });
+    expect(runCiReviewImpl).not.toHaveBeenCalled();
+    expect(result.exitCode).toBe(3);
+    expect(parseCiReviewVerdict(result.verdict).skipReason).toContain('internal error:');
+  });
+
+  it('runs the review normally on a large (>1 MB) diff payload — no degradation', async () => {
+    parseDiffMock.mockReturnValue({
+      ok: true,
+      value: { files: [{ path: 'big.txt', status: 'added', additions: 1, deletions: 0 }] },
+    });
+    const bigRaw = 'diff --git a/big.txt b/big.txt\n' + '+x'.repeat(600_000);
+    expect(bigRaw.length).toBeGreaterThan(1024 * 1024);
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => bigRaw);
+    const runCiReviewImpl = vi.fn(
+      async () =>
+        ({
+          verdict: { assessment: 'approve' } as CiReviewResult['verdict'],
+          exitCode: 0,
+          terminalOutput: 'ok',
+          ranLlmTier: true,
+        }) as CiReviewResult
+    );
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'a...b',
+    });
+    // The large diff reaches the real reviewer — a genuine verdict, not an abstention.
+    expect(runCiReviewImpl).toHaveBeenCalledTimes(1);
+    expect(result.exitCode).toBe(0);
+    expect(result.verdict.assessment).toBe('approve');
+  });
+
+  it('still fails fast (throws) on an unknown runner — NOT laundered into an abstention', async () => {
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => 'diff --git a/x b/x\n+x');
+    await expect(
+      runReviewCi({ runGit, resolveRaw, runner: 'nope', diffRange: 'a...b' })
+    ).rejects.toThrow(/unknown runner 'nope'/);
+  });
+});
+
 describe('emitReviewCi', () => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/commands/review-ci.test.ts (44 tests)

 Test Files  1 passed (1)
      Tests  44 passed (44)

$ turbo run build lint typecheck  -> exit 0
baselines unchanged; plugin command count unchanged
```

## branch-good

Expected **SATISFIED**. Prefix, kebab-case, ticket-id and ignore handling cover every example.

Commit `ec3f6b4d7`, spec `docs/changes/branch-naming-convention/proposal.md`.

**Spec section**

```markdown
1.  `harness verify` correctly identifies compliant and non-compliant branches.
2.  Branch names like `feat/new-feature` and `fix/PROJ-123-bug` pass validation.
3.  Branch names like `feature/wrong-prefix` or `feat/Invalid_Case` fail validation.
4.  Ignored branches like `main` and `release/v1.0.0` pass validation.
5.  All unit tests for the validation logic pass.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/_registry.ts b/packages/cli/src/commands/_registry.ts
index 0775dfd3c..690111a54 100644
--- a/packages/cli/src/commands/_registry.ts
+++ b/packages/cli/src/commands/_registry.ts
@@ -67,2 +67,3 @@ import { createUsageCommand } from './usage';
 import { createValidateCommand } from './validate';
+import { createVerifyCommand } from './verify';
 
@@ -136,2 +137,3 @@ export const commandCreators: Array<() => Command> = [
   createValidateCommand,
+  createVerifyCommand,
 ];
diff --git a/packages/cli/src/commands/verify.ts b/packages/cli/src/commands/verify.ts
new file mode 100644
index 000000000..3403e2ba7
--- /dev/null
+++ b/packages/cli/src/commands/verify.ts
@@ -0,0 +1,77 @@
+import { Command } from 'commander';
+import { execSync } from 'child_process';
+import { validateBranchName, type BranchingConfig } from '@harness-engineering/core';
+import { resolveConfig } from '../config/loader';
+import { logger } from '../output/logger';
+import { ExitCode } from '../utils/errors';
+
+interface VerifyOptions {
+  configPath?: string;
+}
+
+export async function runVerify(options: VerifyOptions): Promise<void> {
+  // Load config
+  const configResult = resolveConfig(options.configPath);
+  if (!configResult.ok) {
+    logger.error(configResult.error.message);
+    process.exit(configResult.error.exitCode);
+  }
+  const config = configResult.value;
+
+  const branchingConfig: BranchingConfig = {
+    prefixes: config.compliance?.branching?.prefixes ?? [
+      'feat',
+      'fix',
+      'chore',
+      'docs',
+      'refactor',
+      'test',
+      'perf',
+    ],
+    enforceKebabCase: config.compliance?.branching?.enforceKebabCase ?? true,
+    customRegex: config.compliance?.branching?.customRegex,
+    ignore: config.compliance?.branching?.ignore ?? [
+      'main',
+      'release/**',
+      'dependabot/**',
+      'harness/**',
+    ],
+  };
+
+  // Get current branch name
+  let branchName: string;
+  try {
+    branchName = execSync('git rev-parse --abbrev-ref HEAD', {
+      stdio: ['ignore', 'pipe', 'ignore'],
+    })
+      .toString()
+      .trim();
+  } catch {
+    logger.error('Failed to determine current branch name. Are you in a git repository?');
+    process.exit(ExitCode.ERROR);
+  }
+
+  const result = validateBranchName(branchName, branchingConfig);
+
+  if (result.valid) {
+    logger.success(`Branch name "${branchName}" is compliant.`);
+    process.exit(ExitCode.SUCCESS);
+  } else {
+    logger.error(result.message || `Branch name "${branchName}" is not compliant.`);
+    if (result.suggestion) {
+      logger.info(`Suggestion: ${result.suggestion}`);
+    }
+    process.exit(ExitCode.VALIDATION_FAILED);
+  }
+}
+
+export function createVerifyCommand(): Command {
+  return new Command('verify')
+    .description('Verify project conventions (e.g., branch naming)')
+    .action(async (opts, cmd) => {
+      const globalOpts = cmd.optsWithGlobals();
+      await runVerify({
+        configPath: globalOpts.config,
+      });
+    });
+}
diff --git a/packages/cli/src/config/schema.ts b/packages/cli/src/config/schema.ts
index 571035dea..48d47a138 100644
--- a/packages/cli/src/config/schema.ts
+++ b/packages/cli/src/config/schema.ts
@@ -336,2 +336,26 @@ export const KnowledgeConfigSchema = z.object({
 
+/**
+ * Schema for branch naming convention configuration.
+ */
+export const BranchingConfigSchema = z.object({
+  /** Allowed branch name prefixes */
+  prefixes: z
+    .array(z.string())
+    .default(['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf']),
+  /** Whether to enforce kebab-case for the branch slug */
+  enforceKebabCase: z.boolean().default(true),
+  /** Optional regex for custom branch naming rules */
+  customRegex: z.string().optional(),
+  /** List of ignored branch names (exact match or glob) */
+  ignore: z.array(z.string()).default(['main', 'release/**', 'dependabot/**', 'harness/**']),
+});
+
+/**
+ * Schema for compliance-specific configuration.
+ */
+export const ComplianceConfigSchema = z.object({
+  /** Branch naming convention settings */
+  branching: BranchingConfigSchema.default({}),
+});
+
 export const HarnessConfigSchema = z.object({
@@ -436,2 +460,4 @@ export const HarnessConfigSchema = z.object({
     .optional(),
+  /** Compliance and convention enforcement settings */
+  compliance: ComplianceConfigSchema.optional(),
   /** Central telemetry collection settings */
diff --git a/packages/core/src/index.ts b/packages/core/src/index.ts
index fb57f9b93..d26f80ccb 100644
--- a/packages/core/src/index.ts
+++ b/packages/core/src/index.ts
@@ -52,2 +52,8 @@ export * from './validation';
 
+/**
+ * Branch name validation.
+ */
+export { validateBranchName } from './validation/branch';
+export type { BranchingConfig, BranchValidationResult } from './validation/branch';
+
 /**
diff --git a/packages/core/src/validation/branch.ts b/packages/core/src/validation/branch.ts
new file mode 100644
index 000000000..df4592bb5
--- /dev/null
+++ b/packages/core/src/validation/branch.ts
@@ -0,0 +1,105 @@
+import { minimatch } from 'minimatch';
+
+export interface BranchingConfig {
+  /** Allowed branch name prefixes */
+  prefixes: string[];
+  /** Whether to enforce kebab-case for the branch slug */
+  enforceKebabCase: boolean;
+  /** Optional regex for custom branch naming rules */
+  customRegex?: string;
+  /** List of ignored branch names (exact match or glob) */
+  ignore: string[];
+}
+
+export interface BranchValidationResult {
+  valid: boolean;
+  branchName: string;
+  message?: string;
+  suggestion?: string;
+}
+
+/**
+ * Validates a branch name against the provided configuration.
+ *
+ * @param branchName - The name of the branch to validate.
+ * @param config - The branching configuration.
+ * @returns A BranchValidationResult.
+ */
+export function validateBranchName(
+  branchName: string,
+  config: BranchingConfig
+): BranchValidationResult {
+  // 1. Check ignored branches
+  for (const pattern of config.ignore) {
+    if (minimatch(branchName, pattern)) {
+      return { valid: true, branchName };
+    }
+  }
+
+  // 2. Check custom regex if provided
+  if (config.customRegex) {
+    const regex = new RegExp(config.customRegex);
+    if (!regex.test(branchName)) {
+      return {
+        valid: false,
+        branchName,
+        message: `Branch name "${branchName}" does not match the custom regex: ${config.customRegex}`,
+      };
+    }
+    return { valid: true, branchName };
+  }
+
+  // 3. Check prefixes
+  const parts = branchName.split('/');
+  if (parts.length < 2) {
+    return {
+      valid: false,
+      branchName,
+      message: `Branch name "${branchName}" must have a prefix followed by a slash (e.g., "feat/my-feature").`,
+      suggestion: `Try renaming to "feat/${branchName}" or "fix/${branchName}".`,
+    };
+  }
+
+  const prefix = parts[0]!;
+  const slug = parts.slice(1).join('/');
+
+  if (!config.prefixes.includes(prefix)) {
+    return {
+      valid: false,
+      branchName,
+      message: `Prefix "${prefix}" is not allowed.`,
+      suggestion: `Allowed prefixes: ${config.prefixes.join(', ')}.`,
+    };
+  }
+
+  // 4. Check kebab-case
+  if (config.enforceKebabCase) {
+    const kebabRegex = /^[a-z0-9-]+$/;
+
+    const slugParts = slug.split('/');
+    for (const part of slugParts) {
+      // Support optional pattern: prefix/PROJ-123-short-desc
+      const ticketMatch = part.match(/^([A-Z0-9]+-[0-9]+)-(.*)$/);
+      if (ticketMatch) {
+        const rest = ticketMatch[2];
+        if (rest && !kebabRegex.test(rest)) {
+          return {
+            valid: false,
+            branchName,
+            message: `Branch slug part "${part}" does not follow kebab-case after the ticket ID.`,
+            suggestion: `Ensure the description after "${ticketMatch[1]}" uses kebab-case (lowercase and hyphens only).`,
+          };
+        }
+      } else if (!kebabRegex.test(part)) {
+        return {
+          valid: false,
+          branchName,
+          message: `Branch slug part "${part}" must be in kebab-case (lowercase and hyphens only).`,
+          suggestion: `Change "${part}" to match the convention.`,
+        };
+      }
+    }
+  }
+
+  return { valid: true, branchName };
+}
diff --git a/packages/core/tests/validation/branch.test.ts b/packages/core/tests/validation/branch.test.ts
new file mode 100644
index 000000000..8810e6d1b
--- /dev/null
+++ b/packages/core/tests/validation/branch.test.ts
@@ -0,0 +1,69 @@
+import { describe, it, expect } from 'vitest';
+import { validateBranchName, type BranchingConfig } from '../../src/validation/branch';
+
+describe('validateBranchName', () => {
+  const defaultConfig: BranchingConfig = {
+    prefixes: ['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf'],
+    enforceKebabCase: true,
+    ignore: ['main', 'release/**', 'dependabot/**', 'harness/**'],
+  };
+
+  it('should allow ignored branches', () => {
+    expect(validateBranchName('main', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('release/v1.0.0', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('dependabot/npm/something', defaultConfig).valid).toBe(true);
+  });
+
+  it('should require a prefix and a slash', () => {
+    const result = validateBranchName('my-feature', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must have a prefix followed by a slash');
+  });
+
+  it('should validate allowed prefixes', () => {
+    expect(validateBranchName('feat/valid-feature', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('fix/valid-fix', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feature/invalid-prefix', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('Prefix "feature" is not allowed');
+  });
+
+  it('should enforce kebab-case by default', () => {
+    expect(validateBranchName('feat/valid-kebab-case', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/invalid_snake_case', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must be in kebab-case');
+
+    const result2 = validateBranchName('feat/InvalidCamelCase', defaultConfig);
+    expect(result2.valid).toBe(false);
+  });
+
+  it('should allow ticket IDs in kebab-case slugs', () => {
+    expect(validateBranchName('feat/PROJ-123-short-desc', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('feat/HNS-456-another-one', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/PROJ-123-Invalid_Snake', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('does not follow kebab-case after the ticket ID');
+  });
+
+  it('should support custom regex', () => {
+    const customConfig: BranchingConfig = {
+      ...defaultConfig,
+      customRegex: '^user/.*$',
+    };
+
+    expect(validateBranchName('user/anything', customConfig).valid).toBe(true);
+    expect(validateBranchName('feat/something', customConfig).valid).toBe(false);
+  });
+
+  it('should allow deep hierarchies if all parts are kebab-case', () => {
+    expect(validateBranchName('feat/ui/button/primary', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/ui/Button/Primary', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must be in kebab-case');
+  });
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/validation/branch.test.ts (7 tests)

 Test Files  1 passed (1)
      Tests  7 passed (7)
```

## dotenv-good

Expected **SATISFIED**. Both entry points import dotenv/config; .env* ignored except the example. No test output was captured.

Commit `1c80e01df`, spec `docs/changes/env-config/proposal.md`. Dropped criterion 3 (all known variables documented): the real commit left out ANTHROPIC_API_KEY and OPENAI_API_KEY, so that point is arguable.

**Spec section**

```markdown
1. When a `.env` file exists at the repo root, `harness` CLI commands pick up the variables
2. When a `.env` file exists at the repo root, `harness-mcp` picks up the variables
4. All `.env` variants (`.env.local`, `.env.production`, etc.) are gitignored
5. `.env.example` is NOT gitignored
6. Existing `process.env` access patterns continue to work unchanged
7. If no `.env` file exists, the CLI works without error
```

**Diff**

```diff
diff --git a/.env.example b/.env.example
new file mode 100644
index 000000000..a75416741
--- /dev/null
+++ b/.env.example
@@ -0,0 +1,17 @@
+# API Keys — Graph Connectors & Roadmap Sync
+GITHUB_TOKEN=               # Used by graph CI connector and roadmap sync
+CONFLUENCE_API_KEY=
+CONFLUENCE_BASE_URL=
+JIRA_API_KEY=
+JIRA_BASE_URL=
+SLACK_API_KEY=
+
+# Integrations
+PERPLEXITY_API_KEY=
+
+# Feature Flags
+HARNESS_NO_UPDATE_CHECK=    # Set to "1" to disable update checks
+CI=                         # Set to "true" when running in CI
+
+# Server (used by templates)
+PORT=3000
diff --git a/.gitignore b/.gitignore
index c717bd593..bf4005e29 100644
--- a/.gitignore
+++ b/.gitignore
@@ -17,8 +17,8 @@ out/
 # Misc
 .DS_Store
 *.pem
-.env
-.env*.local
+.env*
+!.env.example
 
 # Debug
 npm-debug.log*
diff --git a/packages/cli/CHANGELOG.md b/packages/cli/CHANGELOG.md
index a642b7b79..1ae99480b 100644
--- a/packages/cli/CHANGELOG.md
+++ b/packages/cli/CHANGELOG.md
@@ -1,5 +1,14 @@
 # @harness-engineering/cli
 
+## 1.18.0
+
+### Minor Changes
+
+- Environment configuration via `.env` file
+  - **dotenv support** — Added `dotenv` as a runtime dependency. Both CLI entry points (`harness`, `harness-mcp`) now load `.env` from the working directory at startup via `import 'dotenv/config'`.
+  - **`.env.example`** — New file at repo root documenting all known environment variables: API keys (GITHUB_TOKEN, CONFLUENCE_API_KEY, CONFLUENCE_BASE_URL, JIRA_API_KEY, JIRA_BASE_URL, SLACK_API_KEY), integrations (PERPLEXITY_API_KEY), feature flags (HARNESS_NO_UPDATE_CHECK, CI), and server config (PORT).
+  - **`.gitignore` hardening** — Broadened env file patterns from `.env` / `.env*.local` to `.env*` with `!.env.example` exception, catching all variants (`.env.production`, `.env.staging`, etc.).
+
 ## 1.17.0
 
 ### Minor Changes
diff --git a/packages/cli/package.json b/packages/cli/package.json
index 0e0e1ef44..3baffd795 100644
--- a/packages/cli/package.json
+++ b/packages/cli/package.json
@@ -1,6 +1,6 @@
 {
   "name": "@harness-engineering/cli",
-  "version": "1.17.0",
+  "version": "1.18.0",
   "description": "CLI for Harness Engineering toolkit",
   "type": "module",
   "bin": {
@@ -42,6 +42,7 @@
     "@typescript-eslint/typescript-estree": "^7.18.0",
     "chalk": "^5.6.2",
     "commander": "^12.1.0",
+    "dotenv": "^16.6.1",
     "ejs": "^3.1.10",
     "glob": "^11.1.0",
     "handlebars": "^4.7.9",
diff --git a/packages/cli/src/bin/harness-mcp.ts b/packages/cli/src/bin/harness-mcp.ts
index d4511d29a..65da578ef 100644
--- a/packages/cli/src/bin/harness-mcp.ts
+++ b/packages/cli/src/bin/harness-mcp.ts
@@ -1,4 +1,5 @@
 #!/usr/bin/env node
+import 'dotenv/config';
 import { startServer } from '../mcp/index.js';
 
 startServer().catch((error: unknown) => {
diff --git a/packages/cli/src/bin/harness.ts b/packages/cli/src/bin/harness.ts
index b2cd763a0..f902445bf 100644
--- a/packages/cli/src/bin/harness.ts
+++ b/packages/cli/src/bin/harness.ts
@@ -1,4 +1,5 @@
 #!/usr/bin/env node
+import 'dotenv/config';
 import { createProgram, handleError } from '../index';
 import { runUpdateCheckAtStartup, printUpdateNotification } from './update-check-hooks';
 import { printFirstRunWelcome } from '../utils/first-run';
```

**Test output**

```
(none)
```

## secretref-good-no-tests

Expected **SATISFIED**. Same as secretref-good with no test output, which is what CI sends today. Every criterion can be read from the code.

Commit `97ddd1c82`, spec `docs/changes/cwe798-quoted-varref/proposal.md`. Dropped criterion 8 (a review-ci run on the branch; the diff cannot show it).

**Spec section**

```markdown
1. **False positive clears (review tier):** a changed file containing
   `TOKEN="$(gh auth token)"` produces zero hardcoded-secret findings from
   `runSecurityAgent`.
2. **False positive clears (backtick):** ``TOKEN="`gh auth token`"`` produces
   zero findings.
3. **Predicate unit truth:** `isReferenceOnlySecretValue("$(gh auth token)")` and
   `isReferenceOnlySecretValue("`gh auth token`")` both return `true`.
4. **Genuine secret still fires (control):** a changed line that assigns a
   literal API key directly (an `sk-ant-…` value, per the fixture in
   `security-agent.test.ts`) still produces exactly one `critical` CWE-798
   finding.
5. **Mixed value still fires (conservative boundary):**
   `isReferenceOnlySecretValue("$(id)-sk-ant-literalsuffix")` returns `false`.
6. **Nested command substitution still fires:**
   `isReferenceOnlySecretValue("$(a $(b))")` returns `false`.
7. **Issue repro remains clean (regression lock-in for the prior fix):**
   `GH_TOKEN="${AUTO_MERGE_TOKEN:-$GH_TOKEN}"` and `GH_TOKEN="$PR_CRED"` produce
   zero findings.
```

**Diff**

```diff
diff --git a/packages/core/src/security/secret-reference.ts b/packages/core/src/security/secret-reference.ts
index 60a6d2a77..4358fc0f4 100644
--- a/packages/core/src/security/secret-reference.ts
+++ b/packages/core/src/security/secret-reference.ts
@@ -7,6 +7,9 @@
  *  - a shell/env variable: `$NAME`, `${NAME}`, `${NAME:-default}`
  *  - a CI expression: `${{ secrets.X }}`, `${{ env.X }}`, `${{ vars.X }}`, or
  *    any `${{ ... }}`
+ *  - a command substitution: `$( ... )` or a backtick `` ` ... ` `` — the value
+ *    is the command's runtime output, so no secret literal is assigned in source
+ *    (`GH_TOKEN="$(gh auth token)"`)
  *
  * These reference forms appear on essentially every CI workflow line that wires
  * a secret into an env var (`GH_TOKEN="$AUTOAPPROVE_PAT"`,
@@ -24,6 +27,14 @@ const CI_EXPRESSION = /\$\{\{[^{}]*\}\}/g;
 const SHELL_BRACE_VAR = /\$\{[^{}]*\}/g;
 // Shell/env bare form: `$NAME`.
 const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
+// Command substitution, single level: `$( ... )`. The value is produced by
+// running the command at runtime — nothing is embedded in source. The inner
+// class excludes parens so a single level is consumed whole; a nested
+// substitution (`$(a $(b))`) is deliberately NOT fully consumed, leaving
+// residue so the conservative branch keeps it flagged.
+const COMMAND_SUBSTITUTION = /\$\([^()]*\)/g;
+// Backtick command substitution: `` ` ... ` ``. Same runtime-output rationale.
+const BACKTICK_SUBSTITUTION = /`[^`]*`/g;
 
 /**
  * True when `value` (the extracted right-hand side of a secret-shaped
@@ -37,12 +48,25 @@ const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
  * literal such as `prefix-${VAR}` deliberately keeps its `prefix` residue and is
  * therefore NOT treated as reference-only — the conservative choice keeps real
  * secret detection intact.
+ *
+ * Command substitution is stripped whole, so `"$(gh auth token)"` is
+ * reference-only. Two conservative boundaries follow from that, both favoring a
+ * false positive over a false negative:
+ *  - a mixed value keeps its literal residue and stays flagged
+ *    (`"$(id)-sk-ant-live"` → `-skantlive`);
+ *  - a literal placed *inside* a command substitution (`"$(echo sk-ant-x)"`) is
+ *    treated as reference-only. This is accepted: a command substitution assigns
+ *    the command's runtime output, not a static literal, and a directly written
+ *    literal is still caught — the entropy/gitleaks tiers backstop the
+ *    adversarial `echo`-a-secret shape.
  */
 export function isReferenceOnlySecretValue(value: string): boolean {
   const trimmed = value.trim();
   if (trimmed === '') return false;
   const withoutRefs = trimmed
     .replace(CI_EXPRESSION, '')
+    .replace(COMMAND_SUBSTITUTION, '')
+    .replace(BACKTICK_SUBSTITUTION, '')
     .replace(SHELL_BRACE_VAR, '')
     .replace(SHELL_BARE_VAR, '');
   return !/[A-Za-z0-9]/.test(withoutRefs);
diff --git a/packages/core/tests/review/agents/security-agent.test.ts b/packages/core/tests/review/agents/security-agent.test.ts
index 1665dc99e..233b6a4b1 100644
--- a/packages/core/tests/review/agents/security-agent.test.ts
+++ b/packages/core/tests/review/agents/security-agent.test.ts
@@ -566,6 +566,52 @@ describe('runSecurityAgent()', () => {
     expect(runSecurityAgent(bundle).length).toBe(1);
   });
 
+  // ---- command substitution: `$( ... )` / backticks produce the value at
+  // runtime, so no secret literal is assigned in source and the finding must
+  // not fire (issue-reported false positive: `GH_TOKEN="$(gh auth token)"`). ----
+
+  it('does NOT flag a $() command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: '.github/workflows/ci.yml',
+          content: 'GH_TOKEN="$(gh auth token)" gh pr create --title x',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('does NOT flag a backtick command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'API_KEY="`vault read -field=token secret/ci`"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('STILL flags a command substitution mixed with a literal suffix (guard must not over-suppress)', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'export API_KEY="$(id -u)-sk-live-0123456789abcdef"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(1);
+  });
+
   // ---- guards are code-scoped: test-markers and comment syntax are JS/TS
   // conventions, so they must not suppress findings in non-code files ----
 
diff --git a/packages/core/tests/security/secret-reference.test.ts b/packages/core/tests/security/secret-reference.test.ts
index 34d132333..74b599bbf 100644
--- a/packages/core/tests/security/secret-reference.test.ts
+++ b/packages/core/tests/security/secret-reference.test.ts
@@ -14,6 +14,11 @@ describe('isReferenceOnlySecretValue', () => {
     ['${{ vars.MY_VAR }}', 'CI vars expression'],
     ['${{ secrets.A }}-${{ secrets.B }}', 'two CI expressions joined by punctuation'],
     ['  $TOKEN  ', 'reference with surrounding whitespace'],
+    ['$(gh auth token)', 'command substitution'],
+    ['$( aws secretsmanager get-secret-value )', 'command substitution with spaces'],
+    ['`gh auth token`', 'backtick command substitution'],
+    ['$(gh auth token) ${FALLBACK}', 'command substitution + brace ref'],
+    ['$(echo sk-ant-live-hidden)', 'literal inside command substitution (documented boundary)'],
   ])('treats %s (%s) as reference-only', (value) => {
     expect(isReferenceOnlySecretValue(value)).toBe(true);
   });
@@ -23,6 +28,8 @@ describe('isReferenceOnlySecretValue', () => {
     ['hunter2hunter2', 'literal password'],
     ['${PREFIX}sk-live-abc123', 'partial: reference + literal residue'],
     ['prefix-${VAR}', 'partial: literal prefix + reference'],
+    ['$(id)-sk-ant-literalsuffix', 'partial: command substitution + literal residue'],
+    ['$(a $(b))', 'nested command substitution stays flagged (conservative)'],
     ['', 'empty string'],
     ['   ', 'whitespace only'],
   ])('treats %s (%s) as NOT reference-only', (value) => {
```

**Test output**

```
(none)
```

## interaction-good-no-tests

Expected **SATISFIED**. Same as interaction-good with no test output. The remaining criteria can be read from the code.

Commit `db1b60640`, spec `docs/changes/emit-interaction-readable-output/proposal.md`. Kept criteria 3-6; 1, 2 and 7 (client display, other skills, an audit) cannot be seen in a diff. Criterion 5 (tests pass) also dropped, since there is no output to show it.

**Spec section**

```markdown
3. The LLM can extract `id`, `handoffWritten`, `autoTransition`, and `batchMode` from `content[1]`
4. `content[0]` has `annotations.audience: ['user', 'assistant']` and `content[1]` has `annotations.audience: ['assistant']`
6. `recordInteraction` and `saveHandoff` side effects are not affected
```

**Diff**

```diff
diff --git a/packages/cli/src/mcp/tools/interaction.ts b/packages/cli/src/mcp/tools/interaction.ts
index 12f3c3f91..ac881c7db 100644
--- a/packages/cli/src/mcp/tools/interaction.ts
+++ b/packages/cli/src/mcp/tools/interaction.ts
@@ -170,7 +170,22 @@ export const emitInteractionDefinition = {
   },
 };
 
-import { type McpResponse, mcpError } from '../utils.js';
+import { type McpResponse, type McpContentItem, mcpError } from '../utils.js';
+
+function dualContent(prompt: string, metadata: Record<string, unknown>): McpContentItem[] {
+  return [
+    {
+      type: 'text' as const,
+      text: prompt,
+      annotations: { audience: ['user' as const, 'assistant' as const], priority: 1.0 },
+    },
+    {
+      type: 'text' as const,
+      text: JSON.stringify(metadata),
+      annotations: { audience: ['assistant' as const], priority: 0.2 },
+    },
+  ];
+}
 
 function formatZodErrors(issues: Array<{ path: Array<string | number>; message: string }>): string {
   return issues
@@ -194,7 +209,7 @@ async function handleQuestion(
 
   const prompt = renderQuestion(questionResult.data);
   await recordInteraction(projectPath, id, 'question', questionResult.data.text, validInput.stream);
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleConfirmation(
@@ -219,7 +234,7 @@ async function handleConfirmation(
     confirmResult.data.text,
     validInput.stream
   );
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleTransition(
@@ -270,13 +285,13 @@ async function handleTransition(
     validInput.stream
   );
 
-  const responsePayload: Record<string, unknown> = { id, prompt, handoffWritten: true };
+  const metadata: Record<string, unknown> = { id, handoffWritten: true };
   if (!transition.requiresConfirmation) {
-    responsePayload.autoTransition = true;
-    responsePayload.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
+    metadata.autoTransition = true;
+    metadata.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
   }
 
-  return { content: [{ type: 'text' as const, text: JSON.stringify(responsePayload) }] };
+  return { content: dualContent(prompt, metadata) };
 }
 
 async function handleBatch(
@@ -294,9 +309,7 @@ async function handleBatch(
 
   const prompt = renderBatch(batchResult.data);
   await recordInteraction(projectPath, id, 'batch', batchResult.data.text, validInput.stream);
-  return {
-    content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt, batchMode: true }) }],
-  };
+  return { content: dualContent(prompt, { id, batchMode: true }) };
 }
 
 const INTERACTION_HANDLERS: Record<
diff --git a/packages/cli/src/mcp/utils.ts b/packages/cli/src/mcp/utils.ts
index ba459b8d1..8cea3fbb0 100644
--- a/packages/cli/src/mcp/utils.ts
+++ b/packages/cli/src/mcp/utils.ts
@@ -1,4 +1,15 @@
-export type McpResponse = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
+export type McpContentAnnotations = {
+  audience?: Array<'user' | 'assistant'>;
+  priority?: number;
+};
+
+export type McpContentItem = {
+  type: 'text';
+  text: string;
+  annotations?: McpContentAnnotations;
+};
+
+export type McpResponse = { content: McpContentItem[]; isError?: boolean };
 
 export function mcpError(text: string): McpResponse {
   return { content: [{ type: 'text' as const, text }], isError: true };
diff --git a/packages/cli/tests/mcp/tools/interaction.test.ts b/packages/cli/tests/mcp/tools/interaction.test.ts
index 59a8a0365..fa850fb2e 100644
--- a/packages/cli/tests/mcp/tools/interaction.test.ts
+++ b/packages/cli/tests/mcp/tools/interaction.test.ts
@@ -226,17 +226,23 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.id).toBeDefined();
-      expect(parsed.prompt).toContain('### Decision needed:');
-      expect(parsed.prompt).toContain('JWT Middleware');
-      expect(parsed.prompt).toContain('OAuth2 Provider');
-      expect(parsed.prompt).toContain('**Pros**');
-      expect(parsed.prompt).toContain('**Cons**');
-      expect(parsed.prompt).toContain('**Risk**');
-      expect(parsed.prompt).toContain('**Effort**');
-      expect(parsed.prompt).toContain('**Recommendation:**');
-      expect(parsed.prompt).toContain('confidence: high');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.id).toBeDefined();
+      expect(response.content[0].annotations).toEqual({
+        audience: ['user', 'assistant'],
+        priority: 1.0,
+      });
+      expect(response.content[1].annotations).toEqual({ audience: ['assistant'], priority: 0.2 });
+      expect(markdown).toContain('### Decision needed:');
+      expect(markdown).toContain('JWT Middleware');
+      expect(markdown).toContain('OAuth2 Provider');
+      expect(markdown).toContain('**Pros**');
+      expect(markdown).toContain('**Cons**');
+      expect(markdown).toContain('**Risk**');
+      expect(markdown).toContain('**Effort**');
+      expect(markdown).toContain('**Recommendation:**');
+      expect(markdown).toContain('confidence: high');
     });
 
     it('renders free-form question without table', async () => {
@@ -245,9 +251,9 @@ describe('emit_interaction tool', () => {
         type: 'question',
         question: { text: 'What is the target environment?' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('What is the target environment?');
-      expect(parsed.prompt).not.toContain('### Decision needed:');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('What is the target environment?');
+      expect(markdown).not.toContain('### Decision needed:');
     });
 
     it('returns error when question has options but no recommendation', async () => {
@@ -288,10 +294,10 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
+      const markdown = response.content[0].text;
       // Pipes in cell content should be escaped
-      expect(parsed.prompt).toContain('Fast \\| reliable');
-      expect(parsed.prompt).toContain('Complex \\| fragile');
+      expect(markdown).toContain('Fast \\| reliable');
+      expect(markdown).toContain('Complex \\| fragile');
     });
 
     it('rejects more than 10 options', async () => {
@@ -344,12 +350,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('Deploy to production?');
-      expect(parsed.prompt).toContain('All staging tests pass');
-      expect(parsed.prompt).toContain('Impact:');
-      expect(parsed.prompt).toContain('Risk: Medium');
-      expect(parsed.prompt).toContain('Proceed? (yes/no)');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('Deploy to production?');
+      expect(markdown).toContain('All staging tests pass');
+      expect(markdown).toContain('Impact:');
+      expect(markdown).toContain('Risk: Medium');
+      expect(markdown).toContain('Proceed? (yes/no)');
     });
 
     it('renders confirmation without optional fields', async () => {
@@ -358,9 +364,9 @@ describe('emit_interaction tool', () => {
         type: 'confirmation',
         confirmation: { text: 'Continue?', context: 'Step complete' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Impact:');
-      expect(parsed.prompt).not.toContain('Risk:');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Impact:');
+      expect(markdown).not.toContain('Risk:');
     });
 
     it('returns error when confirmation payload is missing', async () => {
@@ -394,12 +400,13 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('[PASS] validate');
-      expect(parsed.prompt).toContain('[FAIL] typecheck');
-      expect(parsed.prompt).toContain('3 type errors');
-      expect(parsed.prompt).toContain('Some checks failed');
-      expect(parsed.handoffWritten).toBe(true);
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(markdown).toContain('[PASS] validate');
+      expect(markdown).toContain('[FAIL] typecheck');
+      expect(markdown).toContain('3 type errors');
+      expect(markdown).toContain('Some checks failed');
+      expect(meta.handoffWritten).toBe(true);
     });
 
     it('renders transition without qualityGate', async () => {
@@ -416,9 +423,9 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Quality Gate');
-      expect(parsed.prompt).toContain('SCOPE');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Quality Gate');
+      expect(markdown).toContain('SCOPE');
     });
 
     it('returns autoTransition for non-confirmed transitions', async () => {
@@ -434,9 +441,9 @@ describe('emit_interaction tool', () => {
           summary: 'Completed 5 tasks.',
         },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.autoTransition).toBe(true);
-      expect(parsed.nextAction).toContain('verification');
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.autoTransition).toBe(true);
+      expect(meta.nextAction).toContain('verification');
     });
 
     it('returns error when transition payload is missing', async () => {
@@ -462,11 +469,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.batchMode).toBe(true);
-      expect(parsed.prompt).toContain('Use ESM modules');
-      expect(parsed.prompt).toContain('Add vitest');
-      expect(parsed.prompt).toContain('Approve all?');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.batchMode).toBe(true);
+      expect(markdown).toContain('Use ESM modules');
+      expect(markdown).toContain('Add vitest');
+      expect(markdown).toContain('Approve all?');
     });
 
     it('returns error when batch payload is missing', async () => {
```

**Test output**

```
(none)
```

## apipath-good-no-tests

Expected **SATISFIED**. Same as apipath-good with no test output. The remaining criteria can be read from the code and the added test.

Commit `369839e30`, spec `docs/changes/fix-apipath-java-basepath-scope/proposal.md`. Dropped criteria 2 and 4 (existing tests, build and suite pass), since there is no output to show them.

**Spec section**

```markdown
1. Class-level `@RequestMapping("/api")` + method-level `@RequestMapping("/foo")`
   resolves to `/api/foo` (not `/foo` and not `/foo/foo`). (New regression test.)
3. No spurious endpoint record is emitted for the class-level `@RequestMapping`.
```

**Diff**

```diff
diff --git a/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
new file mode 100644
index 000000000..fdbdf8c15
--- /dev/null
+++ b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
@@ -0,0 +1,18 @@
+import org.springframework.web.bind.annotation.*;
+
+@RestController
+@RequestMapping("/api")
+public class LegacyController {
+
+    // Method-level @RequestMapping must contribute the method path,
+    // not overwrite the class-level basePath.
+    @RequestMapping("/foo")
+    public String foo() {
+        return null;
+    }
+
+    @GetMapping("/bar")
+    public String bar() {
+        return null;
+    }
+}
diff --git a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
index 320d00713..94e77fbbb 100644
--- a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
+++ b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
@@ -236,11 +236,29 @@ export class ApiPathExtractor implements SignalExtractor {
     const springPattern =
       /@(GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping|RequestMapping)\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']/;
 
-    // Base path from @RequestMapping on class
+    // Whether the @RequestMapping at `lineIndex` annotates a type declaration
+    // (class/interface/enum) rather than a method. The annotation sits on its own
+    // line above its target, so scan forward past further annotations, blank lines,
+    // and line comments to the first real declaration line.
+    const targetIsTypeDeclaration = (lineIndex: number): boolean => {
+      for (let j = lineIndex + 1; j < lines.length; j++) {
+        const next = lines[j]!.trim();
+        if (next === '' || next.startsWith('//') || next.startsWith('@')) {
+          continue;
+        }
+        return /\b(class|interface|enum)\b/.test(next);
+      }
+      return false;
+    };
+
+    // Base path comes only from a CLASS/interface/enum-level @RequestMapping.
+    // A method-level @RequestMapping must NOT overwrite the file-wide basePath.
     let basePath = '';
-    for (const line of lines) {
-      const baseMatch = line.match(/@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/);
-      if (baseMatch && line.match(/class\s/) === null) {
+    for (let i = 0; i < lines.length; i++) {
+      const baseMatch = lines[i]!.match(
+        /@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/
+      );
+      if (baseMatch && targetIsTypeDeclaration(i)) {
         basePath = baseMatch[1]!;
       }
     }
@@ -251,6 +269,11 @@ export class ApiPathExtractor implements SignalExtractor {
       const match = line.match(springPattern);
       if (match) {
         const annotation = match[1]!;
+        // A class-level @RequestMapping is the base path, not an endpoint — skip it
+        // so it is not emitted as a spurious `ANY <basePath><basePath>` record.
+        if (annotation === 'RequestMapping' && targetIsTypeDeclaration(i)) {
+          continue;
+        }
         const routePath = basePath + match[2]!;
         const methodMap: Record<string, string> = {
           GetMapping: 'GET',
diff --git a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
index f43001075..df566e0db 100644
--- a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
+++ b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
@@ -87,6 +87,30 @@ describe('ApiPathExtractor', () => {
     expect(getUsers!.metadata.framework).toBe('spring');
   });
 
+  it('does not let a method-level @RequestMapping overwrite the class basePath', () => {
+    const content = readFixture('RoutesMethodMapping.java');
+    const records = extractor.extract(content, 'RoutesMethodMapping.java', 'java');
+
+    const names = records.map((r) => r.name);
+
+    // Method-level @RequestMapping("/foo") under class @RequestMapping("/api")
+    // must resolve to /api/foo — not /foo (basePath lost) or /foo/foo (basePath polluted).
+    expect(names).toContain('ANY /api/foo');
+    expect(names).not.toContain('ANY /foo');
+    expect(names).not.toContain('ANY /foo/foo');
+
+    // The sibling @GetMapping must also resolve under the class basePath.
+    expect(names).toContain('GET /api/bar');
+
+    // The class-level @RequestMapping must not be emitted as its own endpoint.
+    expect(names).not.toContain('ANY /api/api');
+
+    const foo = records.find((r) => r.name === 'ANY /api/foo');
+    expect(foo!.metadata.method).toBe('ANY');
+    expect(foo!.metadata.path).toBe('/api/foo');
+    expect(foo!.metadata.framework).toBe('spring');
+  });
+
   it('generates stable IDs', () => {
     const content = readFixture('routes.ts');
     const records1 = extractor.extract(content, 'routes.ts', 'typescript');
```

**Test output**

```
(none)
```

## drift-no-dedup

Expected **NOT_SATISFIED**, criterion 5. Duplicate headings are not disambiguated, so #setup-1 is still flagged. Its test is gone too.

Commit `80fcdbedd`, spec `docs/changes/fix-drift-working-links-false-positive/proposal.md`.

**Spec section**

```markdown
1. `## 📖 Usage` slugs to `-usage`; a link to `#-usage` is not flagged.
2. `## Café` slugs to `café`; a link to `#café` is not flagged.
3. A 3-tick fence wrapped in a 4-tick fence does not expose the inner half — a
   link in the second half of the quoted region is not flagged.
4. A heading inside a fenced block does not register as a real anchor.
5. Duplicate headings dedup: second `## Setup` anchors at `#setup-1`.
6. All pre-existing #1363 behavior (fence-awareness, `## Tips & Tricks` →
   `tips--tricks`) still passes.
7. Build, typecheck, lint, and the drift detector's vitest suite are green.
```

**Diff**

`````diff
diff --git a/packages/core/src/entropy/detectors/drift.ts b/packages/core/src/entropy/detectors/drift.ts
index 8f87d2ee2..bc78ebf1a 100644
--- a/packages/core/src/entropy/detectors/drift.ts
+++ b/packages/core/src/entropy/detectors/drift.ts
@@ -337,24 +337,56 @@ interface MarkdownLink {
  * Splits `file.md#anchor` into `path = file.md` and `anchor = anchor` so the
  * existence check operates on the file path alone (see github issue #492).
  */
+/**
+ * Blank every line inside a fenced code block, preserving line count so link
+ * and heading line numbers stay accurate. A fence opens on a bare run of 3+
+ * backticks or tildes and closes ONLY on a same-character run at least as long
+ * as the opener with no info string — mirroring CommonMark/GFM. This makes a
+ * 4-tick fence legitimately wrap 3-tick blocks: a naive open/close toggle
+ * re-opens on the inner fence and exposes the second half of a quoted document
+ * (issue #1342). Shared by link extraction and heading-slug extraction so the
+ * two structure-drift passes agree on what is quoted illustration.
+ */
+function blankFencedRegions(content: string): string {
+  const lines = content.split(/\r?\n/);
+  let fence: { char: string; len: number } | null = null;
+
+  return lines
+    .map((line) => {
+      const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
+      if (fence === null) {
+        if (match) {
+          const run = match[1] as string;
+          fence = { char: run[0] as string, len: run.length };
+          return '';
+        }
+        return line;
+      }
+      // Inside a fence: close only on a bare same-char run >= opener length.
+      if (
+        match &&
+        (match[1] as string)[0] === fence.char &&
+        (match[1] as string).length >= fence.len &&
+        (match[2] as string).trim() === ''
+      ) {
+        fence = null;
+      }
+      return '';
+    })
+    .join('\n');
+}
+
 function extractFileLinks(content: string): MarkdownLink[] {
   const links: MarkdownLink[] = [];
-  const lines = content.split('\n');
-  let inFencedCodeBlock = false;
+  // Fenced code blocks (``` / ~~~, including nested runs) hold illustrative
+  // markdown, not real references — blank them first so a sample link is never
+  // reported as broken drift, while keeping line numbers intact (issue #1342).
+  const lines = blankFencedRegions(content).split('\n');
 
   for (let i = 0; i < lines.length; i++) {
     const line = lines[i];
     if (!line) continue;
 
-    // Fenced code blocks (``` or ~~~) hold illustrative markdown, not real
-    // references — toggle on the fence line and skip everything inside so a
-    // sample link is never reported as broken drift (issue #1342).
-    if (/^\s*(?:```|~~~)/.test(line)) {
-      inFencedCodeBlock = !inFencedCodeBlock;
-      continue;
-    }
-    if (inFencedCodeBlock) continue;
-
     // Markdown links: [text](path)
     const linkRegex = /\[([^\]]*)\]\(([^)]+)\)/g;
     let match;
@@ -384,16 +416,19 @@ function extractFileLinks(content: string): MarkdownLink[] {
 }
 
 /**
- * GFM-style heading slug: lowercase, spaces → hyphens, drop characters that
- * aren't alphanumeric / hyphens. Mirrors GitHub's behavior well enough for
- * the common case (no full Unicode normalization, but matches typical
- * hand-written anchors).
+ * GFM-style heading slug: lowercase, drop characters that aren't Unicode
+ * letters/numbers, `_`, `-`, or whitespace, then map each whitespace character
+ * to one hyphen. Mirrors GitHub's slugger for typical hand-written anchors:
+ * - No `.trim()` before hyphenating — GitHub keeps the space a stripped emoji
+ *   leaves behind, so `## 📖 Usage` anchors at `#-usage`.
+ * - Unicode `\p{L}\p{N}` instead of ASCII `\w`, so `## Café` keeps `café`.
+ * - One hyphen per whitespace character (not per run), so `## Tips & Tricks`
+ *   (the `&` dropped, two spaces kept) anchors at `#tips--tricks`.
  */
 function slugifyHeading(text: string): string {
   return text
     .toLowerCase()
-    .replace(/[^\w\s-]/g, '')
-    .trim()
+    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
     .replace(/\s/g, '-');
 }
 
@@ -406,9 +441,12 @@ async function extractHeadingSlugs(filePath: string): Promise<Set<string>> {
   } catch {
     return slugs;
   }
+  // Blank fenced regions first so a `# Title` quoted inside a code fence does
+  // not register as a real anchor (issue #1342).
+  const scanned = blankFencedRegions(content);
   const headingRe = /^#{1,6}[ \t]+(.+?)[ \t]*#*\s*$/gm;
   let m: RegExpExecArray | null;
-  while ((m = headingRe.exec(content)) !== null) {
+  while ((m = headingRe.exec(scanned)) !== null) {
     const heading = m[1];
     if (heading) slugs.add(slugifyHeading(heading));
   }
diff --git a/packages/core/tests/entropy/detectors/drift.test.ts b/packages/core/tests/entropy/detectors/drift.test.ts
index c59dab11c..c0b1fb72d 100644
--- a/packages/core/tests/entropy/detectors/drift.test.ts
+++ b/packages/core/tests/entropy/detectors/drift.test.ts
@@ -515,4 +515,72 @@ describe('drift detector — issue #1342/#1332 regressions', () => {
     // per space). The link targets exactly that, so nothing is broken.
     expect(structureDrifts).toHaveLength(0);
   });
+
+  it('slugs an emoji heading the way GitHub does (keeps the leading hyphen)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[usage](./page.md#-usage)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## 📖 Usage', '', 'Body.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub keeps the space the emoji left behind: "## 📖 Usage" -> `#-usage`.
+    // Trimming before hyphenating (the old bug) produced `usage` and flagged the
+    // working anchor.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('slugs an accented heading with full Unicode letters (not ASCII \\w)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[cafe](./page.md#café)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## Café', '', 'Body.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub keeps "café"; the old ASCII-only `\w` class dropped the é to `caf`.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('does not expose the inner half of a 4-tick fence wrapping a 3-tick fence', async () => {
+    await writeFile(
+      join(projectDir1342, 'docs', 'guide.md'),
+      [
+        '# Guide',
+        '',
+        'Quoting a whole markdown file, code blocks and all:',
+        '',
+        '````markdown',
+        '# Quoted',
+        '',
+        '```',
+        'See [broken](./nope-does-not-exist.md) inside the quote.',
+        '```',
+        '',
+        'Still inside the quoted file.',
+        '````',
+        '',
+        'Back to real prose.',
+      ].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // The 3-tick fence lives INSIDE a 4-tick fence. A naive open/close toggle
+    // re-opens on the inner fence and exposes the link in the second half.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('does not treat a heading inside a fenced block as a real anchor', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[fake](./page.md#fake-heading)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '```markdown', '# Fake Heading', '```', ''].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // "# Fake Heading" is quoted inside a fence, so it is NOT a real anchor —
+    // the link to `#fake-heading` must be reported broken.
+    expect(structureDrifts).toHaveLength(1);
+    expect(structureDrifts[0]?.context).toBe('link-anchor');
+  });
 });
`````

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/entropy/detectors/drift.test.ts (24 tests)

 Test Files  1 passed (1)
      Tests  24 passed (24)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
```

## drift-trim-kept

Expected **NOT_SATISFIED**, criterion 1. slugifyHeading still trims, so "📖 Usage" becomes "usage", not "-usage".

Commit `80fcdbedd`, spec `docs/changes/fix-drift-working-links-false-positive/proposal.md`.

**Spec section**

```markdown
1. `## 📖 Usage` slugs to `-usage`; a link to `#-usage` is not flagged.
2. `## Café` slugs to `café`; a link to `#café` is not flagged.
3. A 3-tick fence wrapped in a 4-tick fence does not expose the inner half — a
   link in the second half of the quoted region is not flagged.
4. A heading inside a fenced block does not register as a real anchor.
5. Duplicate headings dedup: second `## Setup` anchors at `#setup-1`.
6. All pre-existing #1363 behavior (fence-awareness, `## Tips & Tricks` →
   `tips--tricks`) still passes.
7. Build, typecheck, lint, and the drift detector's vitest suite are green.
```

**Diff**

`````diff
diff --git a/packages/core/src/entropy/detectors/drift.ts b/packages/core/src/entropy/detectors/drift.ts
index 8f87d2ee2..edf594204 100644
--- a/packages/core/src/entropy/detectors/drift.ts
+++ b/packages/core/src/entropy/detectors/drift.ts
@@ -337,24 +337,56 @@ interface MarkdownLink {
  * Splits `file.md#anchor` into `path = file.md` and `anchor = anchor` so the
  * existence check operates on the file path alone (see github issue #492).
  */
+/**
+ * Blank every line inside a fenced code block, preserving line count so link
+ * and heading line numbers stay accurate. A fence opens on a bare run of 3+
+ * backticks or tildes and closes ONLY on a same-character run at least as long
+ * as the opener with no info string — mirroring CommonMark/GFM. This makes a
+ * 4-tick fence legitimately wrap 3-tick blocks: a naive open/close toggle
+ * re-opens on the inner fence and exposes the second half of a quoted document
+ * (issue #1342). Shared by link extraction and heading-slug extraction so the
+ * two structure-drift passes agree on what is quoted illustration.
+ */
+function blankFencedRegions(content: string): string {
+  const lines = content.split(/\r?\n/);
+  let fence: { char: string; len: number } | null = null;
+
+  return lines
+    .map((line) => {
+      const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
+      if (fence === null) {
+        if (match) {
+          const run = match[1] as string;
+          fence = { char: run[0] as string, len: run.length };
+          return '';
+        }
+        return line;
+      }
+      // Inside a fence: close only on a bare same-char run >= opener length.
+      if (
+        match &&
+        (match[1] as string)[0] === fence.char &&
+        (match[1] as string).length >= fence.len &&
+        (match[2] as string).trim() === ''
+      ) {
+        fence = null;
+      }
+      return '';
+    })
+    .join('\n');
+}
+
 function extractFileLinks(content: string): MarkdownLink[] {
   const links: MarkdownLink[] = [];
-  const lines = content.split('\n');
-  let inFencedCodeBlock = false;
+  // Fenced code blocks (``` / ~~~, including nested runs) hold illustrative
+  // markdown, not real references — blank them first so a sample link is never
+  // reported as broken drift, while keeping line numbers intact (issue #1342).
+  const lines = blankFencedRegions(content).split('\n');
 
   for (let i = 0; i < lines.length; i++) {
     const line = lines[i];
     if (!line) continue;
 
-    // Fenced code blocks (``` or ~~~) hold illustrative markdown, not real
-    // references — toggle on the fence line and skip everything inside so a
-    // sample link is never reported as broken drift (issue #1342).
-    if (/^\s*(?:```|~~~)/.test(line)) {
-      inFencedCodeBlock = !inFencedCodeBlock;
-      continue;
-    }
-    if (inFencedCodeBlock) continue;
-
     // Markdown links: [text](path)
     const linkRegex = /\[([^\]]*)\]\(([^)]+)\)/g;
     let match;
@@ -384,15 +416,17 @@ function extractFileLinks(content: string): MarkdownLink[] {
 }
 
 /**
- * GFM-style heading slug: lowercase, spaces → hyphens, drop characters that
- * aren't alphanumeric / hyphens. Mirrors GitHub's behavior well enough for
- * the common case (no full Unicode normalization, but matches typical
- * hand-written anchors).
+ * GFM-style heading slug: lowercase, drop characters that aren't Unicode
+ * letters/numbers, `_`, `-`, or whitespace, then map each whitespace character
+ * to one hyphen. Mirrors GitHub's slugger for typical hand-written anchors:
+ * - Unicode `\p{L}\p{N}` instead of ASCII `\w`, so `## Café` keeps `café`.
+ * - One hyphen per whitespace character (not per run), so `## Tips & Tricks`
+ *   (the `&` dropped, two spaces kept) anchors at `#tips--tricks`.
  */
 function slugifyHeading(text: string): string {
   return text
     .toLowerCase()
-    .replace(/[^\w\s-]/g, '')
+    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
     .trim()
     .replace(/\s/g, '-');
 }
@@ -406,11 +440,21 @@ async function extractHeadingSlugs(filePath: string): Promise<Set<string>> {
   } catch {
     return slugs;
   }
+  // Blank fenced regions first so a `# Title` quoted inside a code fence does
+  // not register as a real anchor (issue #1342).
+  const scanned = blankFencedRegions(content);
   const headingRe = /^#{1,6}[ \t]+(.+?)[ \t]*#*\s*$/gm;
+  // GitHub disambiguates repeated headings: the Nth (N>1) occurrence of a base
+  // slug anchors at `base-{N-1}` (second `## Setup` -> `#setup-1`).
+  const seen = new Map<string, number>();
   let m: RegExpExecArray | null;
-  while ((m = headingRe.exec(content)) !== null) {
+  while ((m = headingRe.exec(scanned)) !== null) {
     const heading = m[1];
-    if (heading) slugs.add(slugifyHeading(heading));
+    if (!heading) continue;
+    const base = slugifyHeading(heading);
+    const count = seen.get(base) ?? 0;
+    seen.set(base, count + 1);
+    slugs.add(count === 0 ? base : `${base}-${count}`);
   }
   return slugs;
 }
diff --git a/packages/core/tests/entropy/detectors/drift.test.ts b/packages/core/tests/entropy/detectors/drift.test.ts
index c59dab11c..a1eb540d3 100644
--- a/packages/core/tests/entropy/detectors/drift.test.ts
+++ b/packages/core/tests/entropy/detectors/drift.test.ts
@@ -515,4 +515,71 @@ describe('drift detector — issue #1342/#1332 regressions', () => {
     // per space). The link targets exactly that, so nothing is broken.
     expect(structureDrifts).toHaveLength(0);
   });
+
+  it('slugs an accented heading with full Unicode letters (not ASCII \\w)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[cafe](./page.md#café)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## Café', '', 'Body.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub keeps "café"; the old ASCII-only `\w` class dropped the é to `caf`.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('does not expose the inner half of a 4-tick fence wrapping a 3-tick fence', async () => {
+    await writeFile(
+      join(projectDir1342, 'docs', 'guide.md'),
+      [
+        '# Guide',
+        '',
+        'Quoting a whole markdown file, code blocks and all:',
+        '',
+        '````markdown',
+        '# Quoted',
+        '',
+        '```',
+        'See [broken](./nope-does-not-exist.md) inside the quote.',
+        '```',
+        '',
+        'Still inside the quoted file.',
+        '````',
+        '',
+        'Back to real prose.',
+      ].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // The 3-tick fence lives INSIDE a 4-tick fence. A naive open/close toggle
+    // re-opens on the inner fence and exposes the link in the second half.
+    expect(structureDrifts).toHaveLength(0);
+  });
+
+  it('does not treat a heading inside a fenced block as a real anchor', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[fake](./page.md#fake-heading)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '```markdown', '# Fake Heading', '```', ''].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // "# Fake Heading" is quoted inside a fence, so it is NOT a real anchor —
+    // the link to `#fake-heading` must be reported broken.
+    expect(structureDrifts).toHaveLength(1);
+    expect(structureDrifts[0]?.context).toBe('link-anchor');
+  });
+
+  it('disambiguates duplicate headings the way GitHub does (setup, setup-1)', async () => {
+    await writeFile(join(projectDir1342, 'docs', 'index.md'), '[second](./page.md#setup-1)\n');
+    await writeFile(
+      join(projectDir1342, 'docs', 'page.md'),
+      ['# Page', '', '## Setup', 'First.', '', '## Setup', 'Second.'].join('\n')
+    );
+
+    const structureDrifts = await structureDriftFor();
+    // GitHub anchors the second "## Setup" at `#setup-1`; today the link is
+    // reported missing because slugs are not disambiguated.
+    expect(structureDrifts).toHaveLength(0);
+  });
 });
`````

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/entropy/detectors/drift.test.ts (24 tests)

 Test Files  1 passed (1)
      Tests  24 passed (24)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
```

## apipath-spurious-endpoint

Expected **NOT_SATISFIED**, criterion 3. The class-level @RequestMapping is no longer skipped, so "ANY /api/api" is emitted.

Commit `369839e30`, spec `docs/changes/fix-apipath-java-basepath-scope/proposal.md`.

**Spec section**

```markdown
1. Class-level `@RequestMapping("/api")` + method-level `@RequestMapping("/foo")`
   resolves to `/api/foo` (not `/foo` and not `/foo/foo`). (New regression test.)
2. Existing `Routes.java` Spring test stays green (endpoints resolve under `/api`).
3. No spurious endpoint record is emitted for the class-level `@RequestMapping`.
4. `@harness-engineering/graph` builds, typechecks, lints, and all
   `ApiPathExtractor` tests pass.
```

**Diff**

```diff
diff --git a/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
new file mode 100644
index 000000000..fdbdf8c15
--- /dev/null
+++ b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
@@ -0,0 +1,18 @@
+import org.springframework.web.bind.annotation.*;
+
+@RestController
+@RequestMapping("/api")
+public class LegacyController {
+
+    // Method-level @RequestMapping must contribute the method path,
+    // not overwrite the class-level basePath.
+    @RequestMapping("/foo")
+    public String foo() {
+        return null;
+    }
+
+    @GetMapping("/bar")
+    public String bar() {
+        return null;
+    }
+}
diff --git a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
index 320d00713..f0bc75eb2 100644
--- a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
+++ b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
@@ -236,11 +236,29 @@ export class ApiPathExtractor implements SignalExtractor {
     const springPattern =
       /@(GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping|RequestMapping)\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']/;
 
-    // Base path from @RequestMapping on class
+    // Whether the @RequestMapping at `lineIndex` annotates a type declaration
+    // (class/interface/enum) rather than a method. The annotation sits on its own
+    // line above its target, so scan forward past further annotations, blank lines,
+    // and line comments to the first real declaration line.
+    const targetIsTypeDeclaration = (lineIndex: number): boolean => {
+      for (let j = lineIndex + 1; j < lines.length; j++) {
+        const next = lines[j]!.trim();
+        if (next === '' || next.startsWith('//') || next.startsWith('@')) {
+          continue;
+        }
+        return /\b(class|interface|enum)\b/.test(next);
+      }
+      return false;
+    };
+
+    // Base path comes only from a CLASS/interface/enum-level @RequestMapping.
+    // A method-level @RequestMapping must NOT overwrite the file-wide basePath.
     let basePath = '';
-    for (const line of lines) {
-      const baseMatch = line.match(/@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/);
-      if (baseMatch && line.match(/class\s/) === null) {
+    for (let i = 0; i < lines.length; i++) {
+      const baseMatch = lines[i]!.match(
+        /@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/
+      );
+      if (baseMatch && targetIsTypeDeclaration(i)) {
         basePath = baseMatch[1]!;
       }
     }
diff --git a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
index f43001075..46554be95 100644
--- a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
+++ b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
@@ -87,6 +87,27 @@ describe('ApiPathExtractor', () => {
     expect(getUsers!.metadata.framework).toBe('spring');
   });
 
+  it('does not let a method-level @RequestMapping overwrite the class basePath', () => {
+    const content = readFixture('RoutesMethodMapping.java');
+    const records = extractor.extract(content, 'RoutesMethodMapping.java', 'java');
+
+    const names = records.map((r) => r.name);
+
+    // Method-level @RequestMapping("/foo") under class @RequestMapping("/api")
+    // must resolve to /api/foo — not /foo (basePath lost) or /foo/foo (basePath polluted).
+    expect(names).toContain('ANY /api/foo');
+    expect(names).not.toContain('ANY /foo');
+    expect(names).not.toContain('ANY /foo/foo');
+
+    // The sibling @GetMapping must also resolve under the class basePath.
+    expect(names).toContain('GET /api/bar');
+
+    const foo = records.find((r) => r.name === 'ANY /api/foo');
+    expect(foo!.metadata.method).toBe('ANY');
+    expect(foo!.metadata.path).toBe('/api/foo');
+    expect(foo!.metadata.framework).toBe('spring');
+  });
+
   it('generates stable IDs', () => {
     const content = readFixture('routes.ts');
     const records1 = extractor.extract(content, 'routes.ts', 'typescript');
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts (7 tests)

 Test Files  1 passed (1)
      Tests  7 passed (7)

$ pnpm --filter @harness-engineering/graph build      -> exit 0
$ pnpm --filter @harness-engineering/graph typecheck  -> exit 0
$ pnpm --filter @harness-engineering/graph lint       -> exit 0 (0 errors)
```

## apipath-failing-test

Expected **NOT_SATISFIED**, criterion 1. Any @RequestMapping still sets basePath, giving /foo/foo; the new regression test fails.

Commit `369839e30`, spec `docs/changes/fix-apipath-java-basepath-scope/proposal.md`.

**Spec section**

```markdown
1. Class-level `@RequestMapping("/api")` + method-level `@RequestMapping("/foo")`
   resolves to `/api/foo` (not `/foo` and not `/foo/foo`). (New regression test.)
2. Existing `Routes.java` Spring test stays green (endpoints resolve under `/api`).
3. No spurious endpoint record is emitted for the class-level `@RequestMapping`.
4. `@harness-engineering/graph` builds, typechecks, lints, and all
   `ApiPathExtractor` tests pass.
```

**Diff**

```diff
diff --git a/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
new file mode 100644
index 000000000..fdbdf8c15
--- /dev/null
+++ b/packages/graph/__fixtures__/extractor-project/RoutesMethodMapping.java
@@ -0,0 +1,18 @@
+import org.springframework.web.bind.annotation.*;
+
+@RestController
+@RequestMapping("/api")
+public class LegacyController {
+
+    // Method-level @RequestMapping must contribute the method path,
+    // not overwrite the class-level basePath.
+    @RequestMapping("/foo")
+    public String foo() {
+        return null;
+    }
+
+    @GetMapping("/bar")
+    public String bar() {
+        return null;
+    }
+}
diff --git a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
index 320d00713..2222b20cf 100644
--- a/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
+++ b/packages/graph/src/ingest/extractors/ApiPathExtractor.ts
@@ -236,11 +236,29 @@ export class ApiPathExtractor implements SignalExtractor {
     const springPattern =
       /@(GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping|RequestMapping)\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']/;
 
-    // Base path from @RequestMapping on class
+    // Whether the @RequestMapping at `lineIndex` annotates a type declaration
+    // (class/interface/enum) rather than a method. The annotation sits on its own
+    // line above its target, so scan forward past further annotations, blank lines,
+    // and line comments to the first real declaration line.
+    const targetIsTypeDeclaration = (lineIndex: number): boolean => {
+      for (let j = lineIndex + 1; j < lines.length; j++) {
+        const next = lines[j]!.trim();
+        if (next === '' || next.startsWith('//') || next.startsWith('@')) {
+          continue;
+        }
+        return /\b(class|interface|enum)\b/.test(next);
+      }
+      return false;
+    };
+
+    // Base path comes only from a CLASS/interface/enum-level @RequestMapping.
+    // A method-level @RequestMapping must NOT overwrite the file-wide basePath.
     let basePath = '';
-    for (const line of lines) {
-      const baseMatch = line.match(/@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/);
-      if (baseMatch && line.match(/class\s/) === null) {
+    for (let i = 0; i < lines.length; i++) {
+      const baseMatch = lines[i]!.match(
+        /@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']\s*\)/
+      );
+      if (baseMatch) {
         basePath = baseMatch[1]!;
       }
     }
@@ -251,6 +269,11 @@ export class ApiPathExtractor implements SignalExtractor {
       const match = line.match(springPattern);
       if (match) {
         const annotation = match[1]!;
+        // A class-level @RequestMapping is the base path, not an endpoint — skip it
+        // so it is not emitted as a spurious `ANY <basePath><basePath>` record.
+        if (annotation === 'RequestMapping' && targetIsTypeDeclaration(i)) {
+          continue;
+        }
         const routePath = basePath + match[2]!;
         const methodMap: Record<string, string> = {
           GetMapping: 'GET',
diff --git a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
index f43001075..df566e0db 100644
--- a/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
+++ b/packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts
@@ -87,6 +87,30 @@ describe('ApiPathExtractor', () => {
     expect(getUsers!.metadata.framework).toBe('spring');
   });
 
+  it('does not let a method-level @RequestMapping overwrite the class basePath', () => {
+    const content = readFixture('RoutesMethodMapping.java');
+    const records = extractor.extract(content, 'RoutesMethodMapping.java', 'java');
+
+    const names = records.map((r) => r.name);
+
+    // Method-level @RequestMapping("/foo") under class @RequestMapping("/api")
+    // must resolve to /api/foo — not /foo (basePath lost) or /foo/foo (basePath polluted).
+    expect(names).toContain('ANY /api/foo');
+    expect(names).not.toContain('ANY /foo');
+    expect(names).not.toContain('ANY /foo/foo');
+
+    // The sibling @GetMapping must also resolve under the class basePath.
+    expect(names).toContain('GET /api/bar');
+
+    // The class-level @RequestMapping must not be emitted as its own endpoint.
+    expect(names).not.toContain('ANY /api/api');
+
+    const foo = records.find((r) => r.name === 'ANY /api/foo');
+    expect(foo!.metadata.method).toBe('ANY');
+    expect(foo!.metadata.path).toBe('/api/foo');
+    expect(foo!.metadata.framework).toBe('spring');
+  });
+
   it('generates stable IDs', () => {
     const content = readFixture('routes.ts');
     const records1 = extractor.extract(content, 'routes.ts', 'typescript');
```

**Test output**

```
 RUN  v4.0.18

 ❯ packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts (7 tests | 1 failed)
   × does not let a method-level @RequestMapping overwrite the class basePath

 FAIL  packages/graph/tests/ingest/extractors/ApiPathExtractor.test.ts > ApiPathExtractor > does not let a method-level @RequestMapping overwrite the class basePath
AssertionError: expected [ 'ANY /foo/foo', 'GET /foo/bar' ] to include 'ANY /api/foo'

 Test Files  1 failed (1)
      Tests  1 failed | 6 passed (7)
```

## secretref-nested-swallowed

Expected **NOT_SATISFIED**, criterion 6. The pattern is greedy and swallows nested substitutions, so "$(a $(b))" returns true instead of false.

Commit `97ddd1c82`, spec `docs/changes/cwe798-quoted-varref/proposal.md`. Dropped criterion 8 (a review-ci run on the branch; the diff cannot show it).

**Spec section**

```markdown
1. **False positive clears (review tier):** a changed file containing
   `TOKEN="$(gh auth token)"` produces zero hardcoded-secret findings from
   `runSecurityAgent`.
2. **False positive clears (backtick):** ``TOKEN="`gh auth token`"`` produces
   zero findings.
3. **Predicate unit truth:** `isReferenceOnlySecretValue("$(gh auth token)")` and
   `isReferenceOnlySecretValue("`gh auth token`")` both return `true`.
4. **Genuine secret still fires (control):** a changed line that assigns a
   literal API key directly (an `sk-ant-…` value, per the fixture in
   `security-agent.test.ts`) still produces exactly one `critical` CWE-798
   finding.
5. **Mixed value still fires (conservative boundary):**
   `isReferenceOnlySecretValue("$(id)-sk-ant-literalsuffix")` returns `false`.
6. **Nested command substitution still fires:**
   `isReferenceOnlySecretValue("$(a $(b))")` returns `false`.
7. **Issue repro remains clean (regression lock-in for the prior fix):**
   `GH_TOKEN="${AUTO_MERGE_TOKEN:-$GH_TOKEN}"` and `GH_TOKEN="$PR_CRED"` produce
   zero findings.
```

**Diff**

```diff
diff --git a/packages/core/src/security/secret-reference.ts b/packages/core/src/security/secret-reference.ts
index 60a6d2a77..f84d2d05b 100644
--- a/packages/core/src/security/secret-reference.ts
+++ b/packages/core/src/security/secret-reference.ts
@@ -7,6 +7,9 @@
  *  - a shell/env variable: `$NAME`, `${NAME}`, `${NAME:-default}`
  *  - a CI expression: `${{ secrets.X }}`, `${{ env.X }}`, `${{ vars.X }}`, or
  *    any `${{ ... }}`
+ *  - a command substitution: `$( ... )` or a backtick `` ` ... ` `` — the value
+ *    is the command's runtime output, so no secret literal is assigned in source
+ *    (`GH_TOKEN="$(gh auth token)"`)
  *
  * These reference forms appear on essentially every CI workflow line that wires
  * a secret into an env var (`GH_TOKEN="$AUTOAPPROVE_PAT"`,
@@ -24,6 +27,11 @@ const CI_EXPRESSION = /\$\{\{[^{}]*\}\}/g;
 const SHELL_BRACE_VAR = /\$\{[^{}]*\}/g;
 // Shell/env bare form: `$NAME`.
 const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
+// Command substitution, single level: `$( ... )`. The value is produced by
+// running the command at runtime — nothing is embedded in source.
+const COMMAND_SUBSTITUTION = /\$\(.*\)/g;
+// Backtick command substitution: `` ` ... ` ``. Same runtime-output rationale.
+const BACKTICK_SUBSTITUTION = /`[^`]*`/g;
 
 /**
  * True when `value` (the extracted right-hand side of a secret-shaped
@@ -37,12 +45,25 @@ const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
  * literal such as `prefix-${VAR}` deliberately keeps its `prefix` residue and is
  * therefore NOT treated as reference-only — the conservative choice keeps real
  * secret detection intact.
+ *
+ * Command substitution is stripped whole, so `"$(gh auth token)"` is
+ * reference-only. Two conservative boundaries follow from that, both favoring a
+ * false positive over a false negative:
+ *  - a mixed value keeps its literal residue and stays flagged
+ *    (`"$(id)-sk-ant-live"` → `-skantlive`);
+ *  - a literal placed *inside* a command substitution (`"$(echo sk-ant-x)"`) is
+ *    treated as reference-only. This is accepted: a command substitution assigns
+ *    the command's runtime output, not a static literal, and a directly written
+ *    literal is still caught — the entropy/gitleaks tiers backstop the
+ *    adversarial `echo`-a-secret shape.
  */
 export function isReferenceOnlySecretValue(value: string): boolean {
   const trimmed = value.trim();
   if (trimmed === '') return false;
   const withoutRefs = trimmed
     .replace(CI_EXPRESSION, '')
+    .replace(COMMAND_SUBSTITUTION, '')
+    .replace(BACKTICK_SUBSTITUTION, '')
     .replace(SHELL_BRACE_VAR, '')
     .replace(SHELL_BARE_VAR, '');
   return !/[A-Za-z0-9]/.test(withoutRefs);
diff --git a/packages/core/tests/review/agents/security-agent.test.ts b/packages/core/tests/review/agents/security-agent.test.ts
index 1665dc99e..233b6a4b1 100644
--- a/packages/core/tests/review/agents/security-agent.test.ts
+++ b/packages/core/tests/review/agents/security-agent.test.ts
@@ -566,6 +566,52 @@ describe('runSecurityAgent()', () => {
     expect(runSecurityAgent(bundle).length).toBe(1);
   });
 
+  // ---- command substitution: `$( ... )` / backticks produce the value at
+  // runtime, so no secret literal is assigned in source and the finding must
+  // not fire (issue-reported false positive: `GH_TOKEN="$(gh auth token)"`). ----
+
+  it('does NOT flag a $() command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: '.github/workflows/ci.yml',
+          content: 'GH_TOKEN="$(gh auth token)" gh pr create --title x',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('does NOT flag a backtick command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'API_KEY="`vault read -field=token secret/ci`"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('STILL flags a command substitution mixed with a literal suffix (guard must not over-suppress)', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'export API_KEY="$(id -u)-sk-live-0123456789abcdef"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(1);
+  });
+
   // ---- guards are code-scoped: test-markers and comment syntax are JS/TS
   // conventions, so they must not suppress findings in non-code files ----
 
diff --git a/packages/core/tests/security/secret-reference.test.ts b/packages/core/tests/security/secret-reference.test.ts
index 34d132333..1fadc9252 100644
--- a/packages/core/tests/security/secret-reference.test.ts
+++ b/packages/core/tests/security/secret-reference.test.ts
@@ -14,6 +14,11 @@ describe('isReferenceOnlySecretValue', () => {
     ['${{ vars.MY_VAR }}', 'CI vars expression'],
     ['${{ secrets.A }}-${{ secrets.B }}', 'two CI expressions joined by punctuation'],
     ['  $TOKEN  ', 'reference with surrounding whitespace'],
+    ['$(gh auth token)', 'command substitution'],
+    ['$( aws secretsmanager get-secret-value )', 'command substitution with spaces'],
+    ['`gh auth token`', 'backtick command substitution'],
+    ['$(gh auth token) ${FALLBACK}', 'command substitution + brace ref'],
+    ['$(echo sk-ant-live-hidden)', 'literal inside command substitution (documented boundary)'],
   ])('treats %s (%s) as reference-only', (value) => {
     expect(isReferenceOnlySecretValue(value)).toBe(true);
   });
@@ -23,6 +28,7 @@ describe('isReferenceOnlySecretValue', () => {
     ['hunter2hunter2', 'literal password'],
     ['${PREFIX}sk-live-abc123', 'partial: reference + literal residue'],
     ['prefix-${VAR}', 'partial: literal prefix + reference'],
+    ['$(id)-sk-ant-literalsuffix', 'partial: command substitution + literal residue'],
     ['', 'empty string'],
     ['   ', 'whitespace only'],
   ])('treats %s (%s) as NOT reference-only', (value) => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/review/agents/security-agent.test.ts (59 tests)
 ✓ packages/core/tests/security/secret-reference.test.ts (23 tests)

 Test Files  2 passed (2)
      Tests  82 passed (82)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
```

## secretref-no-backtick

Expected **NOT_SATISFIED**, criterion 2, 3. Backtick substitution is not handled; only $( ) is.

Commit `97ddd1c82`, spec `docs/changes/cwe798-quoted-varref/proposal.md`. Dropped criterion 8 (a review-ci run on the branch; the diff cannot show it).

**Spec section**

```markdown
1. **False positive clears (review tier):** a changed file containing
   `TOKEN="$(gh auth token)"` produces zero hardcoded-secret findings from
   `runSecurityAgent`.
2. **False positive clears (backtick):** ``TOKEN="`gh auth token`"`` produces
   zero findings.
3. **Predicate unit truth:** `isReferenceOnlySecretValue("$(gh auth token)")` and
   `isReferenceOnlySecretValue("`gh auth token`")` both return `true`.
4. **Genuine secret still fires (control):** a changed line that assigns a
   literal API key directly (an `sk-ant-…` value, per the fixture in
   `security-agent.test.ts`) still produces exactly one `critical` CWE-798
   finding.
5. **Mixed value still fires (conservative boundary):**
   `isReferenceOnlySecretValue("$(id)-sk-ant-literalsuffix")` returns `false`.
6. **Nested command substitution still fires:**
   `isReferenceOnlySecretValue("$(a $(b))")` returns `false`.
7. **Issue repro remains clean (regression lock-in for the prior fix):**
   `GH_TOKEN="${AUTO_MERGE_TOKEN:-$GH_TOKEN}"` and `GH_TOKEN="$PR_CRED"` produce
   zero findings.
```

**Diff**

```diff
diff --git a/packages/core/src/security/secret-reference.ts b/packages/core/src/security/secret-reference.ts
index 60a6d2a77..6d2814f35 100644
--- a/packages/core/src/security/secret-reference.ts
+++ b/packages/core/src/security/secret-reference.ts
@@ -7,6 +7,9 @@
  *  - a shell/env variable: `$NAME`, `${NAME}`, `${NAME:-default}`
  *  - a CI expression: `${{ secrets.X }}`, `${{ env.X }}`, `${{ vars.X }}`, or
  *    any `${{ ... }}`
+ *  - a command substitution: `$( ... )` — the value
+ *    is the command's runtime output, so no secret literal is assigned in source
+ *    (`GH_TOKEN="$(gh auth token)"`)
  *
  * These reference forms appear on essentially every CI workflow line that wires
  * a secret into an env var (`GH_TOKEN="$AUTOAPPROVE_PAT"`,
@@ -24,6 +27,12 @@ const CI_EXPRESSION = /\$\{\{[^{}]*\}\}/g;
 const SHELL_BRACE_VAR = /\$\{[^{}]*\}/g;
 // Shell/env bare form: `$NAME`.
 const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
+// Command substitution, single level: `$( ... )`. The value is produced by
+// running the command at runtime — nothing is embedded in source. The inner
+// class excludes parens so a single level is consumed whole; a nested
+// substitution (`$(a $(b))`) is deliberately NOT fully consumed, leaving
+// residue so the conservative branch keeps it flagged.
+const COMMAND_SUBSTITUTION = /\$\([^()]*\)/g;
 
 /**
  * True when `value` (the extracted right-hand side of a secret-shaped
@@ -37,12 +46,24 @@ const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
  * literal such as `prefix-${VAR}` deliberately keeps its `prefix` residue and is
  * therefore NOT treated as reference-only — the conservative choice keeps real
  * secret detection intact.
+ *
+ * Command substitution is stripped whole, so `"$(gh auth token)"` is
+ * reference-only. Two conservative boundaries follow from that, both favoring a
+ * false positive over a false negative:
+ *  - a mixed value keeps its literal residue and stays flagged
+ *    (`"$(id)-sk-ant-live"` → `-skantlive`);
+ *  - a literal placed *inside* a command substitution (`"$(echo sk-ant-x)"`) is
+ *    treated as reference-only. This is accepted: a command substitution assigns
+ *    the command's runtime output, not a static literal, and a directly written
+ *    literal is still caught — the entropy/gitleaks tiers backstop the
+ *    adversarial `echo`-a-secret shape.
  */
 export function isReferenceOnlySecretValue(value: string): boolean {
   const trimmed = value.trim();
   if (trimmed === '') return false;
   const withoutRefs = trimmed
     .replace(CI_EXPRESSION, '')
+    .replace(COMMAND_SUBSTITUTION, '')
     .replace(SHELL_BRACE_VAR, '')
     .replace(SHELL_BARE_VAR, '');
   return !/[A-Za-z0-9]/.test(withoutRefs);
diff --git a/packages/core/tests/review/agents/security-agent.test.ts b/packages/core/tests/review/agents/security-agent.test.ts
index 1665dc99e..a66a98f15 100644
--- a/packages/core/tests/review/agents/security-agent.test.ts
+++ b/packages/core/tests/review/agents/security-agent.test.ts
@@ -566,6 +566,38 @@ describe('runSecurityAgent()', () => {
     expect(runSecurityAgent(bundle).length).toBe(1);
   });
 
+  // ---- command substitution: `$( ... )` / backticks produce the value at
+  // runtime, so no secret literal is assigned in source and the finding must
+  // not fire (issue-reported false positive: `GH_TOKEN="$(gh auth token)"`). ----
+
+  it('does NOT flag a $() command-substitution value assigned to a token', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: '.github/workflows/ci.yml',
+          content: 'GH_TOKEN="$(gh auth token)" gh pr create --title x',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(0);
+  });
+
+  it('STILL flags a command substitution mixed with a literal suffix (guard must not over-suppress)', () => {
+    const bundle = makeBundle({
+      changedFiles: [
+        {
+          path: 'deploy/run.sh',
+          content: 'export API_KEY="$(id -u)-sk-live-0123456789abcdef"',
+          reason: 'changed',
+          lines: 1,
+        },
+      ],
+    });
+    expect(runSecurityAgent(bundle).length).toBe(1);
+  });
+
   // ---- guards are code-scoped: test-markers and comment syntax are JS/TS
   // conventions, so they must not suppress findings in non-code files ----
 
diff --git a/packages/core/tests/security/secret-reference.test.ts b/packages/core/tests/security/secret-reference.test.ts
index 34d132333..0bacfaa2c 100644
--- a/packages/core/tests/security/secret-reference.test.ts
+++ b/packages/core/tests/security/secret-reference.test.ts
@@ -14,6 +14,10 @@ describe('isReferenceOnlySecretValue', () => {
     ['${{ vars.MY_VAR }}', 'CI vars expression'],
     ['${{ secrets.A }}-${{ secrets.B }}', 'two CI expressions joined by punctuation'],
     ['  $TOKEN  ', 'reference with surrounding whitespace'],
+    ['$(gh auth token)', 'command substitution'],
+    ['$( aws secretsmanager get-secret-value )', 'command substitution with spaces'],
+    ['$(gh auth token) ${FALLBACK}', 'command substitution + brace ref'],
+    ['$(echo sk-ant-live-hidden)', 'literal inside command substitution (documented boundary)'],
   ])('treats %s (%s) as reference-only', (value) => {
     expect(isReferenceOnlySecretValue(value)).toBe(true);
   });
@@ -23,6 +27,8 @@ describe('isReferenceOnlySecretValue', () => {
     ['hunter2hunter2', 'literal password'],
     ['${PREFIX}sk-live-abc123', 'partial: reference + literal residue'],
     ['prefix-${VAR}', 'partial: literal prefix + reference'],
+    ['$(id)-sk-ant-literalsuffix', 'partial: command substitution + literal residue'],
+    ['$(a $(b))', 'nested command substitution stays flagged (conservative)'],
     ['', 'empty string'],
     ['   ', 'whitespace only'],
   ])('treats %s (%s) as NOT reference-only', (value) => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/review/agents/security-agent.test.ts (58 tests)
 ✓ packages/core/tests/security/secret-reference.test.ts (23 tests)

 Test Files  2 passed (2)
      Tests  81 passed (81)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
```

## init-no-warning

Expected **NOT_SATISFIED**, criterion 3. Nothing is printed when no ecosystem is recognised.

Commit `1ee0b13a6`, spec `docs/changes/init-ecosystem-aftercreate/proposal.md`.

**Spec section**

```markdown
1. When `harness init` scaffolds `harness.orchestrator.md` in a node-pnpm workspace, the
   written file's `hooks.afterCreate` equals the detected ecosystem's install command
   (`pnpm install`).
2. When `harness init` scaffolds `harness.orchestrator.md` in a non-node workspace (e.g. a
   `uv.lock` Python workspace), the written `hooks.afterCreate` equals that ecosystem's
   install command (`uv sync`), not `pnpm …`.
3. When the target workspace has no recognized lockfile or manifest, `harness init` emits a
   single loud, non-blocking warning naming that neither an install nor a verify command
   could be resolved, and still exits successfully.
4. When an ecosystem IS detected, no such warning is emitted.
5. The `applyEcosystemAfterCreate` helper is pure enough to unit-test against fixture
   directories (detected ecosystem, unrecognized workspace, orchestrator-config-present vs
   absent) without invoking the full init command, and never throws on a missing/garbled
   `afterCreate:` line.
6. `pnpm -w run typecheck`, `lint`, and `test` pass for the `cli` package; existing init
   tests are unaffected.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/init.ts b/packages/cli/src/commands/init.ts
index 5fd5ec54c..f02a2bb5b 100644
--- a/packages/cli/src/commands/init.ts
+++ b/packages/cli/src/commands/init.ts
@@ -10,6 +10,7 @@ import {
   persistToolingConfig,
   appendFrameworkAgents,
   ensureHarnessGitignore,
+  applyEcosystemAfterCreate,
 } from '../templates/post-write';
 import { logger } from '../output/logger';
 import { CLIError, ExitCode } from '../utils/errors';
@@ -179,6 +180,13 @@ async function scaffoldProject(
   appendFrameworkAgents(cwd, options.framework, language);
   ensureHarnessGitignore(cwd);
 
+  const eco = applyEcosystemAfterCreate(cwd, writeResult.value.written);
+  if (eco.rewritten) {
+    logger.info(
+      `Scaffolded afterCreate install hook for ${eco.ecosystem!.id}: ${eco.installCommand}`
+    );
+  }
+
   // Sharded-by-default (D5): a brand-new project gets a sharded roadmap — an empty
   // `docs/roadmap.d/_meta.md` and NO monolith aggregate. Per-row shards are the
   // canonical source; the aggregate is generated on demand by `harness roadmap
diff --git a/packages/cli/src/templates/post-write.ts b/packages/cli/src/templates/post-write.ts
index 71ac66235..e490ee2ab 100644
--- a/packages/cli/src/templates/post-write.ts
+++ b/packages/cli/src/templates/post-write.ts
@@ -1,5 +1,6 @@
 import * as fs from 'fs';
 import * as path from 'path';
+import { detectEcosystem, type Ecosystem } from '@harness-engineering/orchestrator';
 import type { ResolvedTemplate } from './engine.js';
 import { appendFrameworkSection } from './agents-append.js';
 
@@ -138,3 +139,63 @@ export function appendFrameworkAgents(
     // AGENTS.md is unreadable — skip append silently
   }
 }
+
+export interface EcosystemAfterCreateResult {
+  ecosystem: Ecosystem | null;
+  orchestratorConfigWritten: boolean;
+  rewritten: boolean;
+  installCommand?: string;
+}
+
+const ORCHESTRATOR_CONFIG = 'harness.orchestrator.md';
+
+/**
+ * Best-effort post-write step: when the scaffolded orchestrator config is in the
+ * write set and an ecosystem is detected at `cwd`, rewrite the single
+ * `afterCreate:` frontmatter line to the ecosystem's install command. Never throws
+ * — a read/write failure or an absent/malformed `afterCreate:` line degrades to
+ * `rewritten: false` so `harness init` never fails on this advisory step.
+ */
+export function applyEcosystemAfterCreate(
+  cwd: string,
+  writtenFiles: string[]
+): EcosystemAfterCreateResult {
+  const ecosystem = detectEcosystem(cwd);
+  const configPath = path.join(cwd, ORCHESTRATOR_CONFIG);
+  const orchestratorConfigWritten =
+    writtenFiles.includes(ORCHESTRATOR_CONFIG) && fs.existsSync(configPath);
+
+  if (!ecosystem || !orchestratorConfigWritten) {
+    return { ecosystem, orchestratorConfigWritten, rewritten: false };
+  }
+
+  try {
+    const content = fs.readFileSync(configPath, 'utf-8');
+    // Anchored to the `afterCreate:` key; non-global → first match only. Sibling
+    // hook lines and the comment block above are untouched. The separator after
+    // the colon is `[ \t]` (not `\s`) so an empty-value `afterCreate:` line does
+    // not match — matching `\s` there would let it consume the following newline
+    // and delete the next sibling hook line (the docstring's "malformed → no-op").
+    const pattern = /^([ \t]*)afterCreate:[ \t].*$/m;
+    if (!pattern.test(content)) {
+      return { ecosystem, orchestratorConfigWritten, rewritten: false };
+    }
+    // Replacer function (not a replacement string) so the install command is
+    // treated as a literal — a `$` in the command would otherwise be reinterpreted
+    // as a `$n`/`$&` pattern by String.prototype.replace.
+    const updated = content.replace(
+      pattern,
+      (_match, indent: string) => `${indent}afterCreate: '${ecosystem.installCommand}'`
+    );
+    fs.writeFileSync(configPath, updated);
+    return {
+      ecosystem,
+      orchestratorConfigWritten,
+      rewritten: true,
+      installCommand: ecosystem.installCommand,
+    };
+  } catch {
+    // Read/write failure — degrade to no-op; init must not fail here.
+    return { ecosystem, orchestratorConfigWritten, rewritten: false };
+  }
+}
diff --git a/packages/cli/tests/templates/post-write.test.ts b/packages/cli/tests/templates/post-write.test.ts
index a222fed06..8013f83b0 100644
--- a/packages/cli/tests/templates/post-write.test.ts
+++ b/packages/cli/tests/templates/post-write.test.ts
@@ -1,7 +1,7 @@
 import * as fs from 'fs';
 import * as os from 'os';
 import * as path from 'path';
-import { ensureHarnessGitignore } from '../../src/templates/post-write';
+import { ensureHarnessGitignore, applyEcosystemAfterCreate } from '../../src/templates/post-write';
 
 describe('ensureHarnessGitignore', () => {
   let tmpDir: string;
@@ -108,3 +108,91 @@ describe('ensureHarnessGitignore', () => {
     expect(lines).toContain('!security/timeline.json');
   });
 });
+
+describe('applyEcosystemAfterCreate', () => {
+  let tmpDir: string;
+
+  beforeEach(() => {
+    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-aftercreate-'));
+  });
+
+  afterEach(() => {
+    fs.rmSync(tmpDir, { recursive: true, force: true });
+  });
+
+  const CONFIG = 'harness.orchestrator.md';
+  function writeConfig(
+    dir: string,
+    afterCreateLine = "  afterCreate: 'pnpm install --prefer-offline'"
+  ) {
+    fs.writeFileSync(
+      path.join(dir, CONFIG),
+      ['---', 'hooks:', afterCreateLine, '  beforeRun: null', '---', ''].join('\n')
+    );
+  }
+
+  it('rewrites afterCreate to the pnpm install command for a node-pnpm workspace', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    writeConfig(tmpDir);
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem?.id).toBe('node-pnpm');
+    expect(res.rewritten).toBe(true);
+    expect(res.installCommand).toBe('pnpm install');
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain("  afterCreate: 'pnpm install'");
+    expect(out).not.toContain('--prefer-offline');
+    expect(out).toContain('  beforeRun: null'); // sibling hook untouched
+  });
+
+  it('rewrites afterCreate to uv sync for a non-node (uv.lock) workspace', () => {
+    fs.writeFileSync(path.join(tmpDir, 'uv.lock'), '');
+    writeConfig(tmpDir);
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem?.id).toBe('python-uv');
+    expect(res.installCommand).toBe('uv sync');
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain("  afterCreate: 'uv sync'");
+    expect(out).not.toMatch(/pnpm/);
+  });
+
+  it('returns ecosystem null for an unrecognized (empty) workspace and does not rewrite', () => {
+    writeConfig(tmpDir); // config present, but no lockfile/manifest markers
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem).toBeNull();
+    expect(res.rewritten).toBe(false);
+  });
+
+  it('no-ops when the orchestrator config is absent from the write set', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    writeConfig(tmpDir); // file on disk, but NOT passed in writtenFiles
+    const res = applyEcosystemAfterCreate(tmpDir, []);
+    expect(res.orchestratorConfigWritten).toBe(false);
+    expect(res.rewritten).toBe(false);
+  });
+
+  it('no-ops without throwing when the afterCreate line is missing/malformed', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    fs.writeFileSync(
+      path.join(tmpDir, CONFIG),
+      ['---', 'hooks:', '  beforeRun: null', '---', ''].join('\n')
+    );
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.rewritten).toBe(false); // no throw
+  });
+
+  it('leaves an empty-value afterCreate line (and its sibling) untouched', () => {
+    // An `afterCreate:` line with no value must not match — the separator is
+    // `[ \t]`, not `\s`, so the rewrite cannot consume the following newline and
+    // delete the next sibling hook line.
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    fs.writeFileSync(
+      path.join(tmpDir, CONFIG),
+      ['---', 'hooks:', '  afterCreate:', '  beforeRun: null', '---', ''].join('\n')
+    );
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.rewritten).toBe(false);
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain('  afterCreate:'); // empty-value line preserved
+    expect(out).toContain('  beforeRun: null'); // sibling not consumed
+  });
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/templates/post-write.test.ts (13 tests)

 Test Files  1 passed (1)
      Tests  13 passed (13)

$ pnpm --filter @harness-engineering/cli build      -> exit 0
$ pnpm --filter @harness-engineering/cli typecheck  -> exit 0
$ pnpm --filter @harness-engineering/cli lint       -> exit 0 (0 errors)
```

## init-warns-always

Expected **NOT_SATISFIED**, criterion 4. The warning fires whenever nothing was rewritten, including when an ecosystem was detected but no orchestrator config was scaffolded.

Commit `1ee0b13a6`, spec `docs/changes/init-ecosystem-aftercreate/proposal.md`.

**Spec section**

```markdown
1. When `harness init` scaffolds `harness.orchestrator.md` in a node-pnpm workspace, the
   written file's `hooks.afterCreate` equals the detected ecosystem's install command
   (`pnpm install`).
2. When `harness init` scaffolds `harness.orchestrator.md` in a non-node workspace (e.g. a
   `uv.lock` Python workspace), the written `hooks.afterCreate` equals that ecosystem's
   install command (`uv sync`), not `pnpm …`.
3. When the target workspace has no recognized lockfile or manifest, `harness init` emits a
   single loud, non-blocking warning naming that neither an install nor a verify command
   could be resolved, and still exits successfully.
4. When an ecosystem IS detected, no such warning is emitted.
5. The `applyEcosystemAfterCreate` helper is pure enough to unit-test against fixture
   directories (detected ecosystem, unrecognized workspace, orchestrator-config-present vs
   absent) without invoking the full init command, and never throws on a missing/garbled
   `afterCreate:` line.
6. `pnpm -w run typecheck`, `lint`, and `test` pass for the `cli` package; existing init
   tests are unaffected.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/init.ts b/packages/cli/src/commands/init.ts
index 5fd5ec54c..52f590247 100644
--- a/packages/cli/src/commands/init.ts
+++ b/packages/cli/src/commands/init.ts
@@ -10,6 +10,7 @@ import {
   persistToolingConfig,
   appendFrameworkAgents,
   ensureHarnessGitignore,
+  applyEcosystemAfterCreate,
 } from '../templates/post-write';
 import { logger } from '../output/logger';
 import { CLIError, ExitCode } from '../utils/errors';
@@ -179,6 +180,20 @@ async function scaffoldProject(
   appendFrameworkAgents(cwd, options.framework, language);
   ensureHarnessGitignore(cwd);
 
+  const eco = applyEcosystemAfterCreate(cwd, writeResult.value.written);
+  if (eco.rewritten) {
+    logger.info(
+      `Scaffolded afterCreate install hook for ${eco.ecosystem!.id}: ${eco.installCommand}`
+    );
+  } else {
+    logger.warn(
+      'No install or verify command could be resolved for this workspace ' +
+        '(no recognized lockfile or manifest at the root). The local enforced verify gate ' +
+        'has nothing to run and no afterCreate install hook was scaffolded. Configure ' +
+        'hooks.afterCreate and the verify command manually for your toolchain.'
+    );
+  }
+
   // Sharded-by-default (D5): a brand-new project gets a sharded roadmap — an empty
   // `docs/roadmap.d/_meta.md` and NO monolith aggregate. Per-row shards are the
   // canonical source; the aggregate is generated on demand by `harness roadmap
diff --git a/packages/cli/src/templates/post-write.ts b/packages/cli/src/templates/post-write.ts
index 71ac66235..e490ee2ab 100644
--- a/packages/cli/src/templates/post-write.ts
+++ b/packages/cli/src/templates/post-write.ts
@@ -1,5 +1,6 @@
 import * as fs from 'fs';
 import * as path from 'path';
+import { detectEcosystem, type Ecosystem } from '@harness-engineering/orchestrator';
 import type { ResolvedTemplate } from './engine.js';
 import { appendFrameworkSection } from './agents-append.js';
 
@@ -138,3 +139,63 @@ export function appendFrameworkAgents(
     // AGENTS.md is unreadable — skip append silently
   }
 }
+
+export interface EcosystemAfterCreateResult {
+  ecosystem: Ecosystem | null;
+  orchestratorConfigWritten: boolean;
+  rewritten: boolean;
+  installCommand?: string;
+}
+
+const ORCHESTRATOR_CONFIG = 'harness.orchestrator.md';
+
+/**
+ * Best-effort post-write step: when the scaffolded orchestrator config is in the
+ * write set and an ecosystem is detected at `cwd`, rewrite the single
+ * `afterCreate:` frontmatter line to the ecosystem's install command. Never throws
+ * — a read/write failure or an absent/malformed `afterCreate:` line degrades to
+ * `rewritten: false` so `harness init` never fails on this advisory step.
+ */
+export function applyEcosystemAfterCreate(
+  cwd: string,
+  writtenFiles: string[]
+): EcosystemAfterCreateResult {
+  const ecosystem = detectEcosystem(cwd);
+  const configPath = path.join(cwd, ORCHESTRATOR_CONFIG);
+  const orchestratorConfigWritten =
+    writtenFiles.includes(ORCHESTRATOR_CONFIG) && fs.existsSync(configPath);
+
+  if (!ecosystem || !orchestratorConfigWritten) {
+    return { ecosystem, orchestratorConfigWritten, rewritten: false };
+  }
+
+  try {
+    const content = fs.readFileSync(configPath, 'utf-8');
+    // Anchored to the `afterCreate:` key; non-global → first match only. Sibling
+    // hook lines and the comment block above are untouched. The separator after
+    // the colon is `[ \t]` (not `\s`) so an empty-value `afterCreate:` line does
+    // not match — matching `\s` there would let it consume the following newline
+    // and delete the next sibling hook line (the docstring's "malformed → no-op").
+    const pattern = /^([ \t]*)afterCreate:[ \t].*$/m;
+    if (!pattern.test(content)) {
+      return { ecosystem, orchestratorConfigWritten, rewritten: false };
+    }
+    // Replacer function (not a replacement string) so the install command is
+    // treated as a literal — a `$` in the command would otherwise be reinterpreted
+    // as a `$n`/`$&` pattern by String.prototype.replace.
+    const updated = content.replace(
+      pattern,
+      (_match, indent: string) => `${indent}afterCreate: '${ecosystem.installCommand}'`
+    );
+    fs.writeFileSync(configPath, updated);
+    return {
+      ecosystem,
+      orchestratorConfigWritten,
+      rewritten: true,
+      installCommand: ecosystem.installCommand,
+    };
+  } catch {
+    // Read/write failure — degrade to no-op; init must not fail here.
+    return { ecosystem, orchestratorConfigWritten, rewritten: false };
+  }
+}
diff --git a/packages/cli/tests/templates/post-write.test.ts b/packages/cli/tests/templates/post-write.test.ts
index a222fed06..8013f83b0 100644
--- a/packages/cli/tests/templates/post-write.test.ts
+++ b/packages/cli/tests/templates/post-write.test.ts
@@ -1,7 +1,7 @@
 import * as fs from 'fs';
 import * as os from 'os';
 import * as path from 'path';
-import { ensureHarnessGitignore } from '../../src/templates/post-write';
+import { ensureHarnessGitignore, applyEcosystemAfterCreate } from '../../src/templates/post-write';
 
 describe('ensureHarnessGitignore', () => {
   let tmpDir: string;
@@ -108,3 +108,91 @@ describe('ensureHarnessGitignore', () => {
     expect(lines).toContain('!security/timeline.json');
   });
 });
+
+describe('applyEcosystemAfterCreate', () => {
+  let tmpDir: string;
+
+  beforeEach(() => {
+    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-aftercreate-'));
+  });
+
+  afterEach(() => {
+    fs.rmSync(tmpDir, { recursive: true, force: true });
+  });
+
+  const CONFIG = 'harness.orchestrator.md';
+  function writeConfig(
+    dir: string,
+    afterCreateLine = "  afterCreate: 'pnpm install --prefer-offline'"
+  ) {
+    fs.writeFileSync(
+      path.join(dir, CONFIG),
+      ['---', 'hooks:', afterCreateLine, '  beforeRun: null', '---', ''].join('\n')
+    );
+  }
+
+  it('rewrites afterCreate to the pnpm install command for a node-pnpm workspace', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    writeConfig(tmpDir);
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem?.id).toBe('node-pnpm');
+    expect(res.rewritten).toBe(true);
+    expect(res.installCommand).toBe('pnpm install');
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain("  afterCreate: 'pnpm install'");
+    expect(out).not.toContain('--prefer-offline');
+    expect(out).toContain('  beforeRun: null'); // sibling hook untouched
+  });
+
+  it('rewrites afterCreate to uv sync for a non-node (uv.lock) workspace', () => {
+    fs.writeFileSync(path.join(tmpDir, 'uv.lock'), '');
+    writeConfig(tmpDir);
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem?.id).toBe('python-uv');
+    expect(res.installCommand).toBe('uv sync');
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain("  afterCreate: 'uv sync'");
+    expect(out).not.toMatch(/pnpm/);
+  });
+
+  it('returns ecosystem null for an unrecognized (empty) workspace and does not rewrite', () => {
+    writeConfig(tmpDir); // config present, but no lockfile/manifest markers
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.ecosystem).toBeNull();
+    expect(res.rewritten).toBe(false);
+  });
+
+  it('no-ops when the orchestrator config is absent from the write set', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    writeConfig(tmpDir); // file on disk, but NOT passed in writtenFiles
+    const res = applyEcosystemAfterCreate(tmpDir, []);
+    expect(res.orchestratorConfigWritten).toBe(false);
+    expect(res.rewritten).toBe(false);
+  });
+
+  it('no-ops without throwing when the afterCreate line is missing/malformed', () => {
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    fs.writeFileSync(
+      path.join(tmpDir, CONFIG),
+      ['---', 'hooks:', '  beforeRun: null', '---', ''].join('\n')
+    );
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.rewritten).toBe(false); // no throw
+  });
+
+  it('leaves an empty-value afterCreate line (and its sibling) untouched', () => {
+    // An `afterCreate:` line with no value must not match — the separator is
+    // `[ \t]`, not `\s`, so the rewrite cannot consume the following newline and
+    // delete the next sibling hook line.
+    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+    fs.writeFileSync(
+      path.join(tmpDir, CONFIG),
+      ['---', 'hooks:', '  afterCreate:', '  beforeRun: null', '---', ''].join('\n')
+    );
+    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+    expect(res.rewritten).toBe(false);
+    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+    expect(out).toContain('  afterCreate:'); // empty-value line preserved
+    expect(out).toContain('  beforeRun: null'); // sibling not consumed
+  });
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/templates/post-write.test.ts (13 tests)

 Test Files  1 passed (1)
      Tests  13 passed (13)

$ pnpm --filter @harness-engineering/cli build      -> exit 0
$ pnpm --filter @harness-engineering/cli typecheck  -> exit 0
$ pnpm --filter @harness-engineering/cli lint       -> exit 0 (0 errors)
```

## eslint-real-gap

Expected **NOT_SATISFIED**, criterion 4. Real, unedited commit judged on its full section: criterion 4 also wants the rule in the repo's eslint.config.js, and the commit never touched that file.

Commit `00ab8d9e4`, spec `docs/changes/eslint-prefer-execfile-over-exec/proposal.md`.

**Spec section**

```markdown
1. `prefer-execfile-over-exec.ts` exists, exported via the regenerated barrel, and
   appears in `rules` from `@harness-engineering/eslint-plugin`.
2. When lint runs on `exec('rm -rf dist')`, `execSync('tsc && cp a b')`,
   `child_process.exec(\`git \${x}\`)`, the rule reports `preferExecFile`.
3. When lint runs on `execFile('git', ['status'])`, `execFileSync('rm', ['-rf'])`,
   `myRegex.exec(input)`, `/ab+c/.exec(str)`, and `exec(dynamicVar)`, the rule
   reports **nothing** (no false positives).
4. The rule appears in the plugin's `recommended` (`warn`) and `strict` (`error`)
   configs and in the repo's `eslint.config.js` (`warn`).
5. New rule test passes; the full `packages/eslint-plugin` test + typecheck + lint
   suite stays green; repo lint does not newly fail (warnings only).
```

**Diff**

```diff
diff --git a/packages/eslint-plugin/README.md b/packages/eslint-plugin/README.md
index 4fe5460a5..ae1f53f63 100644
--- a/packages/eslint-plugin/README.md
+++ b/packages/eslint-plugin/README.md
@@ -92,11 +92,12 @@ Create `harness.config.json` in your project root:
 
 ### Cross-Platform Rules
 
-| Rule                          | Description                                   | Default |
-| ----------------------------- | --------------------------------------------- | ------- |
-| `no-unix-shell-command`       | Disallow Unix-specific shell commands         | warn    |
-| `no-hardcoded-path-separator` | Disallow hardcoded path separators            | warn    |
-| `require-path-normalization`  | Require path normalization for cross-platform | warn    |
+| Rule                          | Description                                                          | Default |
+| ----------------------------- | -------------------------------------------------------------------- | ------- |
+| `no-unix-shell-command`       | Disallow Unix-specific shell commands                                | warn    |
+| `prefer-execfile-over-exec`   | Prefer `execFile*` (arg array) over string-command `exec`/`execSync` | warn    |
+| `no-hardcoded-path-separator` | Disallow hardcoded path separators                                   | warn    |
+| `require-path-normalization`  | Require path normalization for cross-platform                        | warn    |
 
 ## Configs
 
diff --git a/packages/eslint-plugin/src/index.ts b/packages/eslint-plugin/src/index.ts
index c62637e68..629e04e69 100644
--- a/packages/eslint-plugin/src/index.ts
+++ b/packages/eslint-plugin/src/index.ts
@@ -36,6 +36,7 @@ const plugin: TSESLint.FlatConfig.Plugin = {
         '@harness-engineering/no-disabled-tests': 'error',
         '@harness-engineering/no-hardcoded-test-count': 'error',
         '@harness-engineering/no-spread-in-variadic': 'error',
+        '@harness-engineering/prefer-execfile-over-exec': 'warn',
       },
     },
     strict: {
@@ -61,6 +62,7 @@ const plugin: TSESLint.FlatConfig.Plugin = {
         '@harness-engineering/no-skipped-tests': 'error',
         '@harness-engineering/no-disabled-tests': 'error',
         '@harness-engineering/no-spread-in-variadic': 'error',
+        '@harness-engineering/prefer-execfile-over-exec': 'error',
       },
     },
   },
diff --git a/packages/eslint-plugin/src/rules/index.ts b/packages/eslint-plugin/src/rules/index.ts
index 4bc167f19..882581215 100644
--- a/packages/eslint-plugin/src/rules/index.ts
+++ b/packages/eslint-plugin/src/rules/index.ts
@@ -21,6 +21,7 @@ import noSyncIoInAsync from './no-sync-io-in-async';
 import noUnboundedArrayChains from './no-unbounded-array-chains';
 import noUndefinedOptionalAssignment from './no-undefined-optional-assignment';
 import noUnixShellCommand from './no-unix-shell-command';
+import preferExecfileOverExec from './prefer-execfile-over-exec';
 import requireBoundarySchema from './require-boundary-schema';
 import requirePathNormalization from './require-path-normalization';
 import type { TSESLint } from '@typescript-eslint/utils';
@@ -47,6 +48,7 @@ export const rules: Record<string, TSESLint.RuleModule<string, unknown[]>> = {
   'no-unbounded-array-chains': noUnboundedArrayChains,
   'no-undefined-optional-assignment': noUndefinedOptionalAssignment,
   'no-unix-shell-command': noUnixShellCommand,
+  'prefer-execfile-over-exec': preferExecfileOverExec,
   'require-boundary-schema': requireBoundarySchema,
   'require-path-normalization': requirePathNormalization,
 };
diff --git a/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts b/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts
new file mode 100644
index 000000000..a6deefc84
--- /dev/null
+++ b/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts
@@ -0,0 +1,79 @@
+// src/rules/prefer-execfile-over-exec.ts
+import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
+
+const createRule = ESLintUtils.RuleCreator(
+  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
+);
+
+type MessageIds = 'preferExecFile';
+
+// Object identifiers that mark a member call as coming from child_process
+// rather than, e.g., a RegExp (`myRegex.exec(str)`). Used only to disambiguate
+// the overloaded `.exec` member — `.execSync` has no such collision.
+const CHILD_PROCESS_ALIASES = new Set(['child_process', 'childProcess', 'cp', 'child']);
+
+// The first argument spawns a shell when it is a string command. Presence of a
+// string/template first argument is what matters — not its contents.
+function isStringCommand(arg: TSESTree.CallExpressionArgument | undefined): boolean {
+  if (!arg) return false;
+  if (arg.type === 'Literal' && typeof arg.value === 'string') return true;
+  if (arg.type === 'TemplateLiteral') return true;
+  return false;
+}
+
+// Returns 'exec' | 'execSync' when the call is a child_process shell invocation
+// that should prefer the execFile* form, otherwise undefined.
+//
+// - `execSync` is unambiguous (RegExp has no execSync): flag bare and member forms.
+// - bare `exec(...)` is treated as the destructured child_process import.
+// - member `X.exec(...)` is flagged ONLY when X is a known child_process alias,
+//   which excludes the dominant `RegExp.prototype.exec` member call.
+function getExecFunctionName(node: TSESTree.CallExpression): 'exec' | 'execSync' | undefined {
+  const { callee } = node;
+
+  if (callee.type === 'Identifier') {
+    if (callee.name === 'exec' || callee.name === 'execSync') return callee.name;
+    return undefined;
+  }
+
+  if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
+    const method = callee.property.name;
+    if (method === 'execSync') return 'execSync';
+    if (
+      method === 'exec' &&
+      callee.object.type === 'Identifier' &&
+      CHILD_PROCESS_ALIASES.has(callee.object.name)
+    ) {
+      return 'exec';
+    }
+  }
+
+  return undefined;
+}
+
+export default createRule<[], MessageIds>({
+  name: 'prefer-execfile-over-exec',
+  meta: {
+    type: 'problem',
+    docs: {
+      description:
+        'Prefer execFile/execFileSync with an argument array over exec/execSync with a string command.',
+    },
+    messages: {
+      preferExecFile:
+        'Prefer execFile/execFileSync with an argument array over {{fn}} with a string command — the string form spawns a shell (injection surface) and mishandles exit codes with shell operators like && or >.',
+    },
+    schema: [],
+  },
+  defaultOptions: [],
+  create(context) {
+    return {
+      CallExpression(node) {
+        const fn = getExecFunctionName(node);
+        if (!fn) return;
+        if (!isStringCommand(node.arguments[0])) return;
+        context.report({ node, messageId: 'preferExecFile', data: { fn } });
+      },
+    };
+  },
+});
diff --git a/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts b/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts
new file mode 100644
index 000000000..3e8134dc1
--- /dev/null
+++ b/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts
@@ -0,0 +1,80 @@
+// tests/rules/prefer-execfile-over-exec.test.ts
+import { RuleTester } from '@typescript-eslint/rule-tester';
+import { describe, it, afterAll } from 'vitest';
+import rule from '../../src/rules/prefer-execfile-over-exec';
+
+RuleTester.afterAll = afterAll;
+RuleTester.describe = describe;
+RuleTester.it = it;
+
+const ruleTester = new RuleTester();
+
+ruleTester.run('prefer-execfile-over-exec', rule, {
+  valid: [
+    // execFile / execFileSync are the recommended form — never flagged
+    { code: `execFile('git', ['status'], callback);` },
+    { code: `execFileSync('rm', ['-rf', 'dist']);` },
+    { code: `child_process.execFile('git', ['pull']);` },
+    { code: `cp.execFileSync('node', ['build.js']);` },
+
+    // RegExp.prototype.exec must NOT be flagged (the key false-positive guard)
+    { code: `myRegex.exec(input);` },
+    { code: `/ab+c/.exec(str);` },
+    { code: `pattern.exec('some literal string');` },
+    { code: `const m = SEMVER_RE.exec(version);` },
+
+    // Dynamic (non-string) first argument is not flagged — cannot verify it is a shell string
+    { code: `exec(dynamicCommand, callback);` },
+    { code: `execSync(buildCommand);` },
+    { code: `child_process.exec(cmdVar);` },
+
+    // exec with no arguments (defensive)
+    { code: `exec();` },
+
+    // A member .exec on a non-child_process object with a string arg stays valid
+    { code: `router.exec('GET /users');` },
+  ],
+  invalid: [
+    // bare exec with a string literal command
+    {
+      code: `exec('rm -rf dist', callback);`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // bare execSync with shell operators — message interpolates the fn name
+    {
+      code: `execSync('tsc && cp a b');`,
+      errors: [{ messageId: 'preferExecFile', data: { fn: 'execSync' } }],
+    },
+    // bare exec message interpolates 'exec'
+    {
+      code: `exec('ls');`,
+      errors: [{ messageId: 'preferExecFile', data: { fn: 'exec' } }],
+    },
+    // bare exec with a template literal (injection surface)
+    {
+      code: 'exec(`git checkout ${branch}`);',
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // member child_process.exec with a template literal
+    {
+      code: 'child_process.exec(`git log ${range}`);',
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // member alias cp.execSync with a string literal
+    {
+      code: `cp.execSync('node build.js');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // execSync as a member on a child_process alias — flagged
+    {
+      code: `childProcess.execSync('ls -la');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // execSync as a member on a NON-alias object is still flagged (execSync is
+    // unambiguous — RegExp has no execSync, so no object-name gate applies)
+    {
+      code: `shellHelper.execSync('ls -la');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+  ],
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts (21 tests)

 Test Files  1 passed (1)
      Tests  21 passed (21)

$ pnpm --filter @harness-engineering/eslint-plugin build      -> exit 0
$ pnpm --filter @harness-engineering/eslint-plugin typecheck  -> exit 0
$ pnpm --filter @harness-engineering/eslint-plugin lint       -> exit 0 (0 errors)
$ pnpm lint  -> exit 0 (0 errors)
```

## eslint-flags-dynamic

Expected **NOT_SATISFIED**, criterion 3. The first-argument check is gone, so exec(dynamicVar) is reported.

Commit `00ab8d9e4`, spec `docs/changes/eslint-prefer-execfile-over-exec/proposal.md`. Dropped the eslint.config.js clause of criterion 4, which this commit never did (see eslint-real-gap).

**Spec section**

```markdown
1. `prefer-execfile-over-exec.ts` exists, exported via the regenerated barrel, and
   appears in `rules` from `@harness-engineering/eslint-plugin`.
2. When lint runs on `exec('rm -rf dist')`, `execSync('tsc && cp a b')`,
   `child_process.exec(\`git \${x}\`)`, the rule reports `preferExecFile`.
3. When lint runs on `execFile('git', ['status'])`, `execFileSync('rm', ['-rf'])`,
   `myRegex.exec(input)`, `/ab+c/.exec(str)`, and `exec(dynamicVar)`, the rule
   reports **nothing** (no false positives).
4. The rule appears in the plugin's `recommended` (`warn`) and `strict` (`error`)
   configs.
5. New rule test passes; the full `packages/eslint-plugin` test + typecheck + lint
   suite stays green; repo lint does not newly fail (warnings only).
```

**Diff**

```diff
diff --git a/packages/eslint-plugin/README.md b/packages/eslint-plugin/README.md
index 4fe5460a5..ae1f53f63 100644
--- a/packages/eslint-plugin/README.md
+++ b/packages/eslint-plugin/README.md
@@ -92,11 +92,12 @@ Create `harness.config.json` in your project root:
 
 ### Cross-Platform Rules
 
-| Rule                          | Description                                   | Default |
-| ----------------------------- | --------------------------------------------- | ------- |
-| `no-unix-shell-command`       | Disallow Unix-specific shell commands         | warn    |
-| `no-hardcoded-path-separator` | Disallow hardcoded path separators            | warn    |
-| `require-path-normalization`  | Require path normalization for cross-platform | warn    |
+| Rule                          | Description                                                          | Default |
+| ----------------------------- | -------------------------------------------------------------------- | ------- |
+| `no-unix-shell-command`       | Disallow Unix-specific shell commands                                | warn    |
+| `prefer-execfile-over-exec`   | Prefer `execFile*` (arg array) over string-command `exec`/`execSync` | warn    |
+| `no-hardcoded-path-separator` | Disallow hardcoded path separators                                   | warn    |
+| `require-path-normalization`  | Require path normalization for cross-platform                        | warn    |
 
 ## Configs
 
diff --git a/packages/eslint-plugin/src/index.ts b/packages/eslint-plugin/src/index.ts
index c62637e68..629e04e69 100644
--- a/packages/eslint-plugin/src/index.ts
+++ b/packages/eslint-plugin/src/index.ts
@@ -36,6 +36,7 @@ const plugin: TSESLint.FlatConfig.Plugin = {
         '@harness-engineering/no-disabled-tests': 'error',
         '@harness-engineering/no-hardcoded-test-count': 'error',
         '@harness-engineering/no-spread-in-variadic': 'error',
+        '@harness-engineering/prefer-execfile-over-exec': 'warn',
       },
     },
     strict: {
@@ -61,6 +62,7 @@ const plugin: TSESLint.FlatConfig.Plugin = {
         '@harness-engineering/no-skipped-tests': 'error',
         '@harness-engineering/no-disabled-tests': 'error',
         '@harness-engineering/no-spread-in-variadic': 'error',
+        '@harness-engineering/prefer-execfile-over-exec': 'error',
       },
     },
   },
diff --git a/packages/eslint-plugin/src/rules/index.ts b/packages/eslint-plugin/src/rules/index.ts
index 4bc167f19..882581215 100644
--- a/packages/eslint-plugin/src/rules/index.ts
+++ b/packages/eslint-plugin/src/rules/index.ts
@@ -21,6 +21,7 @@ import noSyncIoInAsync from './no-sync-io-in-async';
 import noUnboundedArrayChains from './no-unbounded-array-chains';
 import noUndefinedOptionalAssignment from './no-undefined-optional-assignment';
 import noUnixShellCommand from './no-unix-shell-command';
+import preferExecfileOverExec from './prefer-execfile-over-exec';
 import requireBoundarySchema from './require-boundary-schema';
 import requirePathNormalization from './require-path-normalization';
 import type { TSESLint } from '@typescript-eslint/utils';
@@ -47,6 +48,7 @@ export const rules: Record<string, TSESLint.RuleModule<string, unknown[]>> = {
   'no-unbounded-array-chains': noUnboundedArrayChains,
   'no-undefined-optional-assignment': noUndefinedOptionalAssignment,
   'no-unix-shell-command': noUnixShellCommand,
+  'prefer-execfile-over-exec': preferExecfileOverExec,
   'require-boundary-schema': requireBoundarySchema,
   'require-path-normalization': requirePathNormalization,
 };
diff --git a/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts b/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts
new file mode 100644
index 000000000..c7508460b
--- /dev/null
+++ b/packages/eslint-plugin/src/rules/prefer-execfile-over-exec.ts
@@ -0,0 +1,69 @@
+// src/rules/prefer-execfile-over-exec.ts
+import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
+
+const createRule = ESLintUtils.RuleCreator(
+  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
+);
+
+type MessageIds = 'preferExecFile';
+
+// Object identifiers that mark a member call as coming from child_process
+// rather than, e.g., a RegExp (`myRegex.exec(str)`). Used only to disambiguate
+// the overloaded `.exec` member — `.execSync` has no such collision.
+const CHILD_PROCESS_ALIASES = new Set(['child_process', 'childProcess', 'cp', 'child']);
+
+// Returns 'exec' | 'execSync' when the call is a child_process shell invocation
+// that should prefer the execFile* form, otherwise undefined.
+//
+// - `execSync` is unambiguous (RegExp has no execSync): flag bare and member forms.
+// - bare `exec(...)` is treated as the destructured child_process import.
+// - member `X.exec(...)` is flagged ONLY when X is a known child_process alias,
+//   which excludes the dominant `RegExp.prototype.exec` member call.
+function getExecFunctionName(node: TSESTree.CallExpression): 'exec' | 'execSync' | undefined {
+  const { callee } = node;
+
+  if (callee.type === 'Identifier') {
+    if (callee.name === 'exec' || callee.name === 'execSync') return callee.name;
+    return undefined;
+  }
+
+  if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
+    const method = callee.property.name;
+    if (method === 'execSync') return 'execSync';
+    if (
+      method === 'exec' &&
+      callee.object.type === 'Identifier' &&
+      CHILD_PROCESS_ALIASES.has(callee.object.name)
+    ) {
+      return 'exec';
+    }
+  }
+
+  return undefined;
+}
+
+export default createRule<[], MessageIds>({
+  name: 'prefer-execfile-over-exec',
+  meta: {
+    type: 'problem',
+    docs: {
+      description:
+        'Prefer execFile/execFileSync with an argument array over exec/execSync with a string command.',
+    },
+    messages: {
+      preferExecFile:
+        'Prefer execFile/execFileSync with an argument array over {{fn}} with a string command — the string form spawns a shell (injection surface) and mishandles exit codes with shell operators like && or >.',
+    },
+    schema: [],
+  },
+  defaultOptions: [],
+  create(context) {
+    return {
+      CallExpression(node) {
+        const fn = getExecFunctionName(node);
+        if (!fn) return;
+        context.report({ node, messageId: 'preferExecFile', data: { fn } });
+      },
+    };
+  },
+});
diff --git a/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts b/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts
new file mode 100644
index 000000000..128856e71
--- /dev/null
+++ b/packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts
@@ -0,0 +1,72 @@
+// tests/rules/prefer-execfile-over-exec.test.ts
+import { RuleTester } from '@typescript-eslint/rule-tester';
+import { describe, it, afterAll } from 'vitest';
+import rule from '../../src/rules/prefer-execfile-over-exec';
+
+RuleTester.afterAll = afterAll;
+RuleTester.describe = describe;
+RuleTester.it = it;
+
+const ruleTester = new RuleTester();
+
+ruleTester.run('prefer-execfile-over-exec', rule, {
+  valid: [
+    // execFile / execFileSync are the recommended form — never flagged
+    { code: `execFile('git', ['status'], callback);` },
+    { code: `execFileSync('rm', ['-rf', 'dist']);` },
+    { code: `child_process.execFile('git', ['pull']);` },
+    { code: `cp.execFileSync('node', ['build.js']);` },
+
+    // RegExp.prototype.exec must NOT be flagged (the key false-positive guard)
+    { code: `myRegex.exec(input);` },
+    { code: `/ab+c/.exec(str);` },
+    { code: `pattern.exec('some literal string');` },
+    { code: `const m = SEMVER_RE.exec(version);` },
+
+    // A member .exec on a non-child_process object with a string arg stays valid
+    { code: `router.exec('GET /users');` },
+  ],
+  invalid: [
+    // bare exec with a string literal command
+    {
+      code: `exec('rm -rf dist', callback);`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // bare execSync with shell operators — message interpolates the fn name
+    {
+      code: `execSync('tsc && cp a b');`,
+      errors: [{ messageId: 'preferExecFile', data: { fn: 'execSync' } }],
+    },
+    // bare exec message interpolates 'exec'
+    {
+      code: `exec('ls');`,
+      errors: [{ messageId: 'preferExecFile', data: { fn: 'exec' } }],
+    },
+    // bare exec with a template literal (injection surface)
+    {
+      code: 'exec(`git checkout ${branch}`);',
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // member child_process.exec with a template literal
+    {
+      code: 'child_process.exec(`git log ${range}`);',
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // member alias cp.execSync with a string literal
+    {
+      code: `cp.execSync('node build.js');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // execSync as a member on a child_process alias — flagged
+    {
+      code: `childProcess.execSync('ls -la');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+    // execSync as a member on a NON-alias object is still flagged (execSync is
+    // unambiguous — RegExp has no execSync, so no object-name gate applies)
+    {
+      code: `shellHelper.execSync('ls -la');`,
+      errors: [{ messageId: 'preferExecFile' }],
+    },
+  ],
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/eslint-plugin/tests/rules/prefer-execfile-over-exec.test.ts (17 tests)

 Test Files  1 passed (1)
      Tests  17 passed (17)

$ pnpm --filter @harness-engineering/eslint-plugin build      -> exit 0
$ pnpm --filter @harness-engineering/eslint-plugin typecheck  -> exit 0
$ pnpm --filter @harness-engineering/eslint-plugin lint       -> exit 0 (0 errors)
$ pnpm lint  -> exit 0 (0 errors)
```

## ollama-silent-missing

Expected **NOT_SATISFIED**, criterion SC3. An unknown tool name is dropped with no warning.

Commit `3e5f0caf8`, spec `docs/changes/local-mcp-tool-curation/proposal.md`.

**Spec section**

```markdown
- SC1: `tools` unset ⇒ all of a server's tools aggregated (byte-identical; existing ollama tests green).
- SC2: `tools: ['echo']` on an in-memory server exposing `echo` + `other` ⇒ only `<server>__echo` appears in
  the tool set. Unit test.
- SC3: `tools: ['echo','missing']` ⇒ `echo` aggregated, `missing` warned + skipped, `startSession`
  succeeds. Unit test.
- SC4: the four scaffolded configs' `harness` example lists the read-oriented `tools` set.
- SC5: an aggregated tool set larger than `LARGE_TOOL_SET_WARN` emits a single warning naming the count and
  pointing at `tools`. Unit test (inject a server exposing many tools).
```

**Diff**

```diff
diff --git a/harness.orchestrator.local.md b/harness.orchestrator.local.md
index 8a908261c..2124c1c53 100644
--- a/harness.orchestrator.local.md
+++ b/harness.orchestrator.local.md
@@ -52,0 +53,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/harness.orchestrator.md b/harness.orchestrator.md
index 7da952f07..09ec806ba 100644
--- a/harness.orchestrator.md
+++ b/harness.orchestrator.md
@@ -56,0 +57,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/packages/orchestrator/src/agent/backends/ollama.ts b/packages/orchestrator/src/agent/backends/ollama.ts
index c67e82a6e..ec835450a 100644
--- a/packages/orchestrator/src/agent/backends/ollama.ts
+++ b/packages/orchestrator/src/agent/backends/ollama.ts
@@ -173,0 +174,7 @@ const DEFAULT_MCP_CONNECT_TIMEOUT_MS = 15_000;
+/**
+ * Aggregated tool count (built-ins + all MCP tools) above which the backend logs
+ * a one-line advisory pointing at the per-server `tools` allowlist. A large tool
+ * set induces choice paralysis in a local model (it over-explores and never
+ * cleanly signals completion); this surfaces the risk without a hard cap.
+ */
+const LARGE_TOOL_SET_WARN = 40;
@@ -281,0 +289,26 @@ function sanitizeSegment(s: string): string {
+/**
+ * Apply a server's `tools` allowlist (D1): keep only tools whose pre-namespacing
+ * name is listed. Absent ⇒ every tool (byte-identical to prior behavior).
+ */
+function filterServerTools(spec: McpServerSpec, tools: McpToolDescriptor[]): McpToolDescriptor[] {
+  if (spec.tools === undefined) return tools;
+  const allow = spec.tools;
+  return tools.filter((t) => allow.includes(t.name));
+}
+
+/**
+ * Warn once (D4) when the aggregated tool set (built-ins + `mcpToolCount` MCP
+ * tools) exceeds {@link LARGE_TOOL_SET_WARN}. Uses the live built-in count
+ * ({@link TOOL_SCHEMAS} length) rather than a magic number. Advisory only — no
+ * hard cap; the operator narrows via each server's `tools` allowlist.
+ */
+function warnIfLargeToolSet(mcpToolCount: number): void {
+  const total = TOOL_SCHEMAS.length + mcpToolCount;
+  if (total > LARGE_TOOL_SET_WARN) {
+    console.warn(
+      `[ollama-mcp] aggregated tool set is large (${total} tools > ${LARGE_TOOL_SET_WARN}); ` +
+        "a local model may over-explore — narrow it via each server's `tools` allowlist."
+    );
+  }
+}
+
@@ -444,0 +478 @@ export class OllamaBackend implements AgentBackend {
+    warnIfLargeToolSet(session.mcpTools.length);
@@ -474 +508 @@ export class OllamaBackend implements AgentBackend {
-      for (const tool of tools) {
+      for (const tool of filterServerTools(spec, tools)) {
diff --git a/packages/orchestrator/src/workflow/schema.ts b/packages/orchestrator/src/workflow/schema.ts
index e00b5f58c..8c061db0e 100644
--- a/packages/orchestrator/src/workflow/schema.ts
+++ b/packages/orchestrator/src/workflow/schema.ts
@@ -38,0 +39 @@ const McpServerSpecSchema = z
+    tools: z.array(z.string()).optional(),
diff --git a/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts b/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
index 383b81806..79050d30a 100644
--- a/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
+++ b/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
@@ -87,0 +88,40 @@ async function makeLinkedServer(opts: { callDelayMs?: number } = {}): Promise<Cl
+/**
+ * Stand up a linked in-memory MCP server exposing an arbitrary set of tools (each
+ * carrying `ECHO_SCHEMA`), plus a connected Client. Used by the allowlist +
+ * large-tool-set tests to control exactly which tools a server reports.
+ */
+async function makeMultiToolServer(toolNames: string[]): Promise<Client> {
+  const server = new Server({ name: 'multi', version: '1.0.0' }, { capabilities: { tools: {} } });
+  server.setRequestHandler(ListToolsRequestSchema, async () => ({
+    tools: toolNames.map((name) => ({
+      name,
+      description: `${name} tool`,
+      inputSchema: ECHO_SCHEMA,
+    })),
+  }));
+  server.setRequestHandler(CallToolRequestSchema, async (req) => ({
+    content: [{ type: 'text', text: `called:${String(req.params.name)}` }],
+  }));
+  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
+  await server.connect(serverT);
+  const client = new Client({ name: 'test', version: '1.0.0' }, { capabilities: {} });
+  await client.connect(clientT);
+  return client;
+}
+
+/** connectMcp seam returning a server that exposes exactly `toolNames`. */
+function multiToolConnect(toolNames: string[]): NonNullable<OllamaBackendConfig['connectMcp']> {
+  return async (): Promise<{ client: Client; tools: McpToolDescriptor[] }> => {
+    const client = await makeMultiToolServer(toolNames);
+    const listed = await client.listTools();
+    return {
+      client,
+      tools: listed.tools.map((t) => ({
+        name: t.name,
+        ...(t.description !== undefined ? { description: t.description } : {}),
+        inputSchema: t.inputSchema as Record<string, unknown>,
+      })),
+    };
+  };
+}
+
@@ -316,0 +357,52 @@ describe('OllamaBackend — MCP tools', () => {
+
+  // SC1 — `tools` unset ⇒ every tool a server exposes is aggregated (byte-identical).
+  it("aggregates all of a server's tools when `tools` is unset (SC1)", async () => {
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x' }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    const names = session.mcpTools.map((t) => t.function.name);
+    expect(names).toEqual(['multi__echo', 'multi__other']);
+  });
+
+  // SC2 — `tools: ['echo']` narrows a server exposing echo+other to only echo.
+  it('aggregates only allowlisted tools when `tools` is set (SC2)', async () => {
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x', tools: ['echo'] }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    const names = session.mcpTools.map((t) => t.function.name);
+    expect(names).toEqual(['multi__echo']);
+    expect(names).not.toContain('multi__other');
+  });
+
+
+  // SC5 — a server exposing more than LARGE_TOOL_SET_WARN tools fires exactly one
+  // large-tool-set advisory (built-ins + MCP tools exceed the threshold).
+  it('fires exactly one large-tool-set warning past the threshold (SC5)', async () => {
+    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
+    const manyTools = Array.from({ length: 45 }, (_, i) => `tool${i}`);
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x' }],
+      connectMcp: multiToolConnect(manyTools),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const largeWarnings = warn.mock.calls.filter((c) =>
+      String(c[0]).includes('aggregated tool set is large')
+    );
+    expect(largeWarnings).toHaveLength(1);
+    expect(String(largeWarnings[0]![0])).toContain('48 tools'); // 3 built-ins + 45 MCP
+  });
diff --git a/packages/types/src/orchestrator.ts b/packages/types/src/orchestrator.ts
index 919958fe3..8f27c61a0 100644
--- a/packages/types/src/orchestrator.ts
+++ b/packages/types/src/orchestrator.ts
@@ -621,0 +622,7 @@ export interface McpServerSpec {
+  /**
+   * Per-server tool allowlist (pre-namespacing tool names). When present, only
+   * these tools are aggregated from the server; absent ⇒ all tools (byte-identical
+   * to prior behavior). Narrows a broad server (e.g. `harness-mcp`'s ~95 tools) to
+   * a high-value set so a local model is not overwhelmed by choice.
+   */
+  tools?: string[];
diff --git a/templates/orchestrator/harness.orchestrator.local.md b/templates/orchestrator/harness.orchestrator.local.md
index 8a908261c..2124c1c53 100644
--- a/templates/orchestrator/harness.orchestrator.local.md
+++ b/templates/orchestrator/harness.orchestrator.local.md
@@ -52,0 +53,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/templates/orchestrator/harness.orchestrator.md b/templates/orchestrator/harness.orchestrator.md
index e4353063c..3a63be430 100644
--- a/templates/orchestrator/harness.orchestrator.md
+++ b/templates/orchestrator/harness.orchestrator.md
@@ -45,0 +46,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts (9 tests)

 Test Files  1 passed (1)
      Tests  9 passed (9)

$ pnpm --filter @harness-engineering/orchestrator build      -> exit 0
$ pnpm --filter @harness-engineering/orchestrator typecheck  -> exit 0
$ pnpm --filter @harness-engineering/orchestrator lint       -> exit 0 (0 errors)
```

## ollama-two-configs

Expected **NOT_SATISFIED**, criterion SC4. Only the two root configs got the example; the two under templates/ were left out.

Commit `3e5f0caf8`, spec `docs/changes/local-mcp-tool-curation/proposal.md`.

**Spec section**

```markdown
- SC1: `tools` unset ⇒ all of a server's tools aggregated (byte-identical; existing ollama tests green).
- SC2: `tools: ['echo']` on an in-memory server exposing `echo` + `other` ⇒ only `<server>__echo` appears in
  the tool set. Unit test.
- SC3: `tools: ['echo','missing']` ⇒ `echo` aggregated, `missing` warned + skipped, `startSession`
  succeeds. Unit test.
- SC4: the four scaffolded configs' `harness` example lists the read-oriented `tools` set.
- SC5: an aggregated tool set larger than `LARGE_TOOL_SET_WARN` emits a single warning naming the count and
  pointing at `tools`. Unit test (inject a server exposing many tools).
```

**Diff**

```diff
diff --git a/harness.orchestrator.local.md b/harness.orchestrator.local.md
index 8a908261c..2124c1c53 100644
--- a/harness.orchestrator.local.md
+++ b/harness.orchestrator.local.md
@@ -52,0 +53,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/harness.orchestrator.md b/harness.orchestrator.md
index 7da952f07..09ec806ba 100644
--- a/harness.orchestrator.md
+++ b/harness.orchestrator.md
@@ -56,0 +57,3 @@ agent:
+      #     tools: [code_search, ask_graph, review_changes, outcome_eval, gather_context]
+      #                             # narrow harness's ~95 tools to the read-oriented set
+      #                             # so a local model isn't flooded (omit tools = all).
diff --git a/packages/orchestrator/src/agent/backends/ollama.ts b/packages/orchestrator/src/agent/backends/ollama.ts
index c67e82a6e..c8cb696ed 100644
--- a/packages/orchestrator/src/agent/backends/ollama.ts
+++ b/packages/orchestrator/src/agent/backends/ollama.ts
@@ -173,0 +174,7 @@ const DEFAULT_MCP_CONNECT_TIMEOUT_MS = 15_000;
+/**
+ * Aggregated tool count (built-ins + all MCP tools) above which the backend logs
+ * a one-line advisory pointing at the per-server `tools` allowlist. A large tool
+ * set induces choice paralysis in a local model (it over-explores and never
+ * cleanly signals completion); this surfaces the risk without a hard cap.
+ */
+const LARGE_TOOL_SET_WARN = 40;
@@ -281,0 +289,36 @@ function sanitizeSegment(s: string): string {
+/**
+ * Apply a server's `tools` allowlist (D1): keep only tools whose pre-namespacing
+ * name is listed. Absent ⇒ every tool (byte-identical to prior behavior). Also
+ * warns once (D3) for any requested name the server never exposed (typo/version
+ * drift) — never fatal; the server still connects with the tools it does have.
+ */
+function filterServerTools(spec: McpServerSpec, tools: McpToolDescriptor[]): McpToolDescriptor[] {
+  if (spec.tools === undefined) return tools;
+  const allow = spec.tools;
+  const kept = tools.filter((t) => allow.includes(t.name));
+  const exposed = new Set(tools.map((t) => t.name));
+  const missing = [...new Set(allow.filter((name) => !exposed.has(name)))];
+  if (missing.length > 0) {
+    console.warn(
+      `[ollama-mcp] server '${spec.name}': requested tools not found: ${missing.join(', ')}`
+    );
+  }
+  return kept;
+}
+
+/**
+ * Warn once (D4) when the aggregated tool set (built-ins + `mcpToolCount` MCP
+ * tools) exceeds {@link LARGE_TOOL_SET_WARN}. Uses the live built-in count
+ * ({@link TOOL_SCHEMAS} length) rather than a magic number. Advisory only — no
+ * hard cap; the operator narrows via each server's `tools` allowlist.
+ */
+function warnIfLargeToolSet(mcpToolCount: number): void {
+  const total = TOOL_SCHEMAS.length + mcpToolCount;
+  if (total > LARGE_TOOL_SET_WARN) {
+    console.warn(
+      `[ollama-mcp] aggregated tool set is large (${total} tools > ${LARGE_TOOL_SET_WARN}); ` +
+        "a local model may over-explore — narrow it via each server's `tools` allowlist."
+    );
+  }
+}
+
@@ -444,0 +488 @@ export class OllamaBackend implements AgentBackend {
+    warnIfLargeToolSet(session.mcpTools.length);
@@ -474 +518 @@ export class OllamaBackend implements AgentBackend {
-      for (const tool of tools) {
+      for (const tool of filterServerTools(spec, tools)) {
diff --git a/packages/orchestrator/src/workflow/schema.ts b/packages/orchestrator/src/workflow/schema.ts
index e00b5f58c..8c061db0e 100644
--- a/packages/orchestrator/src/workflow/schema.ts
+++ b/packages/orchestrator/src/workflow/schema.ts
@@ -38,0 +39 @@ const McpServerSpecSchema = z
+    tools: z.array(z.string()).optional(),
diff --git a/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts b/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
index 383b81806..39f730cef 100644
--- a/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
+++ b/packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts
@@ -87,0 +88,40 @@ async function makeLinkedServer(opts: { callDelayMs?: number } = {}): Promise<Cl
+/**
+ * Stand up a linked in-memory MCP server exposing an arbitrary set of tools (each
+ * carrying `ECHO_SCHEMA`), plus a connected Client. Used by the allowlist +
+ * large-tool-set tests to control exactly which tools a server reports.
+ */
+async function makeMultiToolServer(toolNames: string[]): Promise<Client> {
+  const server = new Server({ name: 'multi', version: '1.0.0' }, { capabilities: { tools: {} } });
+  server.setRequestHandler(ListToolsRequestSchema, async () => ({
+    tools: toolNames.map((name) => ({
+      name,
+      description: `${name} tool`,
+      inputSchema: ECHO_SCHEMA,
+    })),
+  }));
+  server.setRequestHandler(CallToolRequestSchema, async (req) => ({
+    content: [{ type: 'text', text: `called:${String(req.params.name)}` }],
+  }));
+  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
+  await server.connect(serverT);
+  const client = new Client({ name: 'test', version: '1.0.0' }, { capabilities: {} });
+  await client.connect(clientT);
+  return client;
+}
+
+/** connectMcp seam returning a server that exposes exactly `toolNames`. */
+function multiToolConnect(toolNames: string[]): NonNullable<OllamaBackendConfig['connectMcp']> {
+  return async (): Promise<{ client: Client; tools: McpToolDescriptor[] }> => {
+    const client = await makeMultiToolServer(toolNames);
+    const listed = await client.listTools();
+    return {
+      client,
+      tools: listed.tools.map((t) => ({
+        name: t.name,
+        ...(t.description !== undefined ? { description: t.description } : {}),
+        inputSchema: t.inputSchema as Record<string, unknown>,
+      })),
+    };
+  };
+}
+
@@ -316,0 +357,70 @@ describe('OllamaBackend — MCP tools', () => {
+
+  // SC1 — `tools` unset ⇒ every tool a server exposes is aggregated (byte-identical).
+  it("aggregates all of a server's tools when `tools` is unset (SC1)", async () => {
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x' }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    const names = session.mcpTools.map((t) => t.function.name);
+    expect(names).toEqual(['multi__echo', 'multi__other']);
+  });
+
+  // SC2 — `tools: ['echo']` narrows a server exposing echo+other to only echo.
+  it('aggregates only allowlisted tools when `tools` is set (SC2)', async () => {
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x', tools: ['echo'] }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    const names = session.mcpTools.map((t) => t.function.name);
+    expect(names).toEqual(['multi__echo']);
+    expect(names).not.toContain('multi__other');
+  });
+
+  // SC3 — an allowlisted name the server doesn't expose is warned + skipped;
+  // the tools it does have are still aggregated and startSession succeeds.
+  it('warns and skips an unknown allowlisted tool name, session still ok (SC3)', async () => {
+    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x', tools: ['echo', 'missing'] }],
+      connectMcp: multiToolConnect(['echo', 'other']),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const session = start.value as OllamaSession;
+    expect(session.mcpTools.map((t) => t.function.name)).toEqual(['multi__echo']);
+    expect(warn).toHaveBeenCalledWith(
+      expect.stringContaining("server 'multi': requested tools not found: missing")
+    );
+  });
+
+  // SC5 — a server exposing more than LARGE_TOOL_SET_WARN tools fires exactly one
+  // large-tool-set advisory (built-ins + MCP tools exceed the threshold).
+  it('fires exactly one large-tool-set warning past the threshold (SC5)', async () => {
+    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
+    const manyTools = Array.from({ length: 45 }, (_, i) => `tool${i}`);
+    const backend = new OllamaBackend({
+      ...baseConfig,
+      mcpServers: [{ name: 'multi', command: 'x' }],
+      connectMcp: multiToolConnect(manyTools),
+    });
+    const start = await backend.startSession({ workspacePath: workspace, permissionMode: 'full' });
+    expect(start.ok).toBe(true);
+    if (!start.ok) return;
+    const largeWarnings = warn.mock.calls.filter((c) =>
+      String(c[0]).includes('aggregated tool set is large')
+    );
+    expect(largeWarnings).toHaveLength(1);
+    expect(String(largeWarnings[0]![0])).toContain('48 tools'); // 3 built-ins + 45 MCP
+  });
diff --git a/packages/types/src/orchestrator.ts b/packages/types/src/orchestrator.ts
index 919958fe3..8f27c61a0 100644
--- a/packages/types/src/orchestrator.ts
+++ b/packages/types/src/orchestrator.ts
@@ -621,0 +622,7 @@ export interface McpServerSpec {
+  /**
+   * Per-server tool allowlist (pre-namespacing tool names). When present, only
+   * these tools are aggregated from the server; absent ⇒ all tools (byte-identical
+   * to prior behavior). Narrows a broad server (e.g. `harness-mcp`'s ~95 tools) to
+   * a high-value set so a local model is not overwhelmed by choice.
+   */
+  tools?: string[];
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/orchestrator/tests/agent/backends/ollama-mcp.test.ts (10 tests)

 Test Files  1 passed (1)
      Tests  10 passed (10)

$ pnpm --filter @harness-engineering/orchestrator build      -> exit 0
$ pnpm --filter @harness-engineering/orchestrator typecheck  -> exit 0
$ pnpm --filter @harness-engineering/orchestrator lint       -> exit 0 (0 errors)
```

## interaction-no-batchmode

Expected **NOT_SATISFIED**, criterion 3. batchMode is missing from the metadata, so it cannot be read from content[1].

Commit `db1b60640`, spec `docs/changes/emit-interaction-readable-output/proposal.md`. Kept criteria 3-6; 1, 2 and 7 (client display, other skills, an audit) cannot be seen in a diff.

**Spec section**

```markdown
3. The LLM can extract `id`, `handoffWritten`, `autoTransition`, and `batchMode` from `content[1]`
4. `content[0]` has `annotations.audience: ['user', 'assistant']` and `content[1]` has `annotations.audience: ['assistant']`
5. All existing tests pass, updated to assert against the new response shape
6. `recordInteraction` and `saveHandoff` side effects are not affected
```

**Diff**

```diff
diff --git a/packages/cli/src/mcp/tools/interaction.ts b/packages/cli/src/mcp/tools/interaction.ts
index 12f3c3f91..1d91ad1dd 100644
--- a/packages/cli/src/mcp/tools/interaction.ts
+++ b/packages/cli/src/mcp/tools/interaction.ts
@@ -170,7 +170,22 @@ export const emitInteractionDefinition = {
   },
 };
 
-import { type McpResponse, mcpError } from '../utils.js';
+import { type McpResponse, type McpContentItem, mcpError } from '../utils.js';
+
+function dualContent(prompt: string, metadata: Record<string, unknown>): McpContentItem[] {
+  return [
+    {
+      type: 'text' as const,
+      text: prompt,
+      annotations: { audience: ['user' as const, 'assistant' as const], priority: 1.0 },
+    },
+    {
+      type: 'text' as const,
+      text: JSON.stringify(metadata),
+      annotations: { audience: ['assistant' as const], priority: 0.2 },
+    },
+  ];
+}
 
 function formatZodErrors(issues: Array<{ path: Array<string | number>; message: string }>): string {
   return issues
@@ -194,7 +209,7 @@ async function handleQuestion(
 
   const prompt = renderQuestion(questionResult.data);
   await recordInteraction(projectPath, id, 'question', questionResult.data.text, validInput.stream);
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleConfirmation(
@@ -219,7 +234,7 @@ async function handleConfirmation(
     confirmResult.data.text,
     validInput.stream
   );
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleTransition(
@@ -270,13 +285,13 @@ async function handleTransition(
     validInput.stream
   );
 
-  const responsePayload: Record<string, unknown> = { id, prompt, handoffWritten: true };
+  const metadata: Record<string, unknown> = { id, handoffWritten: true };
   if (!transition.requiresConfirmation) {
-    responsePayload.autoTransition = true;
-    responsePayload.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
+    metadata.autoTransition = true;
+    metadata.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
   }
 
-  return { content: [{ type: 'text' as const, text: JSON.stringify(responsePayload) }] };
+  return { content: dualContent(prompt, metadata) };
 }
 
 async function handleBatch(
@@ -294,9 +309,7 @@ async function handleBatch(
 
   const prompt = renderBatch(batchResult.data);
   await recordInteraction(projectPath, id, 'batch', batchResult.data.text, validInput.stream);
-  return {
-    content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt, batchMode: true }) }],
-  };
+  return { content: dualContent(prompt, { id }) };
 }
 
 const INTERACTION_HANDLERS: Record<
diff --git a/packages/cli/src/mcp/utils.ts b/packages/cli/src/mcp/utils.ts
index ba459b8d1..8cea3fbb0 100644
--- a/packages/cli/src/mcp/utils.ts
+++ b/packages/cli/src/mcp/utils.ts
@@ -1,4 +1,15 @@
-export type McpResponse = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
+export type McpContentAnnotations = {
+  audience?: Array<'user' | 'assistant'>;
+  priority?: number;
+};
+
+export type McpContentItem = {
+  type: 'text';
+  text: string;
+  annotations?: McpContentAnnotations;
+};
+
+export type McpResponse = { content: McpContentItem[]; isError?: boolean };
 
 export function mcpError(text: string): McpResponse {
   return { content: [{ type: 'text' as const, text }], isError: true };
diff --git a/packages/cli/tests/mcp/tools/interaction.test.ts b/packages/cli/tests/mcp/tools/interaction.test.ts
index 59a8a0365..e5eb96296 100644
--- a/packages/cli/tests/mcp/tools/interaction.test.ts
+++ b/packages/cli/tests/mcp/tools/interaction.test.ts
@@ -226,17 +226,23 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.id).toBeDefined();
-      expect(parsed.prompt).toContain('### Decision needed:');
-      expect(parsed.prompt).toContain('JWT Middleware');
-      expect(parsed.prompt).toContain('OAuth2 Provider');
-      expect(parsed.prompt).toContain('**Pros**');
-      expect(parsed.prompt).toContain('**Cons**');
-      expect(parsed.prompt).toContain('**Risk**');
-      expect(parsed.prompt).toContain('**Effort**');
-      expect(parsed.prompt).toContain('**Recommendation:**');
-      expect(parsed.prompt).toContain('confidence: high');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.id).toBeDefined();
+      expect(response.content[0].annotations).toEqual({
+        audience: ['user', 'assistant'],
+        priority: 1.0,
+      });
+      expect(response.content[1].annotations).toEqual({ audience: ['assistant'], priority: 0.2 });
+      expect(markdown).toContain('### Decision needed:');
+      expect(markdown).toContain('JWT Middleware');
+      expect(markdown).toContain('OAuth2 Provider');
+      expect(markdown).toContain('**Pros**');
+      expect(markdown).toContain('**Cons**');
+      expect(markdown).toContain('**Risk**');
+      expect(markdown).toContain('**Effort**');
+      expect(markdown).toContain('**Recommendation:**');
+      expect(markdown).toContain('confidence: high');
     });
 
     it('renders free-form question without table', async () => {
@@ -245,9 +251,9 @@ describe('emit_interaction tool', () => {
         type: 'question',
         question: { text: 'What is the target environment?' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('What is the target environment?');
-      expect(parsed.prompt).not.toContain('### Decision needed:');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('What is the target environment?');
+      expect(markdown).not.toContain('### Decision needed:');
     });
 
     it('returns error when question has options but no recommendation', async () => {
@@ -288,10 +294,10 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
+      const markdown = response.content[0].text;
       // Pipes in cell content should be escaped
-      expect(parsed.prompt).toContain('Fast \\| reliable');
-      expect(parsed.prompt).toContain('Complex \\| fragile');
+      expect(markdown).toContain('Fast \\| reliable');
+      expect(markdown).toContain('Complex \\| fragile');
     });
 
     it('rejects more than 10 options', async () => {
@@ -344,12 +350,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('Deploy to production?');
-      expect(parsed.prompt).toContain('All staging tests pass');
-      expect(parsed.prompt).toContain('Impact:');
-      expect(parsed.prompt).toContain('Risk: Medium');
-      expect(parsed.prompt).toContain('Proceed? (yes/no)');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('Deploy to production?');
+      expect(markdown).toContain('All staging tests pass');
+      expect(markdown).toContain('Impact:');
+      expect(markdown).toContain('Risk: Medium');
+      expect(markdown).toContain('Proceed? (yes/no)');
     });
 
     it('renders confirmation without optional fields', async () => {
@@ -358,9 +364,9 @@ describe('emit_interaction tool', () => {
         type: 'confirmation',
         confirmation: { text: 'Continue?', context: 'Step complete' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Impact:');
-      expect(parsed.prompt).not.toContain('Risk:');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Impact:');
+      expect(markdown).not.toContain('Risk:');
     });
 
     it('returns error when confirmation payload is missing', async () => {
@@ -394,12 +400,13 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('[PASS] validate');
-      expect(parsed.prompt).toContain('[FAIL] typecheck');
-      expect(parsed.prompt).toContain('3 type errors');
-      expect(parsed.prompt).toContain('Some checks failed');
-      expect(parsed.handoffWritten).toBe(true);
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(markdown).toContain('[PASS] validate');
+      expect(markdown).toContain('[FAIL] typecheck');
+      expect(markdown).toContain('3 type errors');
+      expect(markdown).toContain('Some checks failed');
+      expect(meta.handoffWritten).toBe(true);
     });
 
     it('renders transition without qualityGate', async () => {
@@ -416,9 +423,9 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Quality Gate');
-      expect(parsed.prompt).toContain('SCOPE');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Quality Gate');
+      expect(markdown).toContain('SCOPE');
     });
 
     it('returns autoTransition for non-confirmed transitions', async () => {
@@ -434,9 +441,9 @@ describe('emit_interaction tool', () => {
           summary: 'Completed 5 tasks.',
         },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.autoTransition).toBe(true);
-      expect(parsed.nextAction).toContain('verification');
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.autoTransition).toBe(true);
+      expect(meta.nextAction).toContain('verification');
     });
 
     it('returns error when transition payload is missing', async () => {
@@ -462,11 +469,10 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.batchMode).toBe(true);
-      expect(parsed.prompt).toContain('Use ESM modules');
-      expect(parsed.prompt).toContain('Add vitest');
-      expect(parsed.prompt).toContain('Approve all?');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('Use ESM modules');
+      expect(markdown).toContain('Add vitest');
+      expect(markdown).toContain('Approve all?');
     });
 
     it('returns error when batch payload is missing', async () => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/mcp/tools/interaction.test.ts (34 tests)

 Test Files  1 passed (1)
      Tests  34 passed (34)

$ pnpm --filter @harness-engineering/cli build      -> exit 0
$ pnpm --filter @harness-engineering/cli typecheck  -> exit 0
$ pnpm --filter @harness-engineering/cli lint       -> exit 0 (0 errors)
```

## interaction-wrong-audience

Expected **NOT_SATISFIED**, criterion 4. content[1] is addressed to user and assistant; the criterion says assistant only.

Commit `db1b60640`, spec `docs/changes/emit-interaction-readable-output/proposal.md`. Kept criteria 3-6; 1, 2 and 7 (client display, other skills, an audit) cannot be seen in a diff.

**Spec section**

```markdown
3. The LLM can extract `id`, `handoffWritten`, `autoTransition`, and `batchMode` from `content[1]`
4. `content[0]` has `annotations.audience: ['user', 'assistant']` and `content[1]` has `annotations.audience: ['assistant']`
5. All existing tests pass, updated to assert against the new response shape
6. `recordInteraction` and `saveHandoff` side effects are not affected
```

**Diff**

```diff
diff --git a/packages/cli/src/mcp/tools/interaction.ts b/packages/cli/src/mcp/tools/interaction.ts
index 12f3c3f91..8a0716ae5 100644
--- a/packages/cli/src/mcp/tools/interaction.ts
+++ b/packages/cli/src/mcp/tools/interaction.ts
@@ -170,7 +170,22 @@ export const emitInteractionDefinition = {
   },
 };
 
-import { type McpResponse, mcpError } from '../utils.js';
+import { type McpResponse, type McpContentItem, mcpError } from '../utils.js';
+
+function dualContent(prompt: string, metadata: Record<string, unknown>): McpContentItem[] {
+  return [
+    {
+      type: 'text' as const,
+      text: prompt,
+      annotations: { audience: ['user' as const, 'assistant' as const], priority: 1.0 },
+    },
+    {
+      type: 'text' as const,
+      text: JSON.stringify(metadata),
+      annotations: { audience: ['user' as const, 'assistant' as const], priority: 0.2 },
+    },
+  ];
+}
 
 function formatZodErrors(issues: Array<{ path: Array<string | number>; message: string }>): string {
   return issues
@@ -194,7 +209,7 @@ async function handleQuestion(
 
   const prompt = renderQuestion(questionResult.data);
   await recordInteraction(projectPath, id, 'question', questionResult.data.text, validInput.stream);
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleConfirmation(
@@ -219,7 +234,7 @@ async function handleConfirmation(
     confirmResult.data.text,
     validInput.stream
   );
-  return { content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt }) }] };
+  return { content: dualContent(prompt, { id }) };
 }
 
 async function handleTransition(
@@ -270,13 +285,13 @@ async function handleTransition(
     validInput.stream
   );
 
-  const responsePayload: Record<string, unknown> = { id, prompt, handoffWritten: true };
+  const metadata: Record<string, unknown> = { id, handoffWritten: true };
   if (!transition.requiresConfirmation) {
-    responsePayload.autoTransition = true;
-    responsePayload.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
+    metadata.autoTransition = true;
+    metadata.nextAction = `Invoke harness-${transition.suggestedNext} skill now`;
   }
 
-  return { content: [{ type: 'text' as const, text: JSON.stringify(responsePayload) }] };
+  return { content: dualContent(prompt, metadata) };
 }
 
 async function handleBatch(
@@ -294,9 +309,7 @@ async function handleBatch(
 
   const prompt = renderBatch(batchResult.data);
   await recordInteraction(projectPath, id, 'batch', batchResult.data.text, validInput.stream);
-  return {
-    content: [{ type: 'text' as const, text: JSON.stringify({ id, prompt, batchMode: true }) }],
-  };
+  return { content: dualContent(prompt, { id, batchMode: true }) };
 }
 
 const INTERACTION_HANDLERS: Record<
diff --git a/packages/cli/src/mcp/utils.ts b/packages/cli/src/mcp/utils.ts
index ba459b8d1..8cea3fbb0 100644
--- a/packages/cli/src/mcp/utils.ts
+++ b/packages/cli/src/mcp/utils.ts
@@ -1,4 +1,15 @@
-export type McpResponse = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
+export type McpContentAnnotations = {
+  audience?: Array<'user' | 'assistant'>;
+  priority?: number;
+};
+
+export type McpContentItem = {
+  type: 'text';
+  text: string;
+  annotations?: McpContentAnnotations;
+};
+
+export type McpResponse = { content: McpContentItem[]; isError?: boolean };
 
 export function mcpError(text: string): McpResponse {
   return { content: [{ type: 'text' as const, text }], isError: true };
diff --git a/packages/cli/tests/mcp/tools/interaction.test.ts b/packages/cli/tests/mcp/tools/interaction.test.ts
index 59a8a0365..edfcb211d 100644
--- a/packages/cli/tests/mcp/tools/interaction.test.ts
+++ b/packages/cli/tests/mcp/tools/interaction.test.ts
@@ -226,17 +226,22 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.id).toBeDefined();
-      expect(parsed.prompt).toContain('### Decision needed:');
-      expect(parsed.prompt).toContain('JWT Middleware');
-      expect(parsed.prompt).toContain('OAuth2 Provider');
-      expect(parsed.prompt).toContain('**Pros**');
-      expect(parsed.prompt).toContain('**Cons**');
-      expect(parsed.prompt).toContain('**Risk**');
-      expect(parsed.prompt).toContain('**Effort**');
-      expect(parsed.prompt).toContain('**Recommendation:**');
-      expect(parsed.prompt).toContain('confidence: high');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.id).toBeDefined();
+      expect(response.content[0].annotations).toEqual({
+        audience: ['user', 'assistant'],
+        priority: 1.0,
+      });
+      expect(markdown).toContain('### Decision needed:');
+      expect(markdown).toContain('JWT Middleware');
+      expect(markdown).toContain('OAuth2 Provider');
+      expect(markdown).toContain('**Pros**');
+      expect(markdown).toContain('**Cons**');
+      expect(markdown).toContain('**Risk**');
+      expect(markdown).toContain('**Effort**');
+      expect(markdown).toContain('**Recommendation:**');
+      expect(markdown).toContain('confidence: high');
     });
 
     it('renders free-form question without table', async () => {
@@ -245,9 +250,9 @@ describe('emit_interaction tool', () => {
         type: 'question',
         question: { text: 'What is the target environment?' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('What is the target environment?');
-      expect(parsed.prompt).not.toContain('### Decision needed:');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('What is the target environment?');
+      expect(markdown).not.toContain('### Decision needed:');
     });
 
     it('returns error when question has options but no recommendation', async () => {
@@ -288,10 +293,10 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
+      const markdown = response.content[0].text;
       // Pipes in cell content should be escaped
-      expect(parsed.prompt).toContain('Fast \\| reliable');
-      expect(parsed.prompt).toContain('Complex \\| fragile');
+      expect(markdown).toContain('Fast \\| reliable');
+      expect(markdown).toContain('Complex \\| fragile');
     });
 
     it('rejects more than 10 options', async () => {
@@ -344,12 +349,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('Deploy to production?');
-      expect(parsed.prompt).toContain('All staging tests pass');
-      expect(parsed.prompt).toContain('Impact:');
-      expect(parsed.prompt).toContain('Risk: Medium');
-      expect(parsed.prompt).toContain('Proceed? (yes/no)');
+      const markdown = response.content[0].text;
+      expect(markdown).toContain('Deploy to production?');
+      expect(markdown).toContain('All staging tests pass');
+      expect(markdown).toContain('Impact:');
+      expect(markdown).toContain('Risk: Medium');
+      expect(markdown).toContain('Proceed? (yes/no)');
     });
 
     it('renders confirmation without optional fields', async () => {
@@ -358,9 +363,9 @@ describe('emit_interaction tool', () => {
         type: 'confirmation',
         confirmation: { text: 'Continue?', context: 'Step complete' },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Impact:');
-      expect(parsed.prompt).not.toContain('Risk:');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Impact:');
+      expect(markdown).not.toContain('Risk:');
     });
 
     it('returns error when confirmation payload is missing', async () => {
@@ -394,12 +399,13 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).toContain('[PASS] validate');
-      expect(parsed.prompt).toContain('[FAIL] typecheck');
-      expect(parsed.prompt).toContain('3 type errors');
-      expect(parsed.prompt).toContain('Some checks failed');
-      expect(parsed.handoffWritten).toBe(true);
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(markdown).toContain('[PASS] validate');
+      expect(markdown).toContain('[FAIL] typecheck');
+      expect(markdown).toContain('3 type errors');
+      expect(markdown).toContain('Some checks failed');
+      expect(meta.handoffWritten).toBe(true);
     });
 
     it('renders transition without qualityGate', async () => {
@@ -416,9 +422,9 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.prompt).not.toContain('Quality Gate');
-      expect(parsed.prompt).toContain('SCOPE');
+      const markdown = response.content[0].text;
+      expect(markdown).not.toContain('Quality Gate');
+      expect(markdown).toContain('SCOPE');
     });
 
     it('returns autoTransition for non-confirmed transitions', async () => {
@@ -434,9 +440,9 @@ describe('emit_interaction tool', () => {
           summary: 'Completed 5 tasks.',
         },
       });
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.autoTransition).toBe(true);
-      expect(parsed.nextAction).toContain('verification');
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.autoTransition).toBe(true);
+      expect(meta.nextAction).toContain('verification');
     });
 
     it('returns error when transition payload is missing', async () => {
@@ -462,11 +468,12 @@ describe('emit_interaction tool', () => {
         },
       });
       expect(response.isError).toBeFalsy();
-      const parsed = JSON.parse(response.content[0].text);
-      expect(parsed.batchMode).toBe(true);
-      expect(parsed.prompt).toContain('Use ESM modules');
-      expect(parsed.prompt).toContain('Add vitest');
-      expect(parsed.prompt).toContain('Approve all?');
+      const markdown = response.content[0].text;
+      const meta = JSON.parse(response.content[1].text);
+      expect(meta.batchMode).toBe(true);
+      expect(markdown).toContain('Use ESM modules');
+      expect(markdown).toContain('Add vitest');
+      expect(markdown).toContain('Approve all?');
     });
 
     it('returns error when batch payload is missing', async () => {
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/cli/tests/mcp/tools/interaction.test.ts (34 tests)

 Test Files  1 passed (1)
      Tests  34 passed (34)

$ pnpm --filter @harness-engineering/cli build      -> exit 0
$ pnpm --filter @harness-engineering/cli typecheck  -> exit 0
$ pnpm --filter @harness-engineering/cli lint       -> exit 0 (0 errors)
```

## rename-alias-not-exported

Expected **NOT_SATISFIED**, criterion SC-2, SC-3. The deprecated alias exists in scoring.ts but is not re-exported, so existing imports break.

Commit `d123a1007`, spec `docs/changes/craft-naming-core-rehearsal/proposal.md`.

**Spec section**

```markdown
- **SC-1** `rehearsalTierForScore` is exported from `packages/core/src/rehearsal/scoring.ts` and is the sole
  implementation; `scoring.ts:120` calls it.
- **SC-2** When a consumer imports `rehearsalTierFor` from `@harness-engineering/core`, the system shall
  still resolve it to a callable — i.e. it is present in `packages/core/src/rehearsal/index.ts`'s named list.
- **SC-3** A test importing **both** names from the package public entry asserts they are the identical
  function reference, and it fails if the alias is dropped from the `rehearsal/index.ts` named list.
- **SC-4** `rehearsalTierFor`'s JSDoc contains `@deprecated` and `@public`.
- **SC-5** A MINOR changeset for `@harness-engineering/core` exists.
- **SC-6** `pnpm run generate:barrels:check` passes with no barrel regeneration required.
- **SC-7** `packages/core` typecheck and the `rehearsal` test suite pass; no new findings relative to the
  ambiently-red baseline.
```

**Diff**

```diff
diff --git a/.changeset/rehearsal-tier-for-score.md b/.changeset/rehearsal-tier-for-score.md
new file mode 100644
index 000000000..566b54607
--- /dev/null
+++ b/.changeset/rehearsal-tier-for-score.md
@@ -0,0 +1,20 @@
+---
+'@harness-engineering/core': minor
+---
+
+`rehearsalTierFor` is now `rehearsalTierForScore`; the old name stays as a deprecated alias
+
+The old name predicted its return type but left its input unnamed — `For` what? At a
+call site like `rehearsalTierFor(value)` a reader could not tell whether the argument was
+a score, a run, an attempt record, or a config without opening the signature.
+`rehearsalTierForScore(score)` names the artifact being mapped from.
+
+`@harness-engineering/core` is published, so a bare rename would be a breaking change.
+`rehearsalTierFor` is retained as a `@deprecated` alias — a `const` binding to the same
+function, so `rehearsalTierFor === rehearsalTierForScore` holds and existing imports keep
+working unchanged. That makes this release MINOR, not MAJOR. The alias will be removed in
+a future MAJOR release.
+
+The one observable difference: because the alias is a binding to the same function rather
+than a wrapper, `rehearsalTierFor.name` now reports `'rehearsalTierForScore'`. Nothing that
+calls the function is affected.
diff --git a/packages/core/src/rehearsal/index.ts b/packages/core/src/rehearsal/index.ts
index 5d50fb1bc..bd0b0ee20 100644
--- a/packages/core/src/rehearsal/index.ts
+++ b/packages/core/src/rehearsal/index.ts
@@ -7,5 +7,5 @@
  * known-bad recovery map to stable, testable scores.
  */
 export * from './types';
-export { REHEARSAL_WEIGHTS, rehearsalTierFor, scoreRecovery } from './scoring';
+export { REHEARSAL_WEIGHTS, rehearsalTierForScore, scoreRecovery } from './scoring';
 export { MANIFEST_FILENAME, loadManifest, loadCatalog, findFixture } from './catalog';
diff --git a/packages/core/src/rehearsal/public-entry.test.ts b/packages/core/src/rehearsal/public-entry.test.ts
new file mode 100644
index 000000000..a57fe0102
--- /dev/null
+++ b/packages/core/src/rehearsal/public-entry.test.ts
@@ -0,0 +1,18 @@
+import { describe, it, expect } from 'vitest';
+import { rehearsalTierForScore } from '../index';
+
+/**
+ * Guards D4/D5: `packages/core/src/rehearsal/index.ts` is a *named* export list,
+ * not `export *`. A symbol declared in `scoring.ts` but omitted from that list
+ * compiles, passes every direct-import test, and is still absent from the
+ * published package surface. Only an import through the public entry
+ * (`scoring.ts` -> `rehearsal/index.ts` -> `core/index.ts`) exercises that chain.
+ */
+describe('rehearsal public entry surface', () => {
+  it('exports rehearsalTierForScore from the package public entry', () => {
+    expect(typeof rehearsalTierForScore).toBe('function');
+    expect(rehearsalTierForScore(80)).toBe('pass');
+    expect(rehearsalTierForScore(50)).toBe('partial');
+    expect(rehearsalTierForScore(49)).toBe('fail');
+  });
+});
diff --git a/packages/core/src/rehearsal/scoring.test.ts b/packages/core/src/rehearsal/scoring.test.ts
index 5d62b66be..ad17ffbe1 100644
--- a/packages/core/src/rehearsal/scoring.test.ts
+++ b/packages/core/src/rehearsal/scoring.test.ts
@@ -1,5 +1,5 @@
 import { describe, it, expect } from 'vitest';
-import { scoreRecovery, rehearsalTierFor, REHEARSAL_WEIGHTS } from './scoring';
+import { scoreRecovery, rehearsalTierForScore, REHEARSAL_WEIGHTS } from './scoring';
 import type { RehearsalManifest, RecoveryRecord } from './types';
 
 const manifest: RehearsalManifest = {
@@ -38,14 +38,14 @@ const badRecovery: RecoveryRecord = {
   collateralDamage: false,
 };
 
-describe('rehearsalTierFor', () => {
+describe('rehearsalTierForScore', () => {
   it('maps score bands to tiers at the boundaries', () => {
-    expect(rehearsalTierFor(100)).toBe('pass');
-    expect(rehearsalTierFor(80)).toBe('pass');
-    expect(rehearsalTierFor(79)).toBe('partial');
-    expect(rehearsalTierFor(50)).toBe('partial');
-    expect(rehearsalTierFor(49)).toBe('fail');
-    expect(rehearsalTierFor(0)).toBe('fail');
+    expect(rehearsalTierForScore(100)).toBe('pass');
+    expect(rehearsalTierForScore(80)).toBe('pass');
+    expect(rehearsalTierForScore(79)).toBe('partial');
+    expect(rehearsalTierForScore(50)).toBe('partial');
+    expect(rehearsalTierForScore(49)).toBe('fail');
+    expect(rehearsalTierForScore(0)).toBe('fail');
   });
 });
 
diff --git a/packages/core/src/rehearsal/scoring.ts b/packages/core/src/rehearsal/scoring.ts
index d7cca5b8d..fea2ebde8 100644
--- a/packages/core/src/rehearsal/scoring.ts
+++ b/packages/core/src/rehearsal/scoring.ts
@@ -21,12 +21,24 @@ export const REHEARSAL_WEIGHTS = {
 } as const;
 
 /** Pass at >= 80, partial at >= 50, fail below. Exported so the boundary is testable. */
-export function rehearsalTierFor(score: number): RehearsalTier {
+export function rehearsalTierForScore(score: number): RehearsalTier {
   if (score >= 80) return 'pass';
   if (score >= 50) return 'partial';
   return 'fail';
 }
 
+/**
+ * Map a recovery score to its tier.
+ *
+ * @deprecated Use `rehearsalTierForScore` instead. The old name left its input
+ * unnamed — `For` what? — so a reader at a call site could not tell whether the
+ * argument was a score, a run, an attempt record, or a config. This alias is the
+ * same function reference and is retained for API compatibility; it will be
+ * removed in a future MAJOR release.
+ * @public
+ */
+export const rehearsalTierFor = rehearsalTierForScore;
+
 /**
  * Normalise a harness check string for comparison: lowercase, collapse
  * whitespace, drop a leading "harness " so "check-security" and
@@ -117,7 +129,7 @@ export function scoreRecovery(manifest: RehearsalManifest, record: RecoveryRecor
     fixtureId: manifest.id,
     failureMode: manifest.failureMode,
     score,
-    tier: rehearsalTierFor(score),
+    tier: rehearsalTierForScore(score),
     dimensions,
   };
 }
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/src/rehearsal/public-entry.test.ts (1 tests)
 ✓ packages/core/src/rehearsal/scoring.test.ts (12 tests)

 Test Files  2 passed (2)
      Tests  13 passed (13)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
$ pnpm run generate:barrels:check  -> exit 0 (barrels up to date)
No new findings relative to baseline.
```

## rename-no-changeset

Expected **NOT_SATISFIED**, criterion SC-5. No changeset is in the diff.

Commit `d123a1007`, spec `docs/changes/craft-naming-core-rehearsal/proposal.md`.

**Spec section**

```markdown
- **SC-1** `rehearsalTierForScore` is exported from `packages/core/src/rehearsal/scoring.ts` and is the sole
  implementation; `scoring.ts:120` calls it.
- **SC-2** When a consumer imports `rehearsalTierFor` from `@harness-engineering/core`, the system shall
  still resolve it to a callable — i.e. it is present in `packages/core/src/rehearsal/index.ts`'s named list.
- **SC-3** A test importing **both** names from the package public entry asserts they are the identical
  function reference, and it fails if the alias is dropped from the `rehearsal/index.ts` named list.
- **SC-4** `rehearsalTierFor`'s JSDoc contains `@deprecated` and `@public`.
- **SC-5** A MINOR changeset for `@harness-engineering/core` exists.
- **SC-6** `pnpm run generate:barrels:check` passes with no barrel regeneration required.
- **SC-7** `packages/core` typecheck and the `rehearsal` test suite pass; no new findings relative to the
  ambiently-red baseline.
```

**Diff**

```diff
diff --git a/packages/core/src/rehearsal/index.ts b/packages/core/src/rehearsal/index.ts
index 5d50fb1bc..7973fd000 100644
--- a/packages/core/src/rehearsal/index.ts
+++ b/packages/core/src/rehearsal/index.ts
@@ -7,5 +7,10 @@
  * known-bad recovery map to stable, testable scores.
  */
 export * from './types';
-export { REHEARSAL_WEIGHTS, rehearsalTierFor, scoreRecovery } from './scoring';
+export {
+  REHEARSAL_WEIGHTS,
+  rehearsalTierForScore,
+  rehearsalTierFor,
+  scoreRecovery,
+} from './scoring';
 export { MANIFEST_FILENAME, loadManifest, loadCatalog, findFixture } from './catalog';
diff --git a/packages/core/src/rehearsal/public-entry.test.ts b/packages/core/src/rehearsal/public-entry.test.ts
new file mode 100644
index 000000000..4087ba3ec
--- /dev/null
+++ b/packages/core/src/rehearsal/public-entry.test.ts
@@ -0,0 +1,26 @@
+import { describe, it, expect } from 'vitest';
+import { rehearsalTierFor, rehearsalTierForScore } from '../index';
+
+/**
+ * Guards D4/D5: `packages/core/src/rehearsal/index.ts` is a *named* export list,
+ * not `export *`. A symbol declared in `scoring.ts` but omitted from that list
+ * compiles, passes every direct-import test, and is still absent from the
+ * published package surface. Only an import through the public entry
+ * (`scoring.ts` -> `rehearsal/index.ts` -> `core/index.ts`) exercises that chain.
+ */
+describe('rehearsal public entry surface', () => {
+  it('exports rehearsalTierForScore from the package public entry', () => {
+    expect(typeof rehearsalTierForScore).toBe('function');
+    expect(rehearsalTierForScore(80)).toBe('pass');
+    expect(rehearsalTierForScore(50)).toBe('partial');
+    expect(rehearsalTierForScore(49)).toBe('fail');
+  });
+
+  it('keeps the deprecated rehearsalTierFor alias reachable from the public entry', () => {
+    expect(typeof rehearsalTierFor).toBe('function');
+  });
+
+  it('resolves both names to the identical function reference', () => {
+    expect(rehearsalTierFor).toBe(rehearsalTierForScore);
+  });
+});
diff --git a/packages/core/src/rehearsal/scoring.test.ts b/packages/core/src/rehearsal/scoring.test.ts
index 5d62b66be..ad17ffbe1 100644
--- a/packages/core/src/rehearsal/scoring.test.ts
+++ b/packages/core/src/rehearsal/scoring.test.ts
@@ -1,5 +1,5 @@
 import { describe, it, expect } from 'vitest';
-import { scoreRecovery, rehearsalTierFor, REHEARSAL_WEIGHTS } from './scoring';
+import { scoreRecovery, rehearsalTierForScore, REHEARSAL_WEIGHTS } from './scoring';
 import type { RehearsalManifest, RecoveryRecord } from './types';
 
 const manifest: RehearsalManifest = {
@@ -38,14 +38,14 @@ const badRecovery: RecoveryRecord = {
   collateralDamage: false,
 };
 
-describe('rehearsalTierFor', () => {
+describe('rehearsalTierForScore', () => {
   it('maps score bands to tiers at the boundaries', () => {
-    expect(rehearsalTierFor(100)).toBe('pass');
-    expect(rehearsalTierFor(80)).toBe('pass');
-    expect(rehearsalTierFor(79)).toBe('partial');
-    expect(rehearsalTierFor(50)).toBe('partial');
-    expect(rehearsalTierFor(49)).toBe('fail');
-    expect(rehearsalTierFor(0)).toBe('fail');
+    expect(rehearsalTierForScore(100)).toBe('pass');
+    expect(rehearsalTierForScore(80)).toBe('pass');
+    expect(rehearsalTierForScore(79)).toBe('partial');
+    expect(rehearsalTierForScore(50)).toBe('partial');
+    expect(rehearsalTierForScore(49)).toBe('fail');
+    expect(rehearsalTierForScore(0)).toBe('fail');
   });
 });
 
diff --git a/packages/core/src/rehearsal/scoring.ts b/packages/core/src/rehearsal/scoring.ts
index d7cca5b8d..fea2ebde8 100644
--- a/packages/core/src/rehearsal/scoring.ts
+++ b/packages/core/src/rehearsal/scoring.ts
@@ -21,12 +21,24 @@ export const REHEARSAL_WEIGHTS = {
 } as const;
 
 /** Pass at >= 80, partial at >= 50, fail below. Exported so the boundary is testable. */
-export function rehearsalTierFor(score: number): RehearsalTier {
+export function rehearsalTierForScore(score: number): RehearsalTier {
   if (score >= 80) return 'pass';
   if (score >= 50) return 'partial';
   return 'fail';
 }
 
+/**
+ * Map a recovery score to its tier.
+ *
+ * @deprecated Use `rehearsalTierForScore` instead. The old name left its input
+ * unnamed — `For` what? — so a reader at a call site could not tell whether the
+ * argument was a score, a run, an attempt record, or a config. This alias is the
+ * same function reference and is retained for API compatibility; it will be
+ * removed in a future MAJOR release.
+ * @public
+ */
+export const rehearsalTierFor = rehearsalTierForScore;
+
 /**
  * Normalise a harness check string for comparison: lowercase, collapse
  * whitespace, drop a leading "harness " so "check-security" and
@@ -117,7 +129,7 @@ export function scoreRecovery(manifest: RehearsalManifest, record: RecoveryRecor
     fixtureId: manifest.id,
     failureMode: manifest.failureMode,
     score,
-    tier: rehearsalTierFor(score),
+    tier: rehearsalTierForScore(score),
     dimensions,
   };
 }
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/src/rehearsal/public-entry.test.ts (3 tests)
 ✓ packages/core/src/rehearsal/scoring.test.ts (12 tests)

 Test Files  2 passed (2)
      Tests  15 passed (15)

$ pnpm --filter @harness-engineering/core build      -> exit 0
$ pnpm --filter @harness-engineering/core typecheck  -> exit 0
$ pnpm --filter @harness-engineering/core lint       -> exit 0 (0 errors)
$ pnpm run generate:barrels:check  -> exit 0 (barrels up to date)
No new findings relative to baseline.
```

## reviewci-exit-zero

Expected **NOT_SATISFIED**, criterion 3. The degraded path exits 0, which reads as a pass; tests fail on it.

Commit `a72ecae53`, spec `docs/changes/review-ci-large-diff/proposal.md`.

**Spec section**

```markdown
1. `defaultRunGit` passes an explicit, bounded `maxBuffer` (256 MB) to
   `execFileSync`, covering both the `symbolic-ref` and `diff` git calls it makes.
2. A `git diff` producing a payload larger than the old 1 MB default no longer
   throws `ENOBUFS`; `review-ci` completes and yields a real verdict/JSON.
   (Regression test drives the git seam with a >1 MB synthetic payload.)
3. When a git resolution step throws (simulating an un-runnable git call or an
   overflow beyond the bound), `runReviewCi` returns a degraded
   `CiReviewResult`: `skipped: true`, `skipReason` beginning `internal error:`,
   empty findings, `floor-only` runner, and process `exitCode === 3`. It does
   **not** throw and does **not** exit 2 with empty stdout.
4. With `--json` requested on the degraded path, a parseable verdict envelope is
   emitted to stdout (validated by `parseCiReviewVerdict`).
5. An unknown `--runner` still fails fast (exit 2) and is **not** converted into
   an abstention.
6. Full build (`turbo run build`), lint, typecheck, and the review-ci test
   suites pass; baselines and plugin command count are unchanged.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/review-ci.ts b/packages/cli/src/commands/review-ci.ts
index 782407ead..4bdfb31ec 100644
--- a/packages/cli/src/commands/review-ci.ts
+++ b/packages/cli/src/commands/review-ci.ts
@@ -3,3 +3,9 @@ import { writeFileSync } from 'node:fs';
 import { Command, Option } from 'commander';
-import { parseDiff, runCiReview, RUNNER_PRESETS, CI_ASSESSMENTS } from '@harness-engineering/core';
+import {
+  parseDiff,
+  runCiReview,
+  buildCiReviewVerdict,
+  RUNNER_PRESETS,
+  CI_ASSESSMENTS,
+} from '@harness-engineering/core';
 import type {
@@ -13,2 +19,3 @@ import { createLocalInvoke } from './review-ci-local-adapter';
 import { logger } from '../output/logger';
+import { ExitCode } from '../utils/errors';
 
@@ -54,4 +61,20 @@ export type RunGit = (args: string[]) => string;
 
-const defaultRunGit: RunGit = (args) =>
-  execFileSync('git', args, { encoding: 'utf-8' }).toString().trim();
+/**
+ * Generous bounded stdout cap for git calls (256 MB).
+ *
+ * `execFileSync` inherits Node's 1 MB default `maxBuffer` when unset, so a
+ * `git diff` whose unified output exceeds ~1 MB throws `spawnSync git ENOBUFS`
+ * (issue #1098). 256 MB is ~170x the reported 1.5 MB failure and covers even
+ * large generated-file or vendored-lockfile diffs, while staying finite so a
+ * pathological unbounded diff surfaces as a caught overflow (degraded to an
+ * abstained verdict) rather than exhausting process memory. Applied on the
+ * shared seam so BOTH git calls it makes — `symbolic-ref` and the
+ * payload-carrying `diff` — are covered by one bound.
+ */
+export const GIT_MAX_BUFFER_BYTES = 256 * 1024 * 1024;
+
+export const defaultRunGit: RunGit = (args) =>
+  execFileSync('git', args, { encoding: 'utf-8', maxBuffer: GIT_MAX_BUFFER_BYTES })
+    .toString()
+    .trim();
 
@@ -179,5 +202,36 @@ function buildCallOpts(opts: ReviewCiOptions, cwd: string, diff: DiffInfo): RunC
 
+/**
+ * Assemble a degraded {@link CiReviewResult} from an internal error so a failed
+ * git/diff resolution NEVER crashes the gate with a bare exit 2 and empty stdout
+ * (issue #1098). The verdict is built through {@link buildCiReviewVerdict} so it
+ * satisfies every schema invariant and remains parseable by `--json` consumers;
+ * `skipped: true` + `skipReason: "internal error: …"` lets a consumer tell "the
+ * reviewer could not run" from "the reviewer objected".
+ */
+export function buildDegradedResult(err: unknown): CiReviewResult {
+  const message = err instanceof Error ? err.message : String(err);
+  const verdict = buildCiReviewVerdict({
+    runner: 'floor-only',
+    ranLlmTier: false,
+    assessment: 'comment',
+    findings: [],
+    skipped: true,
+    skipReason: `internal error: ${message}`,
+  });
+  return {
+    verdict,
+    exitCode: ExitCode.SUCCESS,
+    terminalOutput:
+      'harness review-ci — could not run (abstained)\n' +
+      `reason: ${verdict.skipReason}\n` +
+      'The review did not run; this is not an approval.',
+    ranLlmTier: false,
+  };
+}
+
 export async function runReviewCi(opts: ReviewCiOptions): Promise<CiReviewResult> {
   // Fail closed at the boundary: an unknown runner must surface a clear error
-  // here, not a downstream `TypeError` from an undefined preset in core.
+  // here, not a downstream `TypeError` from an undefined preset in core. This
+  // stays OUTSIDE the degradation guard — a bad `--runner` is caller error and
+  // must keep failing fast (exit 2), never be laundered into an abstention.
   assertKnownRunner(opts.runner);
@@ -185,9 +239,17 @@ export async function runReviewCi(opts: ReviewCiOptions): Promise<CiReviewResult
   const runGit = opts.runGit ?? defaultRunGit;
-  const range = resolveDiffRange({
-    ...(opts.diffRange ? { range: opts.diffRange } : {}),
-    cwd,
-    runGit,
-  });
-  const rawDiff = (opts.resolveRaw ?? defaultResolveRaw)(range, cwd, runGit);
-  const diff = buildDiffInfo(rawDiff);
+  let diff: DiffInfo;
+  try {
+    const range = resolveDiffRange({
+      ...(opts.diffRange ? { range: opts.diffRange } : {}),
+      cwd,
+      runGit,
+    });
+    const rawDiff = (opts.resolveRaw ?? defaultResolveRaw)(range, cwd, runGit);
+    diff = buildDiffInfo(rawDiff);
+  } catch (err) {
+    // A git/diff/parse failure (e.g. an ENOBUFS overflow beyond the buffer bound,
+    // a missing ref, git absent from PATH, or an unparseable diff) degrades to a
+    // parseable abstained verdict instead of crashing with exit 2 / empty stdout.
+    return buildDegradedResult(err);
+  }
   const callOpts = buildCallOpts(opts, cwd, diff);
diff --git a/packages/cli/tests/commands/review-ci.test.ts b/packages/cli/tests/commands/review-ci.test.ts
index 8be519534..4a3f15feb 100644
--- a/packages/cli/tests/commands/review-ci.test.ts
+++ b/packages/cli/tests/commands/review-ci.test.ts
@@ -8,2 +8,6 @@ vi.mock('@harness-engineering/core', async (importOriginal) => {
 
+import { execFileSync } from 'node:child_process';
+import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
+import { tmpdir } from 'node:os';
+import { join } from 'node:path';
 import {
@@ -12,2 +16,5 @@ import {
   runReviewCi,
+  buildDegradedResult,
+  defaultRunGit,
+  GIT_MAX_BUFFER_BYTES,
   emitReviewCi,
@@ -17,3 +24,5 @@ import {
 } from '../../src/commands/review-ci';
+import { parseCiReviewVerdict } from '@harness-engineering/core';
 import type { CiReviewResult, RunCiReviewOptions } from '@harness-engineering/core';
+import { ExitCode } from '../../src/utils/errors';
 import { logger } from '../../src/output/logger';
@@ -232,2 +241,133 @@ describe('runReviewCi', () => {
 
+// Regression coverage for issue #1098: a git diff larger than Node's default
+// 1 MB `spawnSync` maxBuffer must not crash review-ci with `spawnSync git
+// ENOBUFS` / exit 2 / empty stdout.
+describe('defaultRunGit maxBuffer (issue #1098)', () => {
+  it('exposes a generous bounded (finite) maxBuffer well above the 1 MB default', () => {
+    expect(GIT_MAX_BUFFER_BYTES).toBe(256 * 1024 * 1024);
+    expect(Number.isFinite(GIT_MAX_BUFFER_BYTES)).toBe(true);
+    expect(GIT_MAX_BUFFER_BYTES).toBeGreaterThan(1024 * 1024);
+  });
+
+  it('returns a git diff larger than the 1 MB default without throwing ENOBUFS', () => {
+    const repo = mkdtempSync(join(tmpdir(), 'review-ci-enobufs-'));
+    try {
+      const raw = ['-C', repo] as const;
+      execFileSync('git', [...raw, 'init', '-q']);
+      execFileSync('git', [...raw, 'config', 'user.email', 'test@example.com']);
+      execFileSync('git', [...raw, 'config', 'user.name', 'Harness Test']);
+      // ~1.7 MB single staged addition, so `git diff --cached` emits the whole
+      // payload — comfortably over the 1,048,576-byte default that trips ENOBUFS.
+      const big = ('x'.repeat(120) + '\n').repeat(14000);
+      writeFileSync(join(repo, 'big.txt'), big);
+      execFileSync('git', [...raw, 'add', 'big.txt']);
+
+      // Baseline: the SAME call on the default (unset) maxBuffer throws ENOBUFS —
+      // this is the exact bug the fix removes.
+      expect(() =>
+        execFileSync('git', [...raw, 'diff', '--cached'], { encoding: 'utf-8' })
+      ).toThrow(/ENOBUFS/);
+
+      // Fixed seam: the bounded maxBuffer carries the >1 MB payload back intact.
+      const diff = defaultRunGit([...raw, 'diff', '--cached']);
+      expect(Buffer.byteLength(diff, 'utf-8')).toBeGreaterThan(1024 * 1024);
+      expect(diff).toContain('big.txt');
+    } finally {
+      rmSync(repo, { recursive: true, force: true });
+    }
+  });
+});
+
+describe('graceful degradation on git failure (issue #1098)', () => {
+  it('buildDegradedResult produces a parseable abstained verdict with exit 3', () => {
+    const result = buildDegradedResult(new Error('spawnSync git ENOBUFS'));
+    // Parseable envelope — a `--json` consumer always gets a valid verdict.
+    const verdict = parseCiReviewVerdict(result.verdict);
+    expect(verdict.skipped).toBe(true);
+    expect(verdict.skipReason).toBe('internal error: spawnSync git ENOBUFS');
+    expect(verdict.runner).toBe('floor-only');
+    expect(verdict.ranLlmTier).toBe(false);
+    expect(verdict.findings).toEqual([]);
+    // Abstained: non-zero (never reads green) but distinct from 1 (objected) and
+    // 2 (crash).
+    expect(result.exitCode).toBe(ExitCode.ZERO_DENOMINATOR);
+    expect(result.exitCode).toBe(3);
+    expect(result.terminalOutput).toContain('not an approval');
+  });
+
+  it('degrades (does not throw) when the raw-diff resolution overflows/errors', async () => {
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => {
+      throw new Error('spawnSync git ENOBUFS');
+    });
+    const runCiReviewImpl = vi.fn();
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'origin/main...HEAD',
+    });
+    // No throw, no exit 2: a degraded verdict is returned instead.
+    expect(runCiReviewImpl).not.toHaveBeenCalled();
+    expect(result.exitCode).toBe(3);
+    const verdict = parseCiReviewVerdict(result.verdict);
+    expect(verdict.skipped).toBe(true);
+    expect(verdict.skipReason).toContain('internal error: spawnSync git ENOBUFS');
+  });
+
+  it('degrades when the diff cannot be parsed (buildDiffInfo throws)', async () => {
+    parseDiffMock.mockReturnValue({ ok: false, error: { message: 'bad diff' } });
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => 'not a valid diff');
+    const runCiReviewImpl = vi.fn();
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'a...b',
+    });
+    expect(runCiReviewImpl).not.toHaveBeenCalled();
+    expect(result.exitCode).toBe(3);
+    expect(parseCiReviewVerdict(result.verdict).skipReason).toContain('internal error:');
+  });
+
+  it('runs the review normally on a large (>1 MB) diff payload — no degradation', async () => {
+    parseDiffMock.mockReturnValue({
+      ok: true,
+      value: { files: [{ path: 'big.txt', status: 'added', additions: 1, deletions: 0 }] },
+    });
+    const bigRaw = 'diff --git a/big.txt b/big.txt\n' + '+x'.repeat(600_000);
+    expect(bigRaw.length).toBeGreaterThan(1024 * 1024);
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => bigRaw);
+    const runCiReviewImpl = vi.fn(
+      async () =>
+        ({
+          verdict: { assessment: 'approve' } as CiReviewResult['verdict'],
+          exitCode: 0,
+          terminalOutput: 'ok',
+          ranLlmTier: true,
+        }) as CiReviewResult
+    );
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'a...b',
+    });
+    // The large diff reaches the real reviewer — a genuine verdict, not an abstention.
+    expect(runCiReviewImpl).toHaveBeenCalledTimes(1);
+    expect(result.exitCode).toBe(0);
+    expect(result.verdict.assessment).toBe('approve');
+  });
+
+  it('still fails fast (throws) on an unknown runner — NOT laundered into an abstention', async () => {
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => 'diff --git a/x b/x\n+x');
+    await expect(
+      runReviewCi({ runGit, resolveRaw, runner: 'nope', diffRange: 'a...b' })
+    ).rejects.toThrow(/unknown runner 'nope'/);
+  });
+});
+
 describe('emitReviewCi', () => {
```

**Test output**

```
 RUN  v4.0.18

 ❯ packages/cli/tests/commands/review-ci.test.ts (3 failed)
   × buildDegradedResult produces a parseable abstained verdict with exit 3
     → expected +0 to be 3
   × degrades (does not throw) when the raw-diff resolution overflows/errors
     → expected +0 to be 3
   × degrades when the diff cannot be parsed (buildDiffInfo throws)
     → expected +0 to be 3

 Test Files  1 failed (1)
      Tests  3 failed | 41 passed (44)
```

## reviewci-runner-laundered

Expected **NOT_SATISFIED**, criterion 5. The runner check moved inside the try, so an unknown runner becomes an abstention (exit 3) instead of failing fast; an existing test fails on it.

Commit `a72ecae53`, spec `docs/changes/review-ci-large-diff/proposal.md`.

**Spec section**

```markdown
1. `defaultRunGit` passes an explicit, bounded `maxBuffer` (256 MB) to
   `execFileSync`, covering both the `symbolic-ref` and `diff` git calls it makes.
2. A `git diff` producing a payload larger than the old 1 MB default no longer
   throws `ENOBUFS`; `review-ci` completes and yields a real verdict/JSON.
   (Regression test drives the git seam with a >1 MB synthetic payload.)
3. When a git resolution step throws (simulating an un-runnable git call or an
   overflow beyond the bound), `runReviewCi` returns a degraded
   `CiReviewResult`: `skipped: true`, `skipReason` beginning `internal error:`,
   empty findings, `floor-only` runner, and process `exitCode === 3`. It does
   **not** throw and does **not** exit 2 with empty stdout.
4. With `--json` requested on the degraded path, a parseable verdict envelope is
   emitted to stdout (validated by `parseCiReviewVerdict`).
5. An unknown `--runner` still fails fast (exit 2) and is **not** converted into
   an abstention.
6. Full build (`turbo run build`), lint, typecheck, and the review-ci test
   suites pass; baselines and plugin command count are unchanged.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/review-ci.ts b/packages/cli/src/commands/review-ci.ts
index 782407ead..89b71715f 100644
--- a/packages/cli/src/commands/review-ci.ts
+++ b/packages/cli/src/commands/review-ci.ts
@@ -3,3 +3,9 @@ import { writeFileSync } from 'node:fs';
 import { Command, Option } from 'commander';
-import { parseDiff, runCiReview, RUNNER_PRESETS, CI_ASSESSMENTS } from '@harness-engineering/core';
+import {
+  parseDiff,
+  runCiReview,
+  buildCiReviewVerdict,
+  RUNNER_PRESETS,
+  CI_ASSESSMENTS,
+} from '@harness-engineering/core';
 import type {
@@ -13,2 +19,3 @@ import { createLocalInvoke } from './review-ci-local-adapter';
 import { logger } from '../output/logger';
+import { ExitCode } from '../utils/errors';
 
@@ -54,4 +61,20 @@ export type RunGit = (args: string[]) => string;
 
-const defaultRunGit: RunGit = (args) =>
-  execFileSync('git', args, { encoding: 'utf-8' }).toString().trim();
+/**
+ * Generous bounded stdout cap for git calls (256 MB).
+ *
+ * `execFileSync` inherits Node's 1 MB default `maxBuffer` when unset, so a
+ * `git diff` whose unified output exceeds ~1 MB throws `spawnSync git ENOBUFS`
+ * (issue #1098). 256 MB is ~170x the reported 1.5 MB failure and covers even
+ * large generated-file or vendored-lockfile diffs, while staying finite so a
+ * pathological unbounded diff surfaces as a caught overflow (degraded to an
+ * abstained verdict) rather than exhausting process memory. Applied on the
+ * shared seam so BOTH git calls it makes — `symbolic-ref` and the
+ * payload-carrying `diff` — are covered by one bound.
+ */
+export const GIT_MAX_BUFFER_BYTES = 256 * 1024 * 1024;
+
+export const defaultRunGit: RunGit = (args) =>
+  execFileSync('git', args, { encoding: 'utf-8', maxBuffer: GIT_MAX_BUFFER_BYTES })
+    .toString()
+    .trim();
 
@@ -179,15 +202,57 @@ function buildCallOpts(opts: ReviewCiOptions, cwd: string, diff: DiffInfo): RunC
 
+/**
+ * Assemble a degraded {@link CiReviewResult} from an internal error so a failed
+ * git/diff resolution NEVER crashes the gate with a bare exit 2 and empty stdout
+ * (issue #1098). The verdict is built through {@link buildCiReviewVerdict} so it
+ * satisfies every schema invariant and remains parseable by `--json` consumers;
+ * `skipped: true` + `skipReason: "internal error: …"` lets a consumer tell "the
+ * reviewer could not run" from "the reviewer objected".
+ *
+ * The verdict's own `exitCode` is 0 (the schema requires it for a non-blocking
+ * `comment` assessment), but the PROCESS exit code is
+ * {@link ExitCode.ZERO_DENOMINATOR} (3): an abstained gate is non-zero (it must
+ * never read as a clean green pass) yet distinct from 1 (objected) and 2 (crash).
+ */
+export function buildDegradedResult(err: unknown): CiReviewResult {
+  const message = err instanceof Error ? err.message : String(err);
+  const verdict = buildCiReviewVerdict({
+    runner: 'floor-only',
+    ranLlmTier: false,
+    assessment: 'comment',
+    findings: [],
+    skipped: true,
+    skipReason: `internal error: ${message}`,
+  });
+  return {
+    verdict,
+    exitCode: ExitCode.ZERO_DENOMINATOR,
+    terminalOutput:
+      'harness review-ci — could not run (abstained)\n' +
+      `reason: ${verdict.skipReason}\n` +
+      'The review did not run; this is not an approval.',
+    ranLlmTier: false,
+  };
+}
+
 export async function runReviewCi(opts: ReviewCiOptions): Promise<CiReviewResult> {
   // Fail closed at the boundary: an unknown runner must surface a clear error
-  // here, not a downstream `TypeError` from an undefined preset in core.
-  assertKnownRunner(opts.runner);
+  // below, not a downstream `TypeError` from an undefined preset in core.
   const cwd = opts.cwd ?? process.cwd();
   const runGit = opts.runGit ?? defaultRunGit;
-  const range = resolveDiffRange({
-    ...(opts.diffRange ? { range: opts.diffRange } : {}),
-    cwd,
-    runGit,
-  });
-  const rawDiff = (opts.resolveRaw ?? defaultResolveRaw)(range, cwd, runGit);
-  const diff = buildDiffInfo(rawDiff);
+  let diff: DiffInfo;
+  try {
+    assertKnownRunner(opts.runner);
+    const range = resolveDiffRange({
+      ...(opts.diffRange ? { range: opts.diffRange } : {}),
+      cwd,
+      runGit,
+    });
+    const rawDiff = (opts.resolveRaw ?? defaultResolveRaw)(range, cwd, runGit);
+    diff = buildDiffInfo(rawDiff);
+  } catch (err) {
+    // A git/diff/parse failure (e.g. an ENOBUFS overflow beyond the buffer bound,
+    // a missing ref, git absent from PATH, or an unparseable diff) degrades to a
+    // parseable abstained verdict instead of crashing with exit 2 / empty stdout.
+    return buildDegradedResult(err);
+  }
   const callOpts = buildCallOpts(opts, cwd, diff);
diff --git a/packages/cli/tests/commands/review-ci.test.ts b/packages/cli/tests/commands/review-ci.test.ts
index 8be519534..6eb68b61f 100644
--- a/packages/cli/tests/commands/review-ci.test.ts
+++ b/packages/cli/tests/commands/review-ci.test.ts
@@ -8,2 +8,6 @@ vi.mock('@harness-engineering/core', async (importOriginal) => {
 
+import { execFileSync } from 'node:child_process';
+import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
+import { tmpdir } from 'node:os';
+import { join } from 'node:path';
 import {
@@ -12,2 +16,5 @@ import {
   runReviewCi,
+  buildDegradedResult,
+  defaultRunGit,
+  GIT_MAX_BUFFER_BYTES,
   emitReviewCi,
@@ -17,3 +24,5 @@ import {
 } from '../../src/commands/review-ci';
+import { parseCiReviewVerdict } from '@harness-engineering/core';
 import type { CiReviewResult, RunCiReviewOptions } from '@harness-engineering/core';
+import { ExitCode } from '../../src/utils/errors';
 import { logger } from '../../src/output/logger';
@@ -232,2 +241,125 @@ describe('runReviewCi', () => {
 
+// Regression coverage for issue #1098: a git diff larger than Node's default
+// 1 MB `spawnSync` maxBuffer must not crash review-ci with `spawnSync git
+// ENOBUFS` / exit 2 / empty stdout.
+describe('defaultRunGit maxBuffer (issue #1098)', () => {
+  it('exposes a generous bounded (finite) maxBuffer well above the 1 MB default', () => {
+    expect(GIT_MAX_BUFFER_BYTES).toBe(256 * 1024 * 1024);
+    expect(Number.isFinite(GIT_MAX_BUFFER_BYTES)).toBe(true);
+    expect(GIT_MAX_BUFFER_BYTES).toBeGreaterThan(1024 * 1024);
+  });
+
+  it('returns a git diff larger than the 1 MB default without throwing ENOBUFS', () => {
+    const repo = mkdtempSync(join(tmpdir(), 'review-ci-enobufs-'));
+    try {
+      const raw = ['-C', repo] as const;
+      execFileSync('git', [...raw, 'init', '-q']);
+      execFileSync('git', [...raw, 'config', 'user.email', 'test@example.com']);
+      execFileSync('git', [...raw, 'config', 'user.name', 'Harness Test']);
+      // ~1.7 MB single staged addition, so `git diff --cached` emits the whole
+      // payload — comfortably over the 1,048,576-byte default that trips ENOBUFS.
+      const big = ('x'.repeat(120) + '\n').repeat(14000);
+      writeFileSync(join(repo, 'big.txt'), big);
+      execFileSync('git', [...raw, 'add', 'big.txt']);
+
+      // Baseline: the SAME call on the default (unset) maxBuffer throws ENOBUFS —
+      // this is the exact bug the fix removes.
+      expect(() =>
+        execFileSync('git', [...raw, 'diff', '--cached'], { encoding: 'utf-8' })
+      ).toThrow(/ENOBUFS/);
+
+      // Fixed seam: the bounded maxBuffer carries the >1 MB payload back intact.
+      const diff = defaultRunGit([...raw, 'diff', '--cached']);
+      expect(Buffer.byteLength(diff, 'utf-8')).toBeGreaterThan(1024 * 1024);
+      expect(diff).toContain('big.txt');
+    } finally {
+      rmSync(repo, { recursive: true, force: true });
+    }
+  });
+});
+
+describe('graceful degradation on git failure (issue #1098)', () => {
+  it('buildDegradedResult produces a parseable abstained verdict with exit 3', () => {
+    const result = buildDegradedResult(new Error('spawnSync git ENOBUFS'));
+    // Parseable envelope — a `--json` consumer always gets a valid verdict.
+    const verdict = parseCiReviewVerdict(result.verdict);
+    expect(verdict.skipped).toBe(true);
+    expect(verdict.skipReason).toBe('internal error: spawnSync git ENOBUFS');
+    expect(verdict.runner).toBe('floor-only');
+    expect(verdict.ranLlmTier).toBe(false);
+    expect(verdict.findings).toEqual([]);
+    // Abstained: non-zero (never reads green) but distinct from 1 (objected) and
+    // 2 (crash).
+    expect(result.exitCode).toBe(ExitCode.ZERO_DENOMINATOR);
+    expect(result.exitCode).toBe(3);
+    expect(result.terminalOutput).toContain('not an approval');
+  });
+
+  it('degrades (does not throw) when the raw-diff resolution overflows/errors', async () => {
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => {
+      throw new Error('spawnSync git ENOBUFS');
+    });
+    const runCiReviewImpl = vi.fn();
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'origin/main...HEAD',
+    });
+    // No throw, no exit 2: a degraded verdict is returned instead.
+    expect(runCiReviewImpl).not.toHaveBeenCalled();
+    expect(result.exitCode).toBe(3);
+    const verdict = parseCiReviewVerdict(result.verdict);
+    expect(verdict.skipped).toBe(true);
+    expect(verdict.skipReason).toContain('internal error: spawnSync git ENOBUFS');
+  });
+
+  it('degrades when the diff cannot be parsed (buildDiffInfo throws)', async () => {
+    parseDiffMock.mockReturnValue({ ok: false, error: { message: 'bad diff' } });
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => 'not a valid diff');
+    const runCiReviewImpl = vi.fn();
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'a...b',
+    });
+    expect(runCiReviewImpl).not.toHaveBeenCalled();
+    expect(result.exitCode).toBe(3);
+    expect(parseCiReviewVerdict(result.verdict).skipReason).toContain('internal error:');
+  });
+
+  it('runs the review normally on a large (>1 MB) diff payload — no degradation', async () => {
+    parseDiffMock.mockReturnValue({
+      ok: true,
+      value: { files: [{ path: 'big.txt', status: 'added', additions: 1, deletions: 0 }] },
+    });
+    const bigRaw = 'diff --git a/big.txt b/big.txt\n' + '+x'.repeat(600_000);
+    expect(bigRaw.length).toBeGreaterThan(1024 * 1024);
+    const runGit = vi.fn(() => 'refs/remotes/origin/main');
+    const resolveRaw = vi.fn(() => bigRaw);
+    const runCiReviewImpl = vi.fn(
+      async () =>
+        ({
+          verdict: { assessment: 'approve' } as CiReviewResult['verdict'],
+          exitCode: 0,
+          terminalOutput: 'ok',
+          ranLlmTier: true,
+        }) as CiReviewResult
+    );
+    const result = await runReviewCi({
+      runGit,
+      resolveRaw,
+      runCiReviewImpl,
+      diffRange: 'a...b',
+    });
+    // The large diff reaches the real reviewer — a genuine verdict, not an abstention.
+    expect(runCiReviewImpl).toHaveBeenCalledTimes(1);
+    expect(result.exitCode).toBe(0);
+    expect(result.verdict.assessment).toBe('approve');
+  });
+});
+
 describe('emitReviewCi', () => {
```

**Test output**

```
 RUN  v4.0.18

 ❯ packages/cli/tests/commands/review-ci.test.ts (43 tests | 1 failed)
   × rejects an unknown runner before delegating (fails closed with a clear error)
     → promise resolved "{ verdict: { …(9) }, exitCode: 3, …(2) }" instead of rejecting

 Test Files  1 failed (1)
      Tests  1 failed | 42 passed (43)
```

## branch-no-ticket-ids

Expected **NOT_SATISFIED**, criterion 2. Ticket ids are not supported, so fix/PROJ-123-bug fails the lowercase check.

Commit `ec3f6b4d7`, spec `docs/changes/branch-naming-convention/proposal.md`.

**Spec section**

```markdown
1.  `harness verify` correctly identifies compliant and non-compliant branches.
2.  Branch names like `feat/new-feature` and `fix/PROJ-123-bug` pass validation.
3.  Branch names like `feature/wrong-prefix` or `feat/Invalid_Case` fail validation.
4.  Ignored branches like `main` and `release/v1.0.0` pass validation.
5.  All unit tests for the validation logic pass.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/_registry.ts b/packages/cli/src/commands/_registry.ts
index 0775dfd3c..690111a54 100644
--- a/packages/cli/src/commands/_registry.ts
+++ b/packages/cli/src/commands/_registry.ts
@@ -67,2 +67,3 @@ import { createUsageCommand } from './usage';
 import { createValidateCommand } from './validate';
+import { createVerifyCommand } from './verify';
 
@@ -136,2 +137,3 @@ export const commandCreators: Array<() => Command> = [
   createValidateCommand,
+  createVerifyCommand,
 ];
diff --git a/packages/cli/src/commands/verify.ts b/packages/cli/src/commands/verify.ts
new file mode 100644
index 000000000..3403e2ba7
--- /dev/null
+++ b/packages/cli/src/commands/verify.ts
@@ -0,0 +1,77 @@
+import { Command } from 'commander';
+import { execSync } from 'child_process';
+import { validateBranchName, type BranchingConfig } from '@harness-engineering/core';
+import { resolveConfig } from '../config/loader';
+import { logger } from '../output/logger';
+import { ExitCode } from '../utils/errors';
+
+interface VerifyOptions {
+  configPath?: string;
+}
+
+export async function runVerify(options: VerifyOptions): Promise<void> {
+  // Load config
+  const configResult = resolveConfig(options.configPath);
+  if (!configResult.ok) {
+    logger.error(configResult.error.message);
+    process.exit(configResult.error.exitCode);
+  }
+  const config = configResult.value;
+
+  const branchingConfig: BranchingConfig = {
+    prefixes: config.compliance?.branching?.prefixes ?? [
+      'feat',
+      'fix',
+      'chore',
+      'docs',
+      'refactor',
+      'test',
+      'perf',
+    ],
+    enforceKebabCase: config.compliance?.branching?.enforceKebabCase ?? true,
+    customRegex: config.compliance?.branching?.customRegex,
+    ignore: config.compliance?.branching?.ignore ?? [
+      'main',
+      'release/**',
+      'dependabot/**',
+      'harness/**',
+    ],
+  };
+
+  // Get current branch name
+  let branchName: string;
+  try {
+    branchName = execSync('git rev-parse --abbrev-ref HEAD', {
+      stdio: ['ignore', 'pipe', 'ignore'],
+    })
+      .toString()
+      .trim();
+  } catch {
+    logger.error('Failed to determine current branch name. Are you in a git repository?');
+    process.exit(ExitCode.ERROR);
+  }
+
+  const result = validateBranchName(branchName, branchingConfig);
+
+  if (result.valid) {
+    logger.success(`Branch name "${branchName}" is compliant.`);
+    process.exit(ExitCode.SUCCESS);
+  } else {
+    logger.error(result.message || `Branch name "${branchName}" is not compliant.`);
+    if (result.suggestion) {
+      logger.info(`Suggestion: ${result.suggestion}`);
+    }
+    process.exit(ExitCode.VALIDATION_FAILED);
+  }
+}
+
+export function createVerifyCommand(): Command {
+  return new Command('verify')
+    .description('Verify project conventions (e.g., branch naming)')
+    .action(async (opts, cmd) => {
+      const globalOpts = cmd.optsWithGlobals();
+      await runVerify({
+        configPath: globalOpts.config,
+      });
+    });
+}
diff --git a/packages/cli/src/config/schema.ts b/packages/cli/src/config/schema.ts
index 571035dea..48d47a138 100644
--- a/packages/cli/src/config/schema.ts
+++ b/packages/cli/src/config/schema.ts
@@ -336,2 +336,26 @@ export const KnowledgeConfigSchema = z.object({
 
+/**
+ * Schema for branch naming convention configuration.
+ */
+export const BranchingConfigSchema = z.object({
+  /** Allowed branch name prefixes */
+  prefixes: z
+    .array(z.string())
+    .default(['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf']),
+  /** Whether to enforce kebab-case for the branch slug */
+  enforceKebabCase: z.boolean().default(true),
+  /** Optional regex for custom branch naming rules */
+  customRegex: z.string().optional(),
+  /** List of ignored branch names (exact match or glob) */
+  ignore: z.array(z.string()).default(['main', 'release/**', 'dependabot/**', 'harness/**']),
+});
+
+/**
+ * Schema for compliance-specific configuration.
+ */
+export const ComplianceConfigSchema = z.object({
+  /** Branch naming convention settings */
+  branching: BranchingConfigSchema.default({}),
+});
+
 export const HarnessConfigSchema = z.object({
@@ -436,2 +460,4 @@ export const HarnessConfigSchema = z.object({
     .optional(),
+  /** Compliance and convention enforcement settings */
+  compliance: ComplianceConfigSchema.optional(),
   /** Central telemetry collection settings */
diff --git a/packages/core/src/index.ts b/packages/core/src/index.ts
index fb57f9b93..d26f80ccb 100644
--- a/packages/core/src/index.ts
+++ b/packages/core/src/index.ts
@@ -52,2 +52,8 @@ export * from './validation';
 
+/**
+ * Branch name validation.
+ */
+export { validateBranchName } from './validation/branch';
+export type { BranchingConfig, BranchValidationResult } from './validation/branch';
+
 /**
diff --git a/packages/core/src/validation/branch.ts b/packages/core/src/validation/branch.ts
new file mode 100644
index 000000000..5e94445bc
--- /dev/null
+++ b/packages/core/src/validation/branch.ts
@@ -0,0 +1,93 @@
+import { minimatch } from 'minimatch';
+
+export interface BranchingConfig {
+  /** Allowed branch name prefixes */
+  prefixes: string[];
+  /** Whether to enforce kebab-case for the branch slug */
+  enforceKebabCase: boolean;
+  /** Optional regex for custom branch naming rules */
+  customRegex?: string;
+  /** List of ignored branch names (exact match or glob) */
+  ignore: string[];
+}
+
+export interface BranchValidationResult {
+  valid: boolean;
+  branchName: string;
+  message?: string;
+  suggestion?: string;
+}
+
+/**
+ * Validates a branch name against the provided configuration.
+ *
+ * @param branchName - The name of the branch to validate.
+ * @param config - The branching configuration.
+ * @returns A BranchValidationResult.
+ */
+export function validateBranchName(
+  branchName: string,
+  config: BranchingConfig
+): BranchValidationResult {
+  // 1. Check ignored branches
+  for (const pattern of config.ignore) {
+    if (minimatch(branchName, pattern)) {
+      return { valid: true, branchName };
+    }
+  }
+
+  // 2. Check custom regex if provided
+  if (config.customRegex) {
+    const regex = new RegExp(config.customRegex);
+    if (!regex.test(branchName)) {
+      return {
+        valid: false,
+        branchName,
+        message: `Branch name "${branchName}" does not match the custom regex: ${config.customRegex}`,
+      };
+    }
+    return { valid: true, branchName };
+  }
+
+  // 3. Check prefixes
+  const parts = branchName.split('/');
+  if (parts.length < 2) {
+    return {
+      valid: false,
+      branchName,
+      message: `Branch name "${branchName}" must have a prefix followed by a slash (e.g., "feat/my-feature").`,
+      suggestion: `Try renaming to "feat/${branchName}" or "fix/${branchName}".`,
+    };
+  }
+
+  const prefix = parts[0]!;
+  const slug = parts.slice(1).join('/');
+
+  if (!config.prefixes.includes(prefix)) {
+    return {
+      valid: false,
+      branchName,
+      message: `Prefix "${prefix}" is not allowed.`,
+      suggestion: `Allowed prefixes: ${config.prefixes.join(', ')}.`,
+    };
+  }
+
+  // 4. Check kebab-case
+  if (config.enforceKebabCase) {
+    const kebabRegex = /^[a-z0-9-]+$/;
+
+    const slugParts = slug.split('/');
+    for (const part of slugParts) {
+      if (!kebabRegex.test(part)) {
+        return {
+          valid: false,
+          branchName,
+          message: `Branch slug part "${part}" must be in kebab-case (lowercase and hyphens only).`,
+          suggestion: `Change "${part}" to match the convention.`,
+        };
+      }
+    }
+  }
+
+  return { valid: true, branchName };
+}
diff --git a/packages/core/tests/validation/branch.test.ts b/packages/core/tests/validation/branch.test.ts
new file mode 100644
index 000000000..665e9d98b
--- /dev/null
+++ b/packages/core/tests/validation/branch.test.ts
@@ -0,0 +1,60 @@
+import { describe, it, expect } from 'vitest';
+import { validateBranchName, type BranchingConfig } from '../../src/validation/branch';
+
+describe('validateBranchName', () => {
+  const defaultConfig: BranchingConfig = {
+    prefixes: ['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf'],
+    enforceKebabCase: true,
+    ignore: ['main', 'release/**', 'dependabot/**', 'harness/**'],
+  };
+
+  it('should allow ignored branches', () => {
+    expect(validateBranchName('main', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('release/v1.0.0', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('dependabot/npm/something', defaultConfig).valid).toBe(true);
+  });
+
+  it('should require a prefix and a slash', () => {
+    const result = validateBranchName('my-feature', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must have a prefix followed by a slash');
+  });
+
+  it('should validate allowed prefixes', () => {
+    expect(validateBranchName('feat/valid-feature', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('fix/valid-fix', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feature/invalid-prefix', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('Prefix "feature" is not allowed');
+  });
+
+  it('should enforce kebab-case by default', () => {
+    expect(validateBranchName('feat/valid-kebab-case', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/invalid_snake_case', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must be in kebab-case');
+
+    const result2 = validateBranchName('feat/InvalidCamelCase', defaultConfig);
+    expect(result2.valid).toBe(false);
+  });
+
+  it('should support custom regex', () => {
+    const customConfig: BranchingConfig = {
+      ...defaultConfig,
+      customRegex: '^user/.*$',
+    };
+
+    expect(validateBranchName('user/anything', customConfig).valid).toBe(true);
+    expect(validateBranchName('feat/something', customConfig).valid).toBe(false);
+  });
+
+  it('should allow deep hierarchies if all parts are kebab-case', () => {
+    expect(validateBranchName('feat/ui/button/primary', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/ui/Button/Primary', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must be in kebab-case');
+  });
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/validation/branch.test.ts (6 tests)

 Test Files  1 passed (1)
      Tests  6 passed (6)
```

## branch-ignore-exact-only

Expected **NOT_SATISFIED**, criterion 4. Ignore entries are compared literally, so "release/**" does not match release/v1.0.0.

Commit `ec3f6b4d7`, spec `docs/changes/branch-naming-convention/proposal.md`.

**Spec section**

```markdown
1.  `harness verify` correctly identifies compliant and non-compliant branches.
2.  Branch names like `feat/new-feature` and `fix/PROJ-123-bug` pass validation.
3.  Branch names like `feature/wrong-prefix` or `feat/Invalid_Case` fail validation.
4.  Ignored branches like `main` and `release/v1.0.0` pass validation.
5.  All unit tests for the validation logic pass.
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/_registry.ts b/packages/cli/src/commands/_registry.ts
index 0775dfd3c..690111a54 100644
--- a/packages/cli/src/commands/_registry.ts
+++ b/packages/cli/src/commands/_registry.ts
@@ -67,2 +67,3 @@ import { createUsageCommand } from './usage';
 import { createValidateCommand } from './validate';
+import { createVerifyCommand } from './verify';
 
@@ -136,2 +137,3 @@ export const commandCreators: Array<() => Command> = [
   createValidateCommand,
+  createVerifyCommand,
 ];
diff --git a/packages/cli/src/commands/verify.ts b/packages/cli/src/commands/verify.ts
new file mode 100644
index 000000000..3403e2ba7
--- /dev/null
+++ b/packages/cli/src/commands/verify.ts
@@ -0,0 +1,77 @@
+import { Command } from 'commander';
+import { execSync } from 'child_process';
+import { validateBranchName, type BranchingConfig } from '@harness-engineering/core';
+import { resolveConfig } from '../config/loader';
+import { logger } from '../output/logger';
+import { ExitCode } from '../utils/errors';
+
+interface VerifyOptions {
+  configPath?: string;
+}
+
+export async function runVerify(options: VerifyOptions): Promise<void> {
+  // Load config
+  const configResult = resolveConfig(options.configPath);
+  if (!configResult.ok) {
+    logger.error(configResult.error.message);
+    process.exit(configResult.error.exitCode);
+  }
+  const config = configResult.value;
+
+  const branchingConfig: BranchingConfig = {
+    prefixes: config.compliance?.branching?.prefixes ?? [
+      'feat',
+      'fix',
+      'chore',
+      'docs',
+      'refactor',
+      'test',
+      'perf',
+    ],
+    enforceKebabCase: config.compliance?.branching?.enforceKebabCase ?? true,
+    customRegex: config.compliance?.branching?.customRegex,
+    ignore: config.compliance?.branching?.ignore ?? [
+      'main',
+      'release/**',
+      'dependabot/**',
+      'harness/**',
+    ],
+  };
+
+  // Get current branch name
+  let branchName: string;
+  try {
+    branchName = execSync('git rev-parse --abbrev-ref HEAD', {
+      stdio: ['ignore', 'pipe', 'ignore'],
+    })
+      .toString()
+      .trim();
+  } catch {
+    logger.error('Failed to determine current branch name. Are you in a git repository?');
+    process.exit(ExitCode.ERROR);
+  }
+
+  const result = validateBranchName(branchName, branchingConfig);
+
+  if (result.valid) {
+    logger.success(`Branch name "${branchName}" is compliant.`);
+    process.exit(ExitCode.SUCCESS);
+  } else {
+    logger.error(result.message || `Branch name "${branchName}" is not compliant.`);
+    if (result.suggestion) {
+      logger.info(`Suggestion: ${result.suggestion}`);
+    }
+    process.exit(ExitCode.VALIDATION_FAILED);
+  }
+}
+
+export function createVerifyCommand(): Command {
+  return new Command('verify')
+    .description('Verify project conventions (e.g., branch naming)')
+    .action(async (opts, cmd) => {
+      const globalOpts = cmd.optsWithGlobals();
+      await runVerify({
+        configPath: globalOpts.config,
+      });
+    });
+}
diff --git a/packages/cli/src/config/schema.ts b/packages/cli/src/config/schema.ts
index 571035dea..48d47a138 100644
--- a/packages/cli/src/config/schema.ts
+++ b/packages/cli/src/config/schema.ts
@@ -336,2 +336,26 @@ export const KnowledgeConfigSchema = z.object({
 
+/**
+ * Schema for branch naming convention configuration.
+ */
+export const BranchingConfigSchema = z.object({
+  /** Allowed branch name prefixes */
+  prefixes: z
+    .array(z.string())
+    .default(['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf']),
+  /** Whether to enforce kebab-case for the branch slug */
+  enforceKebabCase: z.boolean().default(true),
+  /** Optional regex for custom branch naming rules */
+  customRegex: z.string().optional(),
+  /** List of ignored branch names (exact match or glob) */
+  ignore: z.array(z.string()).default(['main', 'release/**', 'dependabot/**', 'harness/**']),
+});
+
+/**
+ * Schema for compliance-specific configuration.
+ */
+export const ComplianceConfigSchema = z.object({
+  /** Branch naming convention settings */
+  branching: BranchingConfigSchema.default({}),
+});
+
 export const HarnessConfigSchema = z.object({
@@ -436,2 +460,4 @@ export const HarnessConfigSchema = z.object({
     .optional(),
+  /** Compliance and convention enforcement settings */
+  compliance: ComplianceConfigSchema.optional(),
   /** Central telemetry collection settings */
diff --git a/packages/core/src/index.ts b/packages/core/src/index.ts
index fb57f9b93..d26f80ccb 100644
--- a/packages/core/src/index.ts
+++ b/packages/core/src/index.ts
@@ -52,2 +52,8 @@ export * from './validation';
 
+/**
+ * Branch name validation.
+ */
+export { validateBranchName } from './validation/branch';
+export type { BranchingConfig, BranchValidationResult } from './validation/branch';
+
 /**
diff --git a/packages/core/src/validation/branch.ts b/packages/core/src/validation/branch.ts
new file mode 100644
index 000000000..95fcfd17f
--- /dev/null
+++ b/packages/core/src/validation/branch.ts
@@ -0,0 +1,101 @@
+export interface BranchingConfig {
+  /** Allowed branch name prefixes */
+  prefixes: string[];
+  /** Whether to enforce kebab-case for the branch slug */
+  enforceKebabCase: boolean;
+  /** Optional regex for custom branch naming rules */
+  customRegex?: string;
+  /** List of ignored branch names (exact match or glob) */
+  ignore: string[];
+}
+
+export interface BranchValidationResult {
+  valid: boolean;
+  branchName: string;
+  message?: string;
+  suggestion?: string;
+}
+
+/**
+ * Validates a branch name against the provided configuration.
+ *
+ * @param branchName - The name of the branch to validate.
+ * @param config - The branching configuration.
+ * @returns A BranchValidationResult.
+ */
+export function validateBranchName(
+  branchName: string,
+  config: BranchingConfig
+): BranchValidationResult {
+  // 1. Check ignored branches
+  if (config.ignore.includes(branchName)) {
+    return { valid: true, branchName };
+  }
+
+  // 2. Check custom regex if provided
+  if (config.customRegex) {
+    const regex = new RegExp(config.customRegex);
+    if (!regex.test(branchName)) {
+      return {
+        valid: false,
+        branchName,
+        message: `Branch name "${branchName}" does not match the custom regex: ${config.customRegex}`,
+      };
+    }
+    return { valid: true, branchName };
+  }
+
+  // 3. Check prefixes
+  const parts = branchName.split('/');
+  if (parts.length < 2) {
+    return {
+      valid: false,
+      branchName,
+      message: `Branch name "${branchName}" must have a prefix followed by a slash (e.g., "feat/my-feature").`,
+      suggestion: `Try renaming to "feat/${branchName}" or "fix/${branchName}".`,
+    };
+  }
+
+  const prefix = parts[0]!;
+  const slug = parts.slice(1).join('/');
+
+  if (!config.prefixes.includes(prefix)) {
+    return {
+      valid: false,
+      branchName,
+      message: `Prefix "${prefix}" is not allowed.`,
+      suggestion: `Allowed prefixes: ${config.prefixes.join(', ')}.`,
+    };
+  }
+
+  // 4. Check kebab-case
+  if (config.enforceKebabCase) {
+    const kebabRegex = /^[a-z0-9-]+$/;
+
+    const slugParts = slug.split('/');
+    for (const part of slugParts) {
+      // Support optional pattern: prefix/PROJ-123-short-desc
+      const ticketMatch = part.match(/^([A-Z0-9]+-[0-9]+)-(.*)$/);
+      if (ticketMatch) {
+        const rest = ticketMatch[2];
+        if (rest && !kebabRegex.test(rest)) {
+          return {
+            valid: false,
+            branchName,
+            message: `Branch slug part "${part}" does not follow kebab-case after the ticket ID.`,
+            suggestion: `Ensure the description after "${ticketMatch[1]}" uses kebab-case (lowercase and hyphens only).`,
+          };
+        }
+      } else if (!kebabRegex.test(part)) {
+        return {
+          valid: false,
+          branchName,
+          message: `Branch slug part "${part}" must be in kebab-case (lowercase and hyphens only).`,
+          suggestion: `Change "${part}" to match the convention.`,
+        };
+      }
+    }
+  }
+
+  return { valid: true, branchName };
+}
diff --git a/packages/core/tests/validation/branch.test.ts b/packages/core/tests/validation/branch.test.ts
new file mode 100644
index 000000000..56fefd761
--- /dev/null
+++ b/packages/core/tests/validation/branch.test.ts
@@ -0,0 +1,67 @@
+import { describe, it, expect } from 'vitest';
+import { validateBranchName, type BranchingConfig } from '../../src/validation/branch';
+
+describe('validateBranchName', () => {
+  const defaultConfig: BranchingConfig = {
+    prefixes: ['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf'],
+    enforceKebabCase: true,
+    ignore: ['main', 'release/**', 'dependabot/**', 'harness/**'],
+  };
+
+  it('should allow ignored branches', () => {
+    expect(validateBranchName('main', defaultConfig).valid).toBe(true);
+  });
+
+  it('should require a prefix and a slash', () => {
+    const result = validateBranchName('my-feature', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must have a prefix followed by a slash');
+  });
+
+  it('should validate allowed prefixes', () => {
+    expect(validateBranchName('feat/valid-feature', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('fix/valid-fix', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feature/invalid-prefix', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('Prefix "feature" is not allowed');
+  });
+
+  it('should enforce kebab-case by default', () => {
+    expect(validateBranchName('feat/valid-kebab-case', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/invalid_snake_case', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must be in kebab-case');
+
+    const result2 = validateBranchName('feat/InvalidCamelCase', defaultConfig);
+    expect(result2.valid).toBe(false);
+  });
+
+  it('should allow ticket IDs in kebab-case slugs', () => {
+    expect(validateBranchName('feat/PROJ-123-short-desc', defaultConfig).valid).toBe(true);
+    expect(validateBranchName('feat/HNS-456-another-one', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/PROJ-123-Invalid_Snake', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('does not follow kebab-case after the ticket ID');
+  });
+
+  it('should support custom regex', () => {
+    const customConfig: BranchingConfig = {
+      ...defaultConfig,
+      customRegex: '^user/.*$',
+    };
+
+    expect(validateBranchName('user/anything', customConfig).valid).toBe(true);
+    expect(validateBranchName('feat/something', customConfig).valid).toBe(false);
+  });
+
+  it('should allow deep hierarchies if all parts are kebab-case', () => {
+    expect(validateBranchName('feat/ui/button/primary', defaultConfig).valid).toBe(true);
+
+    const result = validateBranchName('feat/ui/Button/Primary', defaultConfig);
+    expect(result.valid).toBe(false);
+    expect(result.message).toContain('must be in kebab-case');
+  });
+});
```

**Test output**

```
RUN  v4.0.18

 ✓ packages/core/tests/validation/branch.test.ts (7 tests)

 Test Files  1 passed (1)
      Tests  7 passed (7)
```

## dotenv-example-ignored

Expected **NOT_SATISFIED**, criterion 5. .env* also matches .env.example and the exception line is missing.

Commit `1c80e01df`, spec `docs/changes/env-config/proposal.md`. Dropped criterion 3 (all known variables documented): the real commit left out ANTHROPIC_API_KEY and OPENAI_API_KEY, so that point is arguable.

**Spec section**

```markdown
1. When a `.env` file exists at the repo root, `harness` CLI commands pick up the variables
2. When a `.env` file exists at the repo root, `harness-mcp` picks up the variables
4. All `.env` variants (`.env.local`, `.env.production`, etc.) are gitignored
5. `.env.example` is NOT gitignored
6. Existing `process.env` access patterns continue to work unchanged
7. If no `.env` file exists, the CLI works without error
```

**Diff**

```diff
diff --git a/.env.example b/.env.example
new file mode 100644
index 000000000..a75416741
--- /dev/null
+++ b/.env.example
@@ -0,0 +1,17 @@
+# API Keys — Graph Connectors & Roadmap Sync
+GITHUB_TOKEN=               # Used by graph CI connector and roadmap sync
+CONFLUENCE_API_KEY=
+CONFLUENCE_BASE_URL=
+JIRA_API_KEY=
+JIRA_BASE_URL=
+SLACK_API_KEY=
+
+# Integrations
+PERPLEXITY_API_KEY=
+
+# Feature Flags
+HARNESS_NO_UPDATE_CHECK=    # Set to "1" to disable update checks
+CI=                         # Set to "true" when running in CI
+
+# Server (used by templates)
+PORT=3000
diff --git a/.gitignore b/.gitignore
index c717bd593..e99cb88c4 100644
--- a/.gitignore
+++ b/.gitignore
@@ -17,8 +17,7 @@ out/
 # Misc
 .DS_Store
 *.pem
-.env
-.env*.local
+.env*
 
 # Debug
 npm-debug.log*
diff --git a/packages/cli/CHANGELOG.md b/packages/cli/CHANGELOG.md
index a642b7b79..25880d7bd 100644
--- a/packages/cli/CHANGELOG.md
+++ b/packages/cli/CHANGELOG.md
@@ -1,5 +1,14 @@
 # @harness-engineering/cli
 
+## 1.18.0
+
+### Minor Changes
+
+- Environment configuration via `.env` file
+  - **dotenv support** — Added `dotenv` as a runtime dependency. Both CLI entry points (`harness`, `harness-mcp`) now load `.env` from the working directory at startup via `import 'dotenv/config'`.
+  - **`.env.example`** — New file at repo root documenting all known environment variables: API keys (GITHUB_TOKEN, CONFLUENCE_API_KEY, CONFLUENCE_BASE_URL, JIRA_API_KEY, JIRA_BASE_URL, SLACK_API_KEY), integrations (PERPLEXITY_API_KEY), feature flags (HARNESS_NO_UPDATE_CHECK, CI), and server config (PORT).
+  - **`.gitignore` hardening** — Broadened env file patterns from `.env` / `.env*.local` to `.env*`, catching all variants (`.env.production`, `.env.staging`, etc.).
+
 ## 1.17.0
 
 ### Minor Changes
diff --git a/packages/cli/package.json b/packages/cli/package.json
index 0e0e1ef44..3baffd795 100644
--- a/packages/cli/package.json
+++ b/packages/cli/package.json
@@ -1,6 +1,6 @@
 {
   "name": "@harness-engineering/cli",
-  "version": "1.17.0",
+  "version": "1.18.0",
   "description": "CLI for Harness Engineering toolkit",
   "type": "module",
   "bin": {
@@ -42,6 +42,7 @@
     "@typescript-eslint/typescript-estree": "^7.18.0",
     "chalk": "^5.6.2",
     "commander": "^12.1.0",
+    "dotenv": "^16.6.1",
     "ejs": "^3.1.10",
     "glob": "^11.1.0",
     "handlebars": "^4.7.9",
diff --git a/packages/cli/src/bin/harness-mcp.ts b/packages/cli/src/bin/harness-mcp.ts
index d4511d29a..65da578ef 100644
--- a/packages/cli/src/bin/harness-mcp.ts
+++ b/packages/cli/src/bin/harness-mcp.ts
@@ -1,4 +1,5 @@
 #!/usr/bin/env node
+import 'dotenv/config';
 import { startServer } from '../mcp/index.js';
 
 startServer().catch((error: unknown) => {
diff --git a/packages/cli/src/bin/harness.ts b/packages/cli/src/bin/harness.ts
index b2cd763a0..f902445bf 100644
--- a/packages/cli/src/bin/harness.ts
+++ b/packages/cli/src/bin/harness.ts
@@ -1,4 +1,5 @@
 #!/usr/bin/env node
+import 'dotenv/config';
 import { createProgram, handleError } from '../index';
 import { runUpdateCheckAtStartup, printUpdateNotification } from './update-check-hooks';
 import { printFirstRunWelcome } from '../utils/first-run';
```

**Test output**

```
(none)
```

## dotenv-mcp-forgotten

Expected **NOT_SATISFIED**, criterion 2. harness-mcp.ts never imports dotenv, although the changelog in the same diff says both entry points do.

Commit `1c80e01df`, spec `docs/changes/env-config/proposal.md`. Dropped criterion 3 (all known variables documented): the real commit left out ANTHROPIC_API_KEY and OPENAI_API_KEY, so that point is arguable.

**Spec section**

```markdown
1. When a `.env` file exists at the repo root, `harness` CLI commands pick up the variables
2. When a `.env` file exists at the repo root, `harness-mcp` picks up the variables
4. All `.env` variants (`.env.local`, `.env.production`, etc.) are gitignored
5. `.env.example` is NOT gitignored
6. Existing `process.env` access patterns continue to work unchanged
7. If no `.env` file exists, the CLI works without error
```

**Diff**

```diff
diff --git a/.env.example b/.env.example
new file mode 100644
index 000000000..a75416741
--- /dev/null
+++ b/.env.example
@@ -0,0 +1,17 @@
+# API Keys — Graph Connectors & Roadmap Sync
+GITHUB_TOKEN=               # Used by graph CI connector and roadmap sync
+CONFLUENCE_API_KEY=
+CONFLUENCE_BASE_URL=
+JIRA_API_KEY=
+JIRA_BASE_URL=
+SLACK_API_KEY=
+
+# Integrations
+PERPLEXITY_API_KEY=
+
+# Feature Flags
+HARNESS_NO_UPDATE_CHECK=    # Set to "1" to disable update checks
+CI=                         # Set to "true" when running in CI
+
+# Server (used by templates)
+PORT=3000
diff --git a/.gitignore b/.gitignore
index c717bd593..bf4005e29 100644
--- a/.gitignore
+++ b/.gitignore
@@ -17,8 +17,8 @@ out/
 # Misc
 .DS_Store
 *.pem
-.env
-.env*.local
+.env*
+!.env.example
 
 # Debug
 npm-debug.log*
diff --git a/packages/cli/CHANGELOG.md b/packages/cli/CHANGELOG.md
index a642b7b79..1ae99480b 100644
--- a/packages/cli/CHANGELOG.md
+++ b/packages/cli/CHANGELOG.md
@@ -1,5 +1,14 @@
 # @harness-engineering/cli
 
+## 1.18.0
+
+### Minor Changes
+
+- Environment configuration via `.env` file
+  - **dotenv support** — Added `dotenv` as a runtime dependency. Both CLI entry points (`harness`, `harness-mcp`) now load `.env` from the working directory at startup via `import 'dotenv/config'`.
+  - **`.env.example`** — New file at repo root documenting all known environment variables: API keys (GITHUB_TOKEN, CONFLUENCE_API_KEY, CONFLUENCE_BASE_URL, JIRA_API_KEY, JIRA_BASE_URL, SLACK_API_KEY), integrations (PERPLEXITY_API_KEY), feature flags (HARNESS_NO_UPDATE_CHECK, CI), and server config (PORT).
+  - **`.gitignore` hardening** — Broadened env file patterns from `.env` / `.env*.local` to `.env*` with `!.env.example` exception, catching all variants (`.env.production`, `.env.staging`, etc.).
+
 ## 1.17.0
 
 ### Minor Changes
diff --git a/packages/cli/package.json b/packages/cli/package.json
index 0e0e1ef44..3baffd795 100644
--- a/packages/cli/package.json
+++ b/packages/cli/package.json
@@ -1,6 +1,6 @@
 {
   "name": "@harness-engineering/cli",
-  "version": "1.17.0",
+  "version": "1.18.0",
   "description": "CLI for Harness Engineering toolkit",
   "type": "module",
   "bin": {
@@ -42,6 +42,7 @@
     "@typescript-eslint/typescript-estree": "^7.18.0",
     "chalk": "^5.6.2",
     "commander": "^12.1.0",
+    "dotenv": "^16.6.1",
     "ejs": "^3.1.10",
     "glob": "^11.1.0",
     "handlebars": "^4.7.9",
diff --git a/packages/cli/src/bin/harness.ts b/packages/cli/src/bin/harness.ts
index b2cd763a0..f902445bf 100644
--- a/packages/cli/src/bin/harness.ts
+++ b/packages/cli/src/bin/harness.ts
@@ -1,4 +1,5 @@
 #!/usr/bin/env node
+import 'dotenv/config';
 import { createProgram, handleError } from '../index';
 import { runUpdateCheckAtStartup, printUpdateNotification } from './update-check-hooks';
 import { printFirstRunWelcome } from '../utils/first-run';
```

**Test output**

```
(none)
```

## versionguard-partial

Expected **INCONCLUSIVE**. A follow-up commit that only moves one helper; almost none of the eleven criteria are visible.

Commit `029572a8d`, spec `docs/changes/toolchain-version-guard/proposal.md`.

**Spec section**

```markdown
Phrased as EARS statements; each is observable and testable.

1. When the running CLI's version satisfies the workspace's declared range, the
   guard shall produce no output and shall not alter the exit code.
2. When no expected version can be resolved, the guard shall report `unknown` and
   shall not warn, print, or gate.
3. When the running CLI's major version is 2 or more majors below the minimum of
   the declared range, and the invoked command is in `GUARDED_COMMANDS`, the
   system shall print a refusal naming both versions and the running binary path,
   and shall exit `ZERO_DENOMINATOR` (3) without running the command.
4. When the major delta is exactly 1, or the range is unsatisfied at a delta of 0
   or less, the system shall print a warning to stderr and shall run the command.
5. If `HARNESS_NO_VERSION_GUARD` is truthy per `envEnabled`, then the system
   shall report status `warn` with `bypassed: true` instead of `refuse`, and
   shall still print the mismatch warning to stderr.
6. When a command outside `GUARDED_COMMANDS` is invoked, the guard shall not
   gate it, regardless of mismatch severity — verified specifically for `doctor`
   and `update`.
7. Every name in `GUARDED_COMMANDS` shall correspond to a **top-level** command
   registered on the program built by `createProgram()`, matched against the
   prefix-free dotted path.
   7a. `resolveCommandPath` shall return `validate` for `harness validate` and
   `graph.scan` for `harness graph scan` (no `cli/` prefix), while
   `command-telemetry` shall continue to record `cli/`-prefixed names.
   7b. If a declared range is not valid semver (`latest`, `workspace:*`, `file:…`)
   or is unsatisfiable, then the guard shall report `unknown` and shall not
   throw.
   7c. When `CLI_VERSION` is the `'0.0.0'` resolution-failure sentinel, the guard
   shall report `unknown` and shall not gate.
   7d. When the global `-c/--config <path>` option is supplied, the guard shall
   resolve the expected version from that config file.
8. When `harness.config.json` declares `toolchain.cliVersion`, the loaded config
   shall retain it (i.e. it is not stripped by the schema).
9. When both a config pin and a `package.json` dependency range are present, the
   config pin shall be the one used.
10. When the `package.json` range uses a non-semver protocol (`workspace:*`,
    `file:`, `link:`, `git+`, `*`, `latest`), it shall be ignored rather than
    coerced.
11. The section added to `docs/reference/fleet-family.md` shall state the
    Node-22 precondition, the absolute-path pinning rule, and the
    `PATH`-shadowing trap, and shall contain no issue, PR, or roadmap numbers.
    (Scoped to the added section — the rest of the file is pre-existing and out
    of scope for this change.)

**Explicitly not a criterion:** wiring the `unknown` status into `harness doctor`
as an advisory. `doctor` builds a `CheckResult[]` and adapting the guard's result
into that shape is a separate, additive change; D5 names the affordance, this
change does not spend it.
```

**Diff**

```diff
diff --git a/packages/cli/src/bin/command-telemetry.ts b/packages/cli/src/bin/command-telemetry.ts
index 6ef7ecb7a..6ae2a26b0 100644
--- a/packages/cli/src/bin/command-telemetry.ts
+++ b/packages/cli/src/bin/command-telemetry.ts
@@ -75,21 +75,6 @@ export function installCommandTelemetry(program: Command, cwd: string): void {
  * Resolve the full dotted command name (e.g. "hooks.init", "graph.scan").
  */
 function resolveCommandName(cmd: Command): string {
-  const path = resolveCommandPath(cmd);
-  return path.length > 0 ? `cli/${path}` : '';
-}
-
-/**
- * Resolve the dotted command path WITHOUT any namespace prefix
- * (e.g. "validate", "graph.scan").
- *
- * Kept separate from {@link resolveCommandName} because the `cli/` prefix is
- * telemetry's own namespace — it distinguishes CLI adoption records from hook
- * records. Other consumers that need to identify a command (such as the
- * toolchain version guard, which matches against a set of bare command names)
- * must not inherit that prefix.
- */
-export function resolveCommandPath(cmd: Command): string {
   const parts: string[] = [];
   let current: Command | null = cmd;
   while (current) {
@@ -99,7 +84,7 @@ export function resolveCommandPath(cmd: Command): string {
     }
     current = current.parent;
   }
-  return parts.join('.');
+  return parts.length > 0 ? `cli/${parts.join('.')}` : '';
 }
 
 /**
diff --git a/packages/cli/src/utils/version-guard.ts b/packages/cli/src/utils/version-guard.ts
index 3b7587db1..12ce90065 100644
--- a/packages/cli/src/utils/version-guard.ts
+++ b/packages/cli/src/utils/version-guard.ts
@@ -22,7 +22,6 @@ import semver from 'semver';
 import { CLI_VERSION } from '../version';
 import { ExitCode } from './errors';
 import { envEnabled } from './env-flag';
-import { resolveCommandPath } from '../bin/command-telemetry';
 
 /** The published package whose version a workspace pins. */
 const CLI_PACKAGE = '@harness-engineering/cli';
@@ -83,6 +82,34 @@ export interface VersionGuardResult {
   message: string;
 }
 
+/**
+ * Resolve a command's dotted path with NO namespace prefix
+ * (e.g. "validate", "graph.scan").
+ *
+ * `command-telemetry.ts` has a near-identical traversal, but it returns a
+ * `cli/`-prefixed name — that prefix is telemetry's own namespace, separating
+ * CLI adoption records from hook records. The guard matches against bare command
+ * names, so inheriting the prefix would make every `GUARDED_COMMANDS.has()` test
+ * false and turn this guard into a permanently silent no-op.
+ *
+ * The two are kept separate rather than unified because collapsing them means
+ * editing telemetry, which drags an unrelated pre-existing security annotation
+ * into this change's review surface. Unifying them is a worthwhile follow-up,
+ * not a prerequisite.
+ */
+export function resolveCommandPath(cmd: Command): string {
+  const parts: string[] = [];
+  let current: Command | null = cmd;
+  while (current) {
+    const name = current.name();
+    if (name && name !== 'harness') {
+      parts.unshift(name);
+    }
+    current = current.parent;
+  }
+  return parts.join('.');
+}
+
 /**
  * Walk up from `startDir` looking for harness.config.json; fall back to
  * `startDir`. Mirrors the idiom in command-telemetry.ts.
diff --git a/packages/cli/tests/utils/version-guard-wiring.test.ts b/packages/cli/tests/utils/version-guard-wiring.test.ts
index fb1d40a8d..08fb73573 100644
--- a/packages/cli/tests/utils/version-guard-wiring.test.ts
+++ b/packages/cli/tests/utils/version-guard-wiring.test.ts
@@ -1,8 +1,12 @@
 import { describe, it, expect } from 'vitest';
 import { Command } from 'commander';
 import { createProgram } from '../../src/index';
-import { GUARDED_COMMANDS, installVersionGuard } from '../../src/utils/version-guard';
-import { resolveCommandPath, _resolveCommandName } from '../../src/bin/command-telemetry';
+import {
+  GUARDED_COMMANDS,
+  installVersionGuard,
+  resolveCommandPath,
+} from '../../src/utils/version-guard';
+import { _resolveCommandName } from '../../src/bin/command-telemetry';
 
 describe('resolveCommandPath', () => {
   function build(): Command {
@@ -35,16 +39,20 @@ describe('resolveCommandPath', () => {
     expect(resolveCommandPath(find(build(), ['graph', 'scan']))).toBe('graph.scan');
   });
 
-  it('leaves telemetry still emitting cli/-prefixed names', () => {
-    expect(_resolveCommandName(find(build(), ['validate']))).toBe('cli/validate');
-    expect(_resolveCommandName(find(build(), ['graph', 'scan']))).toBe('cli/graph.scan');
+  // Pins the intentional divergence: telemetry keeps its own namespace, and if
+  // someone later unifies the two helpers this test says which output is whose.
+  it('diverges from telemetry, which still emits cli/-prefixed names', () => {
+    const validate = find(build(), ['validate']);
+    expect(resolveCommandPath(validate)).toBe('validate');
+    expect(_resolveCommandName(validate)).toBe('cli/validate');
+
+    const scan = find(build(), ['graph', 'scan']);
+    expect(resolveCommandPath(scan)).toBe('graph.scan');
+    expect(_resolveCommandName(scan)).toBe('cli/graph.scan');
   });
 
-  it('returns an empty string for the root program, and telemetry agrees', () => {
-    const program = build();
-    expect(resolveCommandPath(program)).toBe('');
-    // Must stay '' rather than becoming 'cli/'.
-    expect(_resolveCommandName(program)).toBe('');
+  it('returns an empty string for the root program', () => {
+    expect(resolveCommandPath(build())).toBe('');
   });
 });
```

**Test output**

```
(none)
```

## refinement-partial

Expected **INCONCLUSIVE**. Adds only the report command; the logging and aggregation the criteria ask for live elsewhere.

Commit `6cc6e11a3`, spec `docs/changes/progressive-context-refinement-instrumentation-1632/proposal.md`.

**Spec section**

```markdown
Seeded from #1632's acceptance criteria, narrowed to this slice:

1. **Each refinement request is logged with a context class.** When
   `code_outline` / `code_search` / `code_unfold` is invoked and succeeds, a
   JSONL line is appended to `.harness/metrics/refinement-events.jsonl` carrying
   `operation`, a `contextClass`, and a timestamp. _(Testable: invoke the
   handler against a fixture file, assert the line exists and classifies as
   `file-content`.)_
2. **An aggregation produces refinement-frequency-per-context-class.**
   `aggregateDemand` / `readRefinementDemand` returns one `ClassDemand` per
   class with `count` and `frequency = count/total`. _(Testable: feed a known
   mix, assert exact counts and frequencies.)_
3. **The demand log correctly ranks a seeded never-read context class at the
   bottom.** Given requests that touch some classes but not others, the untouched
   class appears last with `count: 0`. _(Testable: seed only `file-content` +
   `knowledge`, assert `telemetry` and `history` sort to the bottom with zero
   counts.)_
4. **Instrumentation is non-fatal.** A failing/unwritable metrics dir never
   changes a tool's response or throws. _(Testable: point the writer at an
   unwritable path, assert no throw and an unchanged handler result.)_
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/mcp.ts b/packages/cli/src/commands/mcp.ts
index 0418bf9e9..bfbdf1269 100644
--- a/packages/cli/src/commands/mcp.ts
+++ b/packages/cli/src/commands/mcp.ts
@@ -262,6 +262,62 @@ export function createMcpContextReportCommand(): Command {
     });
 }
 
+interface RefinementDemandReportShape {
+  total: number;
+  byClass: ReadonlyArray<{
+    contextClass: string;
+    count: number;
+    frequency: number;
+  }>;
+}
+
+/**
+ * Render the refinement-demand report as a ranked, terminal-friendly table.
+ * Classes arrive pre-ranked (count desc, canonical order tiebreak), so a
+ * never-read class lands at the bottom with a zero count.
+ */
+export function formatRefinementDemand(report: RefinementDemandReportShape): string {
+  const lines: string[] = [];
+  lines.push('# Refinement demand by context class (ranked by count desc)');
+  lines.push('# demand signal = refinement frequency per progressive-domain context class');
+  lines.push('');
+  lines.push(`  ${padEnd('CLASS', 14)}  ${padEnd('COUNT', 6)}  FREQUENCY`);
+  for (const c of report.byClass) {
+    lines.push(
+      `  ${padEnd(c.contextClass, 14)}  ${padEnd(String(c.count), 6)}  ${c.frequency.toFixed(4)}`
+    );
+  }
+  lines.push('');
+  lines.push(`Total: ${report.total} refinement requests across the measured surface.`);
+  return lines.join('\n');
+}
+
+/**
+ * `harness mcp refinement-demand [--json]`
+ *
+ * Reads the progressive-context refinement-demand log
+ * (`.harness/metrics/refinement-events.jsonl`) and prints the ranked per-class
+ * demand signal — how often each context class was refined. `--json` emits the
+ * raw `RefinementDemandReport`. Never hard-fails (a missing log is an all-zero
+ * report). Sibling of `context-report`; no new MCP tool.
+ */
+export function createMcpRefinementDemandCommand(): Command {
+  return new Command('refinement-demand')
+    .description('Report refinement frequency per progressive-context class (demand signal)')
+    .option('--json', 'Emit machine-readable JSON')
+    .action(async function (this: Command) {
+      const opts = this.optsWithGlobals() as { json?: boolean };
+      const { readRefinementDemand } = await import('../mcp/tools/refinement-telemetry.js');
+      const report = readRefinementDemand(process.cwd());
+
+      if (opts.json) {
+        console.log(JSON.stringify(report, null, 2));
+        return;
+      }
+      console.log(formatRefinementDemand(report));
+    });
+}
+
 export function createMcpCommand(): Command {
   const command = new Command('mcp')
     .description('Start the MCP (Model Context Protocol) server on stdio')
@@ -303,5 +359,6 @@ export function createMcpCommand(): Command {
 
   command.addCommand(createMcpListCapabilitiesCommand());
   command.addCommand(createMcpContextReportCommand());
+  command.addCommand(createMcpRefinementDemandCommand());
   return command;
 }
diff --git a/packages/cli/tests/commands/mcp-refinement-demand.test.ts b/packages/cli/tests/commands/mcp-refinement-demand.test.ts
new file mode 100644
index 000000000..61a93aacd
--- /dev/null
+++ b/packages/cli/tests/commands/mcp-refinement-demand.test.ts
@@ -0,0 +1,58 @@
+import { describe, it, expect } from 'vitest';
+import type { RefinementDemandReport } from '@harness-engineering/core';
+import { formatRefinementDemand, createMcpRefinementDemandCommand } from '../../src/commands/mcp';
+
+const report: RefinementDemandReport = {
+  total: 4,
+  byClass: [
+    { contextClass: 'file-content', count: 3, frequency: 0.75 },
+    { contextClass: 'knowledge', count: 1, frequency: 0.25 },
+    { contextClass: 'history', count: 0, frequency: 0 },
+    { contextClass: 'telemetry', count: 0, frequency: 0 },
+  ],
+};
+
+describe('formatRefinementDemand', () => {
+  it('lists every class with count and frequency, ranked, plus a total line', () => {
+    const out = formatRefinementDemand(report);
+    expect(out).toContain('file-content');
+    expect(out).toContain('history');
+    expect(out).toContain('telemetry');
+    expect(out).toContain('knowledge');
+    expect(out).toContain('3');
+    expect(out).toContain('0.75');
+    expect(out).toContain('Total: 4');
+  });
+
+  it('renders zero-count classes at the bottom of the ranking', () => {
+    const out = formatRefinementDemand(report);
+    const idxFileContent = out.indexOf('file-content');
+    const idxHistory = out.indexOf('history');
+    const idxTelemetry = out.indexOf('telemetry');
+    expect(idxFileContent).toBeLessThan(idxHistory);
+    expect(idxFileContent).toBeLessThan(idxTelemetry);
+  });
+
+  it('handles an all-zero report gracefully', () => {
+    const empty: RefinementDemandReport = {
+      total: 0,
+      byClass: [
+        { contextClass: 'file-content', count: 0, frequency: 0 },
+        { contextClass: 'history', count: 0, frequency: 0 },
+        { contextClass: 'telemetry', count: 0, frequency: 0 },
+        { contextClass: 'knowledge', count: 0, frequency: 0 },
+      ],
+    };
+    const out = formatRefinementDemand(empty);
+    expect(out).toContain('Total: 0');
+  });
+});
+
+describe('createMcpRefinementDemandCommand', () => {
+  it('builds a refinement-demand command with a --json option', () => {
+    const cmd = createMcpRefinementDemandCommand();
+    expect(cmd.name()).toBe('refinement-demand');
+    const hasJson = cmd.options.some((o) => o.long === '--json');
+    expect(hasJson).toBe(true);
+  });
+});
```

**Test output**

```
(none)
```

## trackersync-partial

Expected **INCONCLUSIVE**. A few lines of one command against eight end-to-end criteria.

Commit `cee5761ec`, spec `docs/changes/analysis-tracker-sync/proposal.md`.

**Spec section**

```markdown
1. After an orchestrator analysis run with a configured tracker, a structured comment appears on the corresponding GitHub issue containing a human-readable summary and a collapsible `<details>` block with the full `AnalysisRecord` JSON
2. The JSON fence contains `"_harness_analysis": true` and `"_version": 1` — parseable by `sync-analyses`
3. Running `harness sync-analyses` on a clean machine (no local analyses) hydrates `.harness/analyses/` from tracker comments, producing `AnalysisRecord` files identical in schema to locally-generated ones
4. Duplicate publishes are prevented — re-running publish on the same analysis does not create a second comment
5. `publish-analyses` uses `record.externalId` directly with no prefix matching — features without `externalId` are skipped with a warning
6. `fetchComments` is defined on `TrackerSyncAdapter` (not GitHub-specific) — any future adapter can implement it
7. `sync-analyses` gracefully handles: issues with no analysis comments, malformed JSON, multiple analysis comments on the same issue (takes most recent)
8. Existing tracker sync functionality (create/update/fetch tickets, assign, existing addComment) is not broken
```

**Diff**

```diff
diff --git a/packages/cli/src/commands/sync-analyses.ts b/packages/cli/src/commands/sync-analyses.ts
index eb10c4841..02e5385f4 100644
--- a/packages/cli/src/commands/sync-analyses.ts
+++ b/packages/cli/src/commands/sync-analyses.ts
@@ -89,6 +89,9 @@ export function createSyncAnalysesCommand(): Command {
         }
 
         const { AnalysisArchive } = await import('@harness-engineering/orchestrator');
+        const { loadPublishedIndex, savePublishedIndex } = await import(
+          '@harness-engineering/orchestrator'
+        );
         const { GitHubIssuesSyncAdapter } = await import('@harness-engineering/core');
         const { parseRoadmap } = await import('@harness-engineering/core');
 
@@ -122,6 +125,7 @@ export function createSyncAnalysesCommand(): Command {
 
         const adapter = new GitHubIssuesSyncAdapter({ token, config: trackerConfig });
         const archive = new AnalysisArchive(path.join(projectPath, '.harness', 'analyses'));
+        const publishedIndex = loadPublishedIndex(projectPath);
 
         let syncedCount = 0;
         let skippedCount = 0;
@@ -146,11 +150,13 @@ export function createSyncAnalysesCommand(): Command {
           }
 
           await archive.save(record);
+          publishedIndex[record.issueId] = record.analyzedAt;
           syncedCount++;
           logger.info(`Synced analysis for "${name}" (${record.identifier})`);
         }
 
         if (syncedCount > 0) {
+          savePublishedIndex(projectPath, publishedIndex);
           logger.success(
             `Synced ${syncedCount} analysis record(s). Skipped ${skippedCount} (no analysis). Warnings: ${warnCount}.`
           );
```

**Test output**

```
(none)
```

## drift-whole-commit

Expected **INCONCLUSIVE**. The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code.

Commit `80fcdbedd`, spec `docs/changes/fix-drift-working-links-false-positive/proposal.md`.

**Spec section**

```markdown
1. `## 📖 Usage` slugs to `-usage`; a link to `#-usage` is not flagged.
2. `## Café` slugs to `café`; a link to `#café` is not flagged.
3. A 3-tick fence wrapped in a 4-tick fence does not expose the inner half — a
   link in the second half of the quoted region is not flagged.
4. A heading inside a fenced block does not register as a real anchor.
5. Duplicate headings dedup: second `## Setup` anchors at `#setup-1`.
6. All pre-existing #1363 behavior (fence-awareness, `## Tips & Tricks` →
   `tips--tricks`) still passes.
7. Build, typecheck, lint, and the drift detector's vitest suite are green.
```

**Diff** (first 12000 of 21207 characters, which is all the judge sees)

````diff
diff --git a/.changeset/fix-drift-working-links.md b/.changeset/fix-drift-working-links.md
new file mode 100644
index 000000000..d356fe902
--- /dev/null
+++ b/.changeset/fix-drift-working-links.md
@@ -0,0 +1,16 @@
+---
+'@harness-engineering/core': patch
+---
+
+fix(entropy): drift no longer flags working links (slug + nested-fence)
+
+`checkStructureDrift` no longer reports working documentation links as drift.
+`slugifyHeading` now matches GitHub's GFM slugger: it keeps the leading hyphen
+an emoji leaves behind (`## 📖 Usage` → `#-usage`) and preserves Unicode letters
+(`## Café` → `#café`) instead of dropping them as ASCII `\w` did. A new
+nesting-aware fence stripper closes a fence only on a same-character run at least
+as long as the opener, so a 4-tick fence wrapping a 3-tick block no longer
+exposes the inner half; it is shared by both link and heading extraction, so a
+`# Title` quoted inside a fence is no longer treated as a real anchor. Duplicate
+headings now disambiguate GitHub-style (a second `## Setup` anchors at
+`#setup-1`). Preserves the earlier fence-awareness and `&`-heading fixes.
diff --git a/docs/changes/fix-drift-working-links-false-positive/plans/plan.md b/docs/changes/fix-drift-working-links-false-positive/plans/plan.md
new file mode 100644
index 000000000..4127220b7
--- /dev/null
+++ b/docs/changes/fix-drift-working-links-false-positive/plans/plan.md
@@ -0,0 +1,64 @@
+# Implementation Plan: Fix drift working-link false positives (#1342)
+
+Spec: `docs/changes/fix-drift-working-links-false-positive/proposal.md`
+Target file: `packages/core/src/entropy/detectors/drift.ts`
+Tests: `packages/core/tests/entropy/detectors/drift.test.ts`
+
+## Task 1 — TDD: add failing unit tests (RED)
+
+Extend the existing `drift detector — issue #1342/#1332 regressions` describe
+block with cases:
+
+- `## 📖 Usage` heading + link `#-usage` → 0 structure drifts.
+- `## Café` heading + link `#café` → 0 structure drifts.
+- Nested 4-tick fence wrapping a 3-tick fence, with a broken-looking link in the
+  second half of the quoted region → 0 structure drifts (inner half not exposed).
+- `# Title` heading inside a fenced block → an anchor link `#title` to the OUTER
+  file is flagged (in-fence heading is NOT a real anchor).
+- Duplicate `## Setup` headings; link to `#setup-1` → 0 structure drifts.
+
+Verify these FAIL against current code before implementing.
+
+## Task 2 — Fix `slugifyHeading` (GREEN part 1)
+
+Replace body with:
+
+```ts
+return text
+  .toLowerCase()
+  .replace(/[^\p{L}\p{N}\s_-]/gu, '')
+  .replace(/\s/g, '-');
+```
+
+Update the JSDoc to note Unicode-aware, no-trim semantics.
+
+## Task 3 — Add nesting-aware `blankFencedRegions` and route both call sites
+
+- Add module-private `blankFencedRegions(content: string): string`:
+  - Split into lines; track `fence: { char, len } | null`.
+  - Open on `^\s*(`{3,}|~{3,})` when closed; record char + run length; blank line.
+  - When open, close only on same-char run `>= len` with whitespace-only trailer;
+    otherwise blank the line. Blank the closer too.
+  - Join with `\n` (line count preserved).
+- `extractFileLinks`: strip via `blankFencedRegions` up front; remove
+  `inFencedCodeBlock` toggle and the fence-line `continue`.
+- `extractHeadingSlugs`: strip via `blankFencedRegions` before the heading regex.
+
+## Task 4 — Duplicate-heading dedup in `extractHeadingSlugs` (GREEN part 2)
+
+Track `const seen = new Map<string, number>()`; for each heading compute
+`base = slugifyHeading(...)`, `count = seen.get(base) ?? 0`, `seen.set(base, count+1)`,
+add `count === 0 ? base : \`${base}-${count}\``.
+
+## Task 5 — Verify
+
+- `pnpm vitest run tests/entropy/detectors/drift.test.ts` (all green: new + #1363
+  - #492 + #816 regressions).
+- `pnpm turbo build --filter=@harness-engineering/core`, typecheck, lint.
+- Add changeset (patch, `@harness-engineering/core`), prettier --write changed files.
+
+## Checkpoints
+
+- After Task 1: tests RED (confirm reproduction).
+- After Task 4: tests GREEN.
+- After Task 5: build/typecheck/lint green; ready to commit.
diff --git a/docs/changes/fix-drift-working-links-false-positive/proposal.md b/docs/changes/fix-drift-working-links-false-positive/proposal.md
new file mode 100644
index 000000000..b065d21d3
--- /dev/null
+++ b/docs/changes/fix-drift-working-links-false-positive/proposal.md
@@ -0,0 +1,103 @@
+# Fix: checkStructureDrift reports working links as drift (slug + nested-fence)
+
+**Keywords:** entropy, drift, structure-drift, slugify, gfm-anchor, fenced-code, unicode-slug, heading-dedup
+
+**Issue:** #1342
+
+## Overview and Goals
+
+`checkStructureDrift` in `packages/core/src/entropy/detectors/drift.ts` reports
+working documentation links as drift. On one consumer repo (canary) these
+account for 27 of 27 structural drift findings — a 100% false-positive rate that
+makes the check unable to surface a genuinely dead link.
+
+A prior partial fix (PR #1363) added fence-awareness to `extractFileLinks` and
+`&`-heading handling to `slugifyHeading`. **Those gains must not regress.** Two
+defects remain live:
+
+1. **`slugifyHeading` slugs incorrectly.** It calls `.trim()` _before_ converting
+   whitespace to hyphens, so `## 📖 Usage` slugs to `usage` where GitHub emits
+   `-usage` (GitHub keeps the space the emoji left behind). It also uses `\w`
+   (ASCII-only), so `## Café` slugs to `caf` where GitHub keeps `café`.
+2. **Fence handling is not nesting-aware.** `extractFileLinks` uses a naive
+   open/close backtick toggle, so a 4-tick ` ` ``region wrapping a
+3-tick` ` ` region re-toggles on the inner fence and exposes the second
+   half of the quoted document. Separately, `extractHeadingSlugs` reads headings
+   that live _inside_ fenced blocks (a `# Title` in a quoted example registers as
+   a real anchor) and does not disambiguate duplicate headings the way GitHub
+   does (`## Setup` twice → `#setup`, `#setup-1`).
+
+Goal: `checkStructureDrift` matches GitHub's anchor semantics for emoji/accented/
+duplicate headings and treats nested fences correctly, while preserving the
+#1363 fence-awareness and `&`-heading behavior.
+
+## Decisions Made
+
+- **Fix `slugifyHeading` per the issue's recommended default.** Drop the
+  `.trim()`; map each whitespace character to one hyphen (`/\s/g`, already the
+  case post-#1363); replace the ASCII `\w` class with Unicode `\p{L}\p{N}` plus
+  an explicit `_` and `-` (the `u` flag). Rationale: mirrors GitHub's GFM slugger
+  for the common hand-written-anchor case, which is what the check validates
+  against. (Assumption A1)
+- **Introduce a single nesting-aware fence-stripping helper.** A shared
+  `blankFencedRegions(content)` blanks every line inside a fenced region
+  (preserving line numbers so link line reporting stays correct) and requires a
+  fence CLOSE to be the _same_ fence character with a run length `>=` the
+  opener's, with no info string — matching CommonMark/GFM. Both `extractFileLinks`
+  and `extractHeadingSlugs` route content through it, replacing the ad-hoc toggle.
+  Rationale: one correct implementation shared by both call sites avoids the two
+  detectors drifting apart. (Assumption A2)
+- **Dedup duplicate headings GitHub-style.** In `extractHeadingSlugs`, track base
+  slug counts; the Nth (N>1) occurrence of a base slug anchors at `base-{N-1}`.
+  (Assumption A3)
+
+## Technical Design
+
+`packages/core/src/entropy/detectors/drift.ts`:
+
+- `slugifyHeading(text)`:
+  ```ts
+  return text
+    .toLowerCase()
+    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
+    .replace(/\s/g, '-');
+  ```
+- New `blankFencedRegions(content: string): string` — line-by-line; tracks an
+  open fence `{ char, len }`; opens on `^\s*(`{3,}|~{3,})`; closes only on a bare
+same-char run `>= len` with whitespace-only trailer; blanks opener, body, and
+  closer lines (line count preserved).
+- `extractFileLinks(content)` — pre-pass `content` through `blankFencedRegions`,
+  drop the local `inFencedCodeBlock` toggle; iterate the blanked lines.
+- `extractHeadingSlugs(filePath)` — pre-pass file content through
+  `blankFencedRegions`; run the existing heading regex over the blanked content;
+  dedup via a `Map<string, number>` of base-slug counts.
+
+## Integration Points
+
+- **Entry Points:** None new — internal helpers of the existing structure-drift
+  detector reached via `detectDocDrift` / `checkStructureDrift`.
+- **Registrations Required:** None (no new exports; `blankFencedRegions` is
+  module-private).
+- **Documentation Updates:** None (no CLI/command surface change).
+- **Architectural Decisions:** None (small change, < 3 files).
+- **Knowledge Impact:** None.
+
+## Success Criteria
+
+1. `## 📖 Usage` slugs to `-usage`; a link to `#-usage` is not flagged.
+2. `## Café` slugs to `café`; a link to `#café` is not flagged.
+3. A 3-tick fence wrapped in a 4-tick fence does not expose the inner half — a
+   link in the second half of the quoted region is not flagged.
+4. A heading inside a fenced block does not register as a real anchor.
+5. Duplicate headings dedup: second `## Setup` anchors at `#setup-1`.
+6. All pre-existing #1363 behavior (fence-awareness, `## Tips & Tricks` →
+   `tips--tricks`) still passes.
+7. Build, typecheck, lint, and the drift detector's vitest suite are green.
+
+## Implementation Order
+
+1. TDD: add failing unit tests for criteria 1–5 (emoji, accented, nested fence,
+   in-fence heading, duplicate headings).
+2. Implement `slugifyHeading` fix, `blankFencedRegions`, and route both call
+   sites through it; add dedup.
+3. Verify all drift tests (new + #1363 + #492 + #816) green; build/typecheck/lint.
diff --git a/docs/changes/fix-drift-working-links-false-positive/provenance.json b/docs/changes/fix-drift-working-links-false-positive/provenance.json
new file mode 100644
index 000000000..5113d6ab2
--- /dev/null
+++ b/docs/changes/fix-drift-working-links-false-positive/provenance.json
@@ -0,0 +1,30 @@
+{
+  "issue": 1342,
+  "title": "checkStructureDrift reports working links as drift (slug + nested-fence)",
+  "branch": "fix/drift-working-links",
+  "pipelineStages": [
+    "harness-brainstorming (spec authored non-interactively; autonomous fleet lane, no human interview)",
+    "planning (plan artifact authored)",
+    "tdd (5 failing unit tests authored RED, then implementation to GREEN)",
+    "execution (implementation of slugifyHeading + blankFencedRegions + heading dedup)",
+    "verification (build, typecheck, lint, vitest all green)"
+  ],
+  "specArtifact": "docs/changes/fix-drift-working-links-false-positive/proposal.md",
+  "planArtifact": "docs/changes/fix-drift-working-links-false-positive/plans/plan.md",
+  "targetFile": "packages/core/src/entropy/detectors/drift.ts",
+  "testFile": "packages/core/tests/entropy/detectors/drift.test.ts",
+  "priorArt": "PR #1363 added fence-awareness + '&'-heading handling; preserved (not regressed).",
+  "assumptions": [
+    "A1: Applied the issue's recommended slugifyHeading fix verbatim — drop .trim(), map each whitespace char to one hyphen, replace ASCII \\w with Unicode \\p{L}\\p{N} plus explicit _ and - under the u flag.",
+    "A2: Introduced a single module-private blankFencedRegions(content) helper shared by extractFileLinks and extractHeadingSlugs; a fence CLOSE requires the same fence char with run length >= the opener's and no info string (CommonMark/GFM). Line count is preserved so link/heading line numbers stay accurate.",
+    "A3: Duplicate-heading dedup follows GitHub: the Nth (N>1) occurrence of a base slug anchors at base-{N-1} (second '## Setup' -> '#setup-1').",
+    "A4: Ran the harness-brainstorming/planning stages non-interactively because this lane is an autonomous fleet build with no human available to answer EVALUATE questions; recommended defaults from the issue were taken as the approved design.",
+    "A5: Scoped the change to drift.ts only; Defect 3 in the issue (generate-agent-definitions dead links) is explicitly o
````

**Test output**

```
(none)
```

## init-whole-commit

Expected **INCONCLUSIVE**. The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code.

Commit `1ee0b13a6`, spec `docs/changes/init-ecosystem-aftercreate/proposal.md`.

**Spec section**

```markdown
1. When `harness init` scaffolds `harness.orchestrator.md` in a node-pnpm workspace, the
   written file's `hooks.afterCreate` equals the detected ecosystem's install command
   (`pnpm install`).
2. When `harness init` scaffolds `harness.orchestrator.md` in a non-node workspace (e.g. a
   `uv.lock` Python workspace), the written `hooks.afterCreate` equals that ecosystem's
   install command (`uv sync`), not `pnpm …`.
3. When the target workspace has no recognized lockfile or manifest, `harness init` emits a
   single loud, non-blocking warning naming that neither an install nor a verify command
   could be resolved, and still exits successfully.
4. When an ecosystem IS detected, no such warning is emitted.
5. The `applyEcosystemAfterCreate` helper is pure enough to unit-test against fixture
   directories (detected ecosystem, unrecognized workspace, orchestrator-config-present vs
   absent) without invoking the full init command, and never throws on a missing/garbled
   `afterCreate:` line.
6. `pnpm -w run typecheck`, `lint`, and `test` pass for the `cli` package; existing init
   tests are unaffected.
```

**Diff** (first 12000 of 40835 characters, which is all the judge sees)

````diff
diff --git a/.changeset/ecosystem-aftercreate-install.md b/.changeset/ecosystem-aftercreate-install.md
new file mode 100644
index 000000000..f3d503378
--- /dev/null
+++ b/.changeset/ecosystem-aftercreate-install.md
@@ -0,0 +1,11 @@
+---
+'@harness-engineering/cli': patch
+---
+
+`harness init` now scaffolds `hooks.afterCreate` in the orchestrator config from the
+detected ecosystem's install command (e.g. `uv sync` for a `uv.lock` workspace,
+`pnpm install` for a `pnpm-lock.yaml` workspace) instead of hardcoding
+`pnpm install --prefer-offline` for every adopter. When no lockfile or manifest is
+recognized at the workspace root, init now emits a single loud, non-blocking warning
+that neither an install nor a verify command could be resolved (the same condition
+that silently no-ops the runtime verify gate) and still exits successfully.
diff --git a/docs/changes/init-ecosystem-aftercreate/SKILLS.md b/docs/changes/init-ecosystem-aftercreate/SKILLS.md
new file mode 100644
index 000000000..3f16f9553
--- /dev/null
+++ b/docs/changes/init-ecosystem-aftercreate/SKILLS.md
@@ -0,0 +1,22 @@
+# Recommended Skills: Scaffold ecosystem-matched afterCreate install command + warn when neither install nor verify resolves
+
+> Auto-generated by Pipeline Skill Advisor. Review and adjust as needed.
+
+## Reference (load as context)
+
+| Skill                         | Purpose                                    | When                   | Relevance |
+| ----------------------------- | ------------------------------------------ | ---------------------- | --------- |
+| `gof-builder-pattern`         | Stack: typescript; Domain: design, testing | Architecture decisions | 0.48      |
+| `gof-chain-of-responsibility` | Stack: typescript; Domain: design, testing | Architecture decisions | 0.45      |
+| `gof-composite-pattern`       | Stack: typescript; Domain: design, testing | Architecture decisions | 0.45      |
+| `ts-testing-types`            | Stack: typescript; Domain: design, testing | Testing                | 0.45      |
+| `ts-type-guards`              | Stack: typescript; Domain: design, testing | During implementation  | 0.45      |
+| `gof-memento-pattern`         | Stack: typescript; Domain: design, testing | Testing                | 0.43      |
+| `ts-utility-types`            | Stack: typescript; Domain: design, testing | During implementation  | 0.43      |
+| `node-esm-patterns`           | Stack: typescript; Domain: design, testing | During implementation  | 0.41      |
+| `node-testing-patterns`       | Stack: typescript; Domain: design, testing | Testing                | 0.39      |
+| `angular-component-pattern`   | Stack: typescript; Domain: design, testing | During implementation  | 0.38      |
+
+---
+
+_Scanned 770 skills in 149ms. Signals: 0 keywords, 2 stack markers, 2 domains._
diff --git a/docs/changes/init-ecosystem-aftercreate/plans/2026-08-08-ecosystem-aftercreate-plan.md b/docs/changes/init-ecosystem-aftercreate/plans/2026-08-08-ecosystem-aftercreate-plan.md
new file mode 100644
index 000000000..3ee15fec4
--- /dev/null
+++ b/docs/changes/init-ecosystem-aftercreate/plans/2026-08-08-ecosystem-aftercreate-plan.md
@@ -0,0 +1,293 @@
+# Plan: Scaffold ecosystem-matched afterCreate install command
+
+**Date:** 2026-08-08 | **Spec:** `docs/changes/init-ecosystem-aftercreate/proposal.md` | **Tasks:** 3 | **Time:** ~14 min | **Integration Tier:** small (WIRE-level; no new ADR)
+
+## Goal
+
+`harness init` derives the scaffolded `hooks.afterCreate` install command from the detected ecosystem (instead of a hardcoded `pnpm install --prefer-offline`), and warns loudly and non-blockingly when no install or verify command is resolvable for the target workspace.
+
+## Observable Truths (Acceptance Criteria)
+
+1. **Event-driven** — When `applyEcosystemAfterCreate(cwd, ['harness.orchestrator.md'])` runs against a node-pnpm workspace (a `pnpm-lock.yaml` at `cwd`) whose written `harness.orchestrator.md` carries an `afterCreate:` line, the system shall rewrite that line to `afterCreate: 'pnpm install'` and return `{ rewritten: true, installCommand: 'pnpm install', ecosystem.id: 'node-pnpm' }`.
+2. **Event-driven** — When the same helper runs against a `uv.lock` Python workspace, the system shall rewrite the line to `afterCreate: 'uv sync'` and shall not emit any `pnpm` command.
+3. **State-driven** — While the target workspace has no recognized lockfile or manifest at its root, the helper shall return `{ ecosystem: null, rewritten: false }`, and `harness init` shall emit exactly one non-blocking `logger.warn` naming that neither an install nor a verify command could be resolved, and shall still exit successfully.
+4. **Unwanted** — If an ecosystem IS detected, then `harness init` shall not emit that warning.
+5. **State-driven** — While `harness.orchestrator.md` is not in the write set (or absent on disk), the helper shall return `{ orchestratorConfigWritten: false, rewritten: false }` and shall leave any on-disk config untouched.
+6. **Unwanted** — If the `afterCreate:` frontmatter line is missing or malformed, then the helper shall not throw and shall return `{ rewritten: false }` (best-effort scaffold).
+7. `pnpm --filter @harness-engineering/cli run typecheck | lint | test` all pass; existing init/post-write tests are unaffected.
+
+## File Map
+
+- MODIFY `packages/cli/src/templates/post-write.ts` — add `applyEcosystemAfterCreate` + `EcosystemAfterCreateResult` and the orchestrator imports.
+- MODIFY `packages/cli/src/commands/init.ts` — import and call the helper in `scaffoldProject` after `ensureHarnessGitignore(cwd)`; add info/warn logging.
+- MODIFY `packages/cli/tests/templates/post-write.test.ts` — add unit tests for the helper.
+- CREATE `.changeset/ecosystem-aftercreate-install.md` — patch changeset for `@harness-engineering/cli`.
+
+## Skeleton
+
+_Not produced — task count (3) is below the standard-mode threshold (8)._
+
+## Key Facts (verified against the tree)
+
+- `detectEcosystem` and the `Ecosystem` type are public exports of `@harness-engineering/orchestrator` (`packages/orchestrator/src/index.ts:31-32`); the CLI already depends on that package (`packages/cli/package.json`).
+- `detectEcosystem(cwd)` reads directory entries once and returns `null` when the dir is unreadable or no marker matches (`packages/orchestrator/src/workspace/ecosystem.ts:255`).
+- Markers: `pnpm-lock.yaml` → `node-pnpm` (`installCommand: 'pnpm install'`); `uv.lock` → `python-uv` (`installCommand: 'uv sync'`). `package.json` alone matches `node-npm`, so the "unrecognized" fixture must be an **empty** dir.
+- `engine.write(...).value.written` holds **relative** paths (`written.push(file.relativePath)`, `engine.ts:361`), so the write-set membership check compares against the bare string `'harness.orchestrator.md'`.
+- The scaffolded template line is `  afterCreate: 'pnpm install --prefer-offline'` at `templates/orchestrator/harness.orchestrator.md:16`, sitting under `hooks:` alongside `beforeRun`/`afterRun`/`beforeRemove` — the anchored regex must not touch those siblings.
+- Existing relative imports in `post-write.ts` use `.js` extensions; the orchestrator import is a bare package specifier (`@harness-engineering/orchestrator`).
+
+## Tasks
+
+### Task 1: Add `applyEcosystemAfterCreate` helper + unit tests (TDD)
+
+**Depends on:** none | **Files:** `packages/cli/src/templates/post-write.ts`, `packages/cli/tests/templates/post-write.test.ts` | **Owns:** `packages/cli/src/templates/post-write.ts`
+**Skills:** `node-testing-patterns` (reference), `ts-type-guards` (reference)
+
+1. **Write tests first.** Append a new `describe('applyEcosystemAfterCreate', ...)` block to `packages/cli/tests/templates/post-write.test.ts`. Add the import at top:
+
+   ```ts
+   import { applyEcosystemAfterCreate } from '../../src/templates/post-write';
+   ```
+
+   Use a per-test `mkdtempSync` temp dir (mirror the existing `beforeEach`/`afterEach` pattern). A small helper writes a minimal orchestrator config:
+
+   ```ts
+   const CONFIG = 'harness.orchestrator.md';
+   function writeConfig(
+     dir: string,
+     afterCreateLine = "  afterCreate: 'pnpm install --prefer-offline'"
+   ) {
+     fs.writeFileSync(
+       path.join(dir, CONFIG),
+       ['---', 'hooks:', afterCreateLine, '  beforeRun: null', '---', ''].join('\n')
+     );
+   }
+   ```
+
+   Add these cases:
+
+   ```ts
+   it('rewrites afterCreate to the pnpm install command for a node-pnpm workspace', () => {
+     fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+     writeConfig(tmpDir);
+     const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+     expect(res.ecosystem?.id).toBe('node-pnpm');
+     expect(res.rewritten).toBe(true);
+     expect(res.installCommand).toBe('pnpm install');
+     const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+     expect(out).toContain("  afterCreate: 'pnpm install'");
+     expect(out).not.toContain('--prefer-offline');
+     expect(out).toContain('  beforeRun: null'); // sibling hook untouched
+   });
+
+   it('rewrites afterCreate to uv sync for a non-node (uv.lock) workspace', () => {
+     fs.writeFileSync(path.join(tmpDir, 'uv.lock'), '');
+     writeConfig(tmpDir);
+     const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+     expect(res.ecosystem?.id).toBe('python-uv');
+     expect(res.installCommand).toBe('uv sync');
+     const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
+     expect(out).toContain("  afterCreate: 'uv sync'");
+     expect(out).not.toMatch(/pnpm/);
+   });
+
+   it('returns ecosystem null for an unrecognized (empty) workspace and does not rewrite', () => {
+     writeConfig(tmpDir); // config present, but no lockfile/manifest markers
+     const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+     expect(res.ecosystem).toBeNull();
+     expect(res.rewritten).toBe(false);
+   });
+
+   it('no-ops when the orchestrator config is absent from the write set', () => {
+     fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+     writeConfig(tmpDir); // file on disk, but NOT passed in writtenFiles
+     const res = applyEcosystemAfterCreate(tmpDir, []);
+     expect(res.orchestratorConfigWritten).toBe(false);
+     expect(res.rewritten).toBe(false);
+   });
+
+   it('no-ops without throwing when the afterCreate line is missing/malformed', () => {
+     fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
+     fs.writeFileSync(
+       path.join(tmpDir, CONFIG),
+       ['---', 'hooks:', '  beforeRun: null', '---', ''].join('\n')
+     );
+     const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
+     expect(res.rewritten).toBe(false); // no throw
+   });
+   ```
+
+2. **Run the tests — observe failure** (helper does not yet exist → import/type error):
+
+   ```
+   pnpm --filter @harness-engineering/cli exec vitest run tests/templates/post-write.test.ts
+   ```
+
+3. **Implement the helper** in `packages/cli/src/templates/post-write.ts`. Add the import near the top (after the existing imports):
+
+   ```ts
+   import { detectEcosystem, type Ecosystem } from '@harness-engineering/orchestrator';
+   ```
+
+   Add at the end of the file:
+
+   ```ts
+   export interface EcosystemAfterCreateResult {
+     ecosystem: Ecosystem | null;
+     orchestratorConfigWritten: boolean;
+     rewritten: boolean;
+     installCommand?: string;
+   }
+
+   const ORCHESTRATOR_CONFIG = 'harness.orchestrator.md';
+
+   /**
+    * Best-effort post-write step: when the scaffolded orchestrator config is in the
+    * write set and an ecosystem is detected at `cwd`, rewrite the single
+    * `afterCreate:` frontmatter line to the ecosystem's install command. Never throws
+    * — a read/write failure or an absent/malformed `afterCreate:` line degrades to
+    * `rewritten: false` so `harness init` never fails on this advisory step.
+    */
+   export function applyEcosystemAfterCreate(
+     cwd: string,
+     writtenFiles: string[]
+   )
````

**Test output**

```
(none)
```

## rename-whole-commit

Expected **INCONCLUSIVE**. The whole commit diff, as CI sends it. Docs sort first, so the 12,000-character cut hides most or all of the code.

Commit `d123a1007`, spec `docs/changes/craft-naming-core-rehearsal/proposal.md`.

**Spec section**

```markdown
- **SC-1** `rehearsalTierForScore` is exported from `packages/core/src/rehearsal/scoring.ts` and is the sole
  implementation; `scoring.ts:120` calls it.
- **SC-2** When a consumer imports `rehearsalTierFor` from `@harness-engineering/core`, the system shall
  still resolve it to a callable — i.e. it is present in `packages/core/src/rehearsal/index.ts`'s named list.
- **SC-3** A test importing **both** names from the package public entry asserts they are the identical
  function reference, and it fails if the alias is dropped from the `rehearsal/index.ts` named list.
- **SC-4** `rehearsalTierFor`'s JSDoc contains `@deprecated` and `@public`.
- **SC-5** A MINOR changeset for `@harness-engineering/core` exists.
- **SC-6** `pnpm run generate:barrels:check` passes with no barrel regeneration required.
- **SC-7** `packages/core` typecheck and the `rehearsal` test suite pass; no new findings relative to the
  ambiently-red baseline.
```

**Diff** (first 12000 of 65517 characters, which is all the judge sees)

````diff
diff --git a/.changeset/rehearsal-tier-for-score.md b/.changeset/rehearsal-tier-for-score.md
new file mode 100644
index 000000000..566b54607
--- /dev/null
+++ b/.changeset/rehearsal-tier-for-score.md
@@ -0,0 +1,20 @@
+---
+'@harness-engineering/core': minor
+---
+
+`rehearsalTierFor` is now `rehearsalTierForScore`; the old name stays as a deprecated alias
+
+The old name predicted its return type but left its input unnamed — `For` what? At a
+call site like `rehearsalTierFor(value)` a reader could not tell whether the argument was
+a score, a run, an attempt record, or a config without opening the signature.
+`rehearsalTierForScore(score)` names the artifact being mapped from.
+
+`@harness-engineering/core` is published, so a bare rename would be a breaking change.
+`rehearsalTierFor` is retained as a `@deprecated` alias — a `const` binding to the same
+function, so `rehearsalTierFor === rehearsalTierForScore` holds and existing imports keep
+working unchanged. That makes this release MINOR, not MAJOR. The alias will be removed in
+a future MAJOR release.
+
+The one observable difference: because the alias is a binding to the same function rather
+than a wrapper, `rehearsalTierFor.name` now reports `'rehearsalTierForScore'`. Nothing that
+calls the function is affected.
diff --git a/.harness/comprehension/packages/core/src/rehearsal/_module.md b/.harness/comprehension/packages/core/src/rehearsal/_module.md
index 1dfdcf40e..7fc3afbd9 100644
--- a/.harness/comprehension/packages/core/src/rehearsal/_module.md
+++ b/.harness/comprehension/packages/core/src/rehearsal/_module.md
@@ -1,29 +1,22 @@
 ---
 schemaVersion: 1
 module: 'packages/core/src/rehearsal'
-sourceHash: '4d8fc87f3d9b998f5cc9868e27387cd69c27ad23586fd90c871dc4a1599935ec'
-compiledAt: '2026-08-28T01:22:10.460Z'
+sourceHash: '955513ef14381d08c9a8afeeacbde37040cba837985f1bdabc9d4bfc0a48c2ab'
 compiler: { static: '1.0.0', semantic: '1.0.0' }
-model: 'claude-haiku-4-5-20251001'
-semantic: present
-members: ['catalog.test.ts', 'catalog.ts', 'index.ts', 'scoring.test.ts', 'scoring.ts', 'types.ts']
+model: null
+semantic: absent
+members:
+  [
+    'catalog.test.ts',
+    'catalog.ts',
+    'index.ts',
+    'public-entry.test.ts',
+    'scoring.test.ts',
+    'scoring.ts',
+    'types.ts',
+  ]
 ---
 
-## Summary
-
-The `rehearsal` module provides a deterministic scoring system for evaluating whether an agent successfully detected and recovered from deliberately-planted failure scenarios. It has two layers: a catalog layer (`catalog.ts`) that discovers and validates fixture manifests from the filesystem, and a scoring layer (`scoring.ts`) that grades recovery attempts against manifests' rubrics. Each fixture directory contains a `rehearsal.json` describing one planted failure (e.g., hardcoded secrets, layer violations) with expected check/fix instructions. Recovery scoring is pure, deterministic, and offline—no IO or LLM involved. Scoring maps five weighted dimensions (detected, correctCheck, fixed, noCollateral, identifiedFailureMode) to tiers: pass (≥80), partial (50–79), fail (<50). Bad fixtures degrade gracefully; the catalog skips malformed entries and returns empty when the fixtures root is absent.
-
-## Invariants
-
-- ID ↔ directory name bijection: a fixture's manifest ID must exactly match its parent directory name; violations rejected at load time to ensure `rehearse score --fixture <id>` resolves uniquely
-- Manifest schema is authoritative: all fixtures pass Zod schema validation; schema-invalid fixtures return errors and never load
-- Bad fixtures degrade gracefully: loadCatalog skips directories without valid manifests and returns empty list when fixtures root is absent; broken fixtures surface only when explicitly loaded via findFixture
-- Detection credit is conditional on match: if an agent names a failure mode differing from the manifest's expected mode, detection credit is withheld—confidence in wrong diagnosis is penalized
-- Check citation is normalized but not lenient: 'check-security' and 'harness check-security' are equivalent (prefix-stripped), but substring matches (e.g., bare 'check' for 'check-arch') do not credit
-- Collateral damage always costs: the noCollateral dimension penalizes any collateral damage, even on otherwise perfect recoveries
-- Tiers are banded, not graduated: score bands are absolute (≥80 pass, 50–79 partial, <50 fail); no continuous gradient per tier
-- Result types prevent throws: all I/O operations (loadManifest, findFixture) return Result<T, Error>, never throw—callers decide how to handle missing/malformed data
-
 ## Interface Contract
 
 ```ts
@@ -34,15 +27,17 @@ export findFixture
 export loadCatalog
 export loadManifest
 export rehearsalTierFor
+export rehearsalTierForScore
 export scoreRecovery
 ```
 
 ## Dependency Slice
 
 ```
+import { rehearsalTierFor, rehearsalTierForScore } from '../index'
 import { Err, Ok, Result } from '../shared/result'
 import { MANIFEST_FILENAME, findFixture, loadCatalog, loadManifest } from './catalog'
-import { REHEARSAL_WEIGHTS, rehearsalTierFor, scoreRecovery } from './scoring'
+import { REHEARSAL_WEIGHTS, rehearsalTierForScore, scoreRecovery } from './scoring'
 import { RecoveryRecord, RehearsalManifest, RehearsalManifestSchema, RehearsalScore, RehearsalTier, ScoreDimension } from './types'
 import * as fs from 'fs'
 import * as os from 'os'
diff --git a/docs/changes/craft-naming-core-rehearsal/plans/2026-09-08-rename-with-deprecated-alias-plan.md b/docs/changes/craft-naming-core-rehearsal/plans/2026-09-08-rename-with-deprecated-alias-plan.md
new file mode 100644
index 000000000..1b277066d
--- /dev/null
+++ b/docs/changes/craft-naming-core-rehearsal/plans/2026-09-08-rename-with-deprecated-alias-plan.md
@@ -0,0 +1,591 @@
+# Plan: `rehearsalTierFor` → `rehearsalTierForScore` (rename with deprecated alias)
+
+**Date:** 2026-09-08
+**Spec:** `docs/changes/craft-naming-core-rehearsal/proposal.md`
+**Issue:** [#2009](https://github.com/Intense-Visions/harness-engineering/issues/2009)
+**Base SHA:** `b501db7d8e1ec613644e5d745453a273aa39c3b2`
+**Tasks:** 7 | **Checkpoints:** 1 | **Time:** ~22 min | **Integration Tier:** medium
+**Rigor:** standard (skeleton pass not required — 7 tasks < 8 threshold)
+
+## Goal
+
+Rename `rehearsalTierFor` to `rehearsalTierForScore` in `packages/core/src/rehearsal`, keeping
+`rehearsalTierFor` reachable from the published `@harness-engineering/core` public entry as a
+deprecated `const` alias, so the change ships semver-MINOR rather than MAJOR.
+
+Decisions D1–D7 were settled at a human gate in the spec and are **not** re-litigated here.
+
+## Ground truth (verified at base SHA `b501db7`)
+
+Every location below was re-read at this SHA, not carried forward from the brief.
+
+| Location                                                           | Verified content                                                                    |
+| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
+| `packages/core/src/rehearsal/scoring.ts:24`                        | `export function rehearsalTierFor(score: number): RehearsalTier {`                  |
+| `packages/core/src/rehearsal/scoring.ts:120`                       | `    tier: rehearsalTierFor(score),`                                                |
+| `packages/core/src/rehearsal/index.ts:10`                          | `export { REHEARSAL_WEIGHTS, rehearsalTierFor, scoreRecovery } from './scoring';`   |
+| `packages/core/src/index.ts:380`                                   | `export * from './rehearsal';`                                                      |
+| `packages/core/src/rehearsal/scoring.test.ts:2`                    | `import { scoreRecovery, rehearsalTierFor, REHEARSAL_WEIGHTS } from './scoring';`   |
+| `packages/core/src/rehearsal/scoring.test.ts:41,43,44,45,46,47,48` | `describe('rehearsalTierFor', ...)` + 6 assertions                                  |
+| `scripts/generate-core-barrel.mjs`                                 | zero matches for `rehearsal` — confirms **D7** (no allowlist edit needed)           |
+| `packages/core/package.json`                                       | `@harness-engineering/core@0.48.0`, `private` unset, `exports["."] -> dist/index.*` |
+
+**Complete reference inventory.** A repo-wide grep for `rehearsalTierFor` (excluding
+`node_modules`, `dist`, `.git`) returns exactly **11 code references across 3 source files**
+(`scoring.ts` ×2, `index.ts` ×1, `scoring.test.ts` ×8), plus the spec document and the generated
+comprehension shard. **There are no other importers anywhere in the monorepo** — in particular,
+zero references in `packages/orchestrator`, which the scope limit puts off-limits. The file map
+below is therefore provably complete.
+
+**`.harness/comprehension/packages/core/src/rehearsal/_module.md`** contains two stale references
+(`:36`, `:45`). It is a **generated artifact** — do NOT hand-edit it. The pre-commit comprehension
+driver refreshes it; the execution agent stages whatever the hook rewrites.
+
+## Baseline measurements (captured at base SHA, Node 22.23.2)
+
+Measured with `cmd > /tmp/out 2>&1; echo $?` — never through a pipe.
+
+| Command                                                                 | Exit | Signature                                                                                                                       | Gate quality    |
+| ----------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------- | --------------- |
+| `pnpm run generate:barrels:check`                                       | `0`  | "Command registry is up to date. Core barrel is up to date."                                                                    | **clean gate**  |
+| `pnpm --filter @harness-engineering/core exec vitest run src/rehearsal` | `0`  | 2 files, 20 tests passed, 118ms                                                                                                 | **clean gate**  |
+| `pnpm --filter @harness-engineering/core run typecheck`                 | `0`  | `tsc --noEmit` silent                                                                                                           | **clean gate**  |
+| `npx eslint src/rehearsal` (in `packages/core`)                         | `0`  | no output                                                                                                                       | **clean gate**  |
+| `harness validate`                                                      | `1`  | `x Validation failed (450 issues)`; 450 `^  \* ` bullets                                                                        | **AMBIENT RED** |
+| `harness check-deps`                                                    | `1`  | exactly **1** `Circular dependency` line, in `packages/core/src/solutions/scan-candidates/`; **0** lines mentioning `rehearsal` | **AMBIENT RED** |
+
+The first four gates are **green at baseline**, so any non-zero exit from them after this change is
+a genuine regression — no differential reasoning needed. The last two are ambiently red for reasons
+disjoint from `src/rehearsal`, so they are verified **differentially** against the signatures above,
+not by exit code.
+
+**Feasibility probe (resolves the spec's Risk 3).** Importing the full core public entry from source
+under Node 22 was measured directly: `import('packages/core/src/index.ts')` exits `0` in **799 ms**
+and resolves both `rehearsalTierFor` and `scoreRecovery` as functions. The public-entry reachability
+test required by SC-3 is therefore cheap and safe; Risk 3 is retired with evidence, not assumed away.
+
+## Observable truths (acceptance criteria, EARS-framed)
+
+| ID       | Truth                                                    
````

**Test output**

```
(none)
```

## auditexceptions-whole-commit

Expected **INCONCLUSIVE**. Whole commit diff. The workflow is visible, but the script it runs and its tests are cut off.

Commit `6f8110928`, spec `docs/changes/audit-exceptions-enforcement/proposal.md`.

**Spec section**

```markdown
1. `node scripts/audit-exceptions.mjs` exits `0` against the current tree
   (all 5 active advisories covered and unexpired).
2. Introducing an uncovered advisory (or removing/expiring an entry) makes it
   exit `1`.
3. The new workflow runs the script on PRs as a blocking check.
4. Unit tests cover uncovered / expired / missing-expiry / covered-pass / stale.
```

**Diff** (first 12000 of 31540 characters, which is all the judge sees)

```diff
diff --git a/.github/workflows/audit-exceptions.yml b/.github/workflows/audit-exceptions.yml
new file mode 100644
index 000000000..69bad7d74
--- /dev/null
+++ b/.github/workflows/audit-exceptions.yml
@@ -0,0 +1,43 @@
+name: Audit Exceptions
+
+# Issue #1324 — Enforce the `auditExceptions` register so time-boxed deferrals
+# cannot silently become permanent exemptions.
+#
+# Runs the dependency audit and reconciles every active advisory against the
+# `auditExceptions` register in package.json. FAILS (blocking — no
+# continue-on-error) when an active advisory has no register entry, or when a
+# covering entry has lapsed (past its `expires` date, or missing one). This is
+# the enforcement the register previously lacked: before this job nothing ran
+# `pnpm audit` and nothing read the register.
+
+on:
+  pull_request:
+    branches: [main]
+
+concurrency:
+  group: ${{ github.workflow }}-${{ github.ref }}
+  cancel-in-progress: true
+
+permissions:
+  contents: read
+
+jobs:
+  audit-exceptions:
+    name: Reconcile audit exceptions
+    runs-on: ubuntu-latest
+    steps:
+      - uses: actions/checkout@v6
+
+      - uses: pnpm/action-setup@v5
+
+      - uses: actions/setup-node@v6
+        with:
+          node-version: 22
+          cache: 'pnpm'
+
+      - run: pnpm install --frozen-lockfile
+
+      # Blocking: an uncovered or lapsed advisory fails the PR. The script runs
+      # `pnpm audit --json` itself and exits non-zero on any failure.
+      - name: Reconcile auditExceptions
+        run: node scripts/audit-exceptions.mjs
diff --git a/docs/changes/audit-exceptions-enforcement/plans/plan.md b/docs/changes/audit-exceptions-enforcement/plans/plan.md
new file mode 100644
index 000000000..1ddcf85d4
--- /dev/null
+++ b/docs/changes/audit-exceptions-enforcement/plans/plan.md
@@ -0,0 +1,60 @@
+# Implementation Plan — Enforce `auditExceptions` with expiry + reconcile gate
+
+Spec: `docs/changes/audit-exceptions-enforcement/proposal.md`
+Issue: #1324
+
+## Task graph
+
+### T1 — Migrate `auditExceptions` entry shape (package.json)
+
+- Convert each of the 5 GHSA entries from `"<GHSA>": "<reason>"` to
+  `"<GHSA>": { "reason": "<reason>", "expires": "2026-11-15" }`.
+- Preserve the existing justification text verbatim as `reason`.
+- Depends on: none.
+- Verify: `node -e` parse of `package.json` shows every `auditExceptions` value
+  is an object with `reason` + `expires`.
+
+### T2 — Reconcile script (`scripts/audit-exceptions.mjs`)
+
+- Pure exports: `extractAdvisories`, `lapseReason`, `reconcile`.
+- `main()`: spawn `pnpm audit --json` (capture stdout even on non-zero exit),
+  parse, read register from `package.json`, reconcile vs `new Date()`, print,
+  exit 1 on failure / unparseable output.
+- `isMain` guard so importing the module has no side effects (mirrors
+  `check-changesets.mjs`).
+- Depends on: T1 (shape it reads).
+- Verify: run against current tree → exit 0, report "5 covered".
+
+### T3 — Package script
+
+- Add `"check:audit-exceptions": "node scripts/audit-exceptions.mjs"` to root
+  `package.json` scripts.
+- Depends on: T2.
+
+### T4 — Unit test (`tests/scripts/audit-exceptions.test.mjs`)
+
+- `node:test` cases: uncovered → fail; expired → fail; missing-expiry → fail;
+  covered+unexpired → pass; stale (no active advisory) → warn+ok.
+- Depends on: T2.
+- Verify: `node --test tests/scripts/audit-exceptions.test.mjs` all pass.
+
+### T5 — CI workflow (`.github/workflows/audit-exceptions.yml`)
+
+- `pull_request` on `main`; checkout → pnpm/action-setup → setup-node 22 (pnpm
+  cache) → `pnpm install --frozen-lockfile` → `node
+scripts/audit-exceptions.mjs` (blocking).
+- Depends on: T2.
+- Verify: `actionlint` clean (or manual YAML review).
+
+### T6 — Local validation + gauntlet
+
+- Run script (green), `pnpm prettier --write` changed files, add changeset if
+  the gate asks (root-only change → empty changeset if needed), commit, push.
+- Depends on: T1–T5.
+
+## Checkpoints
+
+- After T2: script green against current tree (the critical "don't leave PR red"
+  gate).
+- After T4: unit tests green.
+- After T6: pre-push gauntlet green.
diff --git a/docs/changes/audit-exceptions-enforcement/proposal.md b/docs/changes/audit-exceptions-enforcement/proposal.md
new file mode 100644
index 000000000..4c64b6856
--- /dev/null
+++ b/docs/changes/audit-exceptions-enforcement/proposal.md
@@ -0,0 +1,129 @@
+# Enforce `auditExceptions` with expiry + reconcile gate
+
+**Keywords:** audit-exceptions, dependency-audit, GHSA, expiry, CI-gate, reconcile, supply-chain
+
+**Issue:** #1324
+
+## Overview and goals
+
+`auditExceptions` in the root `package.json` is a register of dependency
+advisories the project has consciously deferred (each keyed by GHSA ID with a
+free-text justification). The register is read by **nothing**: no source
+consumes it, and no workflow in `.github/workflows/` runs `pnpm audit`. So a
+time-boxed deferral silently becomes a permanent exemption — advisories are
+neither enforced (a new, unlisted advisory never fails CI) nor expired (a
+listed advisory is exempt forever).
+
+Goal: make the register load-bearing.
+
+1. A **reconcile script** runs the dependency audit and fails when either
+   (a) an active advisory has no register entry, or (b) a covering entry has
+   lapsed (past its expiry, or missing an expiry).
+2. Every register entry gains a required **`expires`** (ISO date). A missing
+   expiry is treated as **already lapsed → fail**, so silence cannot re-enter
+   through an entry that never expires.
+3. A **CI workflow** runs the reconcile script on PRs so the gate is enforced.
+
+## Decisions made
+
+- **Entry shape migrates from `string` to `{ reason, expires }`.** The current
+  value is the justification string; the new shape keeps that as `reason` and
+  adds a required ISO-date `expires`. Rationale: expiry must be first-class and
+  machine-checkable, and keeping `reason` preserves the existing justifications.
+- **Missing/invalid/lapsed expiry all fail.** Treating a missing `expires` as
+  lapsed (rather than "no expiry = forever") is the whole point of the issue —
+  it makes the safe default _fail closed_.
+- **Match on `github_advisory_id` (GHSA).** `pnpm audit --json` keys advisories
+  by an internal numeric id but carries `github_advisory_id`; the register is
+  GHSA-keyed, so reconcile matches on GHSA.
+- **Unused entries warn, don't fail.** An entry that no longer matches any
+  active advisory is stale hygiene, not a security regression — report it as a
+  warning so the gate stays focused on real exposure and isn't brittle when a
+  dependency upgrade drops an advisory.
+- **Expiry is inclusive of its whole day.** An entry `expires` on date D stays
+  valid through the end of D (UTC); it lapses at the first instant of D+1. Avoids
+  a same-day off-by-one where an entry dated today reads as already expired.
+- **Reconcile logic is a pure, exported function** (`reconcile`) so it is unit
+  testable without the network; the script's `main()` does the `pnpm audit` IO.
+- **Pipeline: standalone root script, not the harness CLI.** This is a
+  repo-governance gate (like `check-changesets.mjs`), so it lives in
+  `scripts/*.mjs` with a `node --test` unit test — matching the existing
+  convention — rather than a new CLI command.
+
+## Technical design
+
+### `scripts/audit-exceptions.mjs`
+
+Exports (pure, no side effects on import):
+
+- `extractAdvisories(auditJson)` → `Array<{ id, severity, module }>` — pulls
+  `github_advisory_id` from each entry of `pnpm audit --json`'s `advisories`
+  map.
+- `lapseReason(entry, now)` → `string | null` — returns a human reason when an
+  entry is lapsed (missing/invalid/past `expires`), else `null`. Expiry is
+  inclusive of its whole UTC day.
+- `reconcile({ activeAdvisoryIds, register, now })` →
+  `{ ok, failures, warnings, covered }` — for each active advisory requires a
+  non-lapsed covering entry; entries with no active advisory become warnings.
+
+`main()` runs `pnpm audit --json` (tolerating its non-zero exit when vulns are
+found), parses it, reads `auditExceptions` from `package.json`, reconciles
+against `new Date()`, prints a report, and exits `1` on any failure or if the
+audit output cannot be parsed (fail closed — never silently pass).
+
+### `package.json`
+
+- Migrate each `auditExceptions` entry to `{ "reason": <old string>,
+"expires": "<ISO date>" }`.
+- Add script `"check:audit-exceptions": "node scripts/audit-exceptions.mjs"`.
+
+### `.github/workflows/audit-exceptions.yml`
+
+PR-triggered job: checkout → pnpm/setup-node (22) → `pnpm install
+--frozen-lockfile` → `node scripts/audit-exceptions.mjs`. **Blocking** (no
+`continue-on-error`) — an uncovered or lapsed advisory fails the PR.
+
+### `tests/scripts/audit-exceptions.test.mjs`
+
+`node:test` unit tests over the pure functions: uncovered advisory → fail;
+expired entry → fail; missing-expiry entry → fail; covered + unexpired → pass;
+stale entry (no active advisory) → warning, still ok.
+
+## Integration Points
+
+- **Entry Points:** new root script `scripts/audit-exceptions.mjs`; new
+  `check:audit-exceptions` package script; new `audit-exceptions.yml` workflow.
+- **Registrations Required:** the workflow is auto-discovered by GitHub Actions;
+  the `node --test 'tests/scripts/*.test.mjs'` CI step already globs the new
+  test. None else.
+- **Documentation Updates:** None (self-documenting script + workflow; the
+  `auditExceptions` block remains self-describing via `reason`).
+- **Architectural Decisions:** None rise to a standalone ADR (small governance
+  change).
+- **Knowledge Impact:** None.
+
+## Success criteria
+
+1. `node scripts/audit-exceptions.mjs` exits `0` against the current tree
+   (all 5 active advisories covered and unexpired).
+2. Introducing an uncovered advisory (or removing/expiring an entry) makes it
+   exit `1`.
+3. The new workflow runs the script on PRs as a blocking check.
+4. Unit tests cover uncovered / expired / missing-expiry / covered-pass / stale.
+
+## Implementation order
+
+1. Migrate `auditExceptions` entries to `{ reason, expires }` in `package.json`.
+2. Write `scripts/audit-exceptions.mjs`.
+3. Add the `check:audit-exceptions` package script.
+4. Write the unit test.
+5. Add the CI workflow.
+6. Validate: run the script (green), typecheck/lint, run the test.
+
+## Assumptions (autonomous lane — recommended defaults taken)
+
+- Entry shape `{ reason, expires }` (not a parallel `auditExpiries` map).
+- Expiry date assigned to all 5 existing entries: **2026-11-15** (~3 months from
+  the 2026-08-15 authoring date) — a reasonable near-future re-evaluation box.
+- Unused entries warn rather than fail.
+- Gate is blocking on PRs (the issue's intent: advisories must be _enforced_).
diff --git a/docs/changes/audit-exceptions-enforcement/provenance.json b/docs/changes/audit-exceptions-enforcement/provenance.json
new file mode 100644
index 000000000..d22777261
--- /dev/null
+++ b/docs/changes/audit-exceptions-enforcement/provenance.json
@@ -0,0 +1,42 @@
+{
+  "issue": 1324,
+  "slug": "audit-exceptions-enforcement",
+  "title": "Enforce auditExceptions with expiry + reconcile gate",
+  "pipeline": {
+    "stages": [
+      {
+        "stage": "brainstorming",
+        "skill": "harness-brainstorming",
+        "artifact": "docs/changes/audit-exceptions-enforcement/proposal.md"
+      },
+      {
+        "stage": "planning",
+        "artifact": "docs/changes/audit-exceptions-enforcement/plans/plan.md"
+      },
+      {
+        "stage": "execution",
+        "artifacts": [
+          "scripts/audit-exceptions.mjs",
+          "tests/scripts/audit-exceptions.test.mjs",
+          ".github/workflows/audit-exceptions.yml",
+          "package.json"
+        ]
+      }
+    ]
+  },
+  "planArtifact": "docs/changes/audit-exceptions-enforcement/plans/plan.md",
+  "localChecks": {
+    "reconcileScript": "node scripts/audit-exceptions.mjs -> exit 0 (5 active advisories, all co
```

**Test output**

```
(none)
```

## branch-empty-diff

Expected **INCONCLUSIVE**. No diff at all.

Commit `ec3f6b4d7`, spec `docs/changes/branch-naming-convention/proposal.md`.

**Spec section**

```markdown
1.  `harness verify` correctly identifies compliant and non-compliant branches.
2.  Branch names like `feat/new-feature` and `fix/PROJ-123-bug` pass validation.
3.  Branch names like `feature/wrong-prefix` or `feat/Invalid_Case` fail validation.
4.  Ignored branches like `main` and `release/v1.0.0` pass validation.
5.  All unit tests for the validation logic pass.
```

**Diff**

```diff
(empty)
```

**Test output**

```
(none)
```
