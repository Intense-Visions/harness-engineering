---
slug: "layer-and-forbidden-import-checks-resolve-workspace-packages-by-default-and-print-what-they-examined"
milestone: "v5.0 — Enforcement Hardening"
order: 56
---

### Layer and forbidden-import checks resolve workspace packages by default and print what they examined

- **Status:** planned
- **Spec:** —
- **Summary:** In a pnpm or npm workspace most cross-package imports are bare package specifiers, not relative paths. With `deps.resolveWorkspacePackages` off by default, `harness check-deps` resolves only relative imports, so the layer and forbidden-import rules examine almost none of the edges that matter and report success. An adopter found that `check-deps` had been ignoring its `forbiddenImports` and wrote a 730-line boundary script to replace it; earlier it had found the generated ESLint `from` patterns never matched a single import. A separate case of the same blindness: a text-matching import scanner missed multi-line import statements, leaving 830 edges invisible. Turn workspace resolution on automatically when a workspace is detected; have `check-deps`, `check-arch` and the generated lint rules print the number of files, import edges and rules examined, and how many edges were unresolved; exit with the abstain code when a configured rule matched zero candidate edges; and test the import extraction against multi-line, type-only, dynamic and re-export forms. Done when a workspace fixture with a forbidden cross-package import fails with defaults, a rule that matches nothing is reported as examining nothing, and the extraction fixture covers the listed syntactic forms.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2905
