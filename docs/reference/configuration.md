# Configuration Reference

Complete reference for configuring Harness Engineering projects via `harness.config.json`.

## Configuration File

Harness Engineering projects are configured via `harness.config.json` in the project root. The configuration is validated against a Zod schema at runtime.

```json
{
  "version": 1,
  "name": "my-project",
  "rootDir": "."
}
```

## The project's `.env`

The `harness` and `harness-mcp` commands load the `.env` file in the directory they start in. The roadmap and analyses sync commands load the project's `.env` too, when the token they need isn't already set. A variable you have already set in your environment wins. `DOTENV_CONFIG_PATH` and the other `DOTENV_CONFIG_*` options work as they do for `dotenv/config`.

A `.env` is a file in the repository, so harness doesn't take every variable from it. These are only ever taken from your own environment, never from a `.env`:

| Variables                                                                                                                                                                                                                                | Why                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_OPTIONS`, `NODE_PATH`, `NODE_REPL_EXTERNAL_MODULE`, `LD_PRELOAD`, `LD_LIBRARY_PATH`, `LD_AUDIT`, `DYLD_INSERT_LIBRARIES`, `DYLD_LIBRARY_PATH`, `DYLD_FRAMEWORK_PATH`, `DYLD_FALLBACK_LIBRARY_PATH`, `DYLD_FALLBACK_FRAMEWORK_PATH` | They make every program harness starts load extra code.                                                                                                                                                                                                                                                                                                                                             |
| `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, `SSL_CERT_DIR`                                                                                                                                                   | They decide which certificates TLS trusts. `NODE_TLS_REJECT_UNAUTHORIZED` applies to harness's own connections (to GitHub and other trackers, with your token), as well as to the programs it starts.                                                                                                                                                                                               |
| Every `GIT_*` variable, and `SSH_ASKPASS`                                                                                                                                                                                                | harness runs git with your credentials. Some of these add git configuration, name a command for git to run, or choose which repository git reads.                                                                                                                                                                                                                                                   |
| Every `npm_config_*` variable                                                                                                                                                                                                            | harness runs npm (for example `harness update` and the update check). These set the registry, the git binary, the script shell and other config files to read.                                                                                                                                                                                                                                      |
| Every `XDG_*` variable, `HOME`, `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`, `GNUPGHOME`, `PREFIX`, `TMPDIR`, `TMP`, `TEMP`, `GH_CONFIG_DIR`, `ZDOTDIR`                                                                                       | They decide where git, npm, gpg, gh, zsh and harness itself look for their configuration, or which directory a program starts in (`$XDG_CONFIG_HOME/git/config`, `~/.gitconfig`, `~/.npmrc`, `~/.harness/config.json`), so a `.env` could point them at config files in the repository. A `.env` never overrides a variable that is already set, so the home-directory ones matter only when unset. |
| `GH_REPO`, `GH_HOST`                                                                                                                                                                                                                     | They decide which repository and host `gh` acts on. harness runs `gh pr comment` with your credentials. `GH_TOKEN` and `GITHUB_TOKEN` still load from `.env`.                                                                                                                                                                                                                                       |
| `BASH_ENV`                                                                                                                                                                                                                               | It names a file a non-interactive bash runs at startup.                                                                                                                                                                                                                                                                                                                                             |

Names match in any letter case. When harness leaves a variable out, it names it on stderr. If you need one of these settings, set it in your own environment. Every other variable, `NODE_ENV` included, loads from `.env` as usual.

This is a behaviour change for projects that used `.env` for any of these. For example, a per-project git identity (`GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_*`), a corporate CA (`NODE_EXTRA_CA_CERTS`) or an npm registry in `.env` no longer applies. Set it in your own environment, or for git identity, in the repository's git config (`git config user.email ...`).

The background update check, skill-freshness check and telemetry reporter run harness's own code only. They start without any `NODE_*` variable or the loader variables above, whoever set them. They run from harness's directory in your home directory (created if missing), or else from the home directory or the Node executable's directory, never from the project or the temporary directory. When none of these exists they are skipped, and one that fails to start never stops the command you ran.

Other settings in a `.env` still apply. Examples: `ENV` (a common application variable; shells read it only when interactive), a proxy (`HTTPS_PROXY`), the ssh agent socket (`SSH_AUTH_SOCK`), libuv and runtime tuning (`UV_THREADPOOL_SIZE`, `BUN_OPTIONS`; harness doesn't run bun), the tool settings of package managers other than npm and pnpm (`YARN_*`), and a program's own config files in the repository. This list covers the variables harness knows can make a tool it runs with your credentials run code, weaken TLS, or read configuration from the repository.

## Top-Level Fields

### `version`

- **Type:** `1` (literal)
- **Required:** Yes

Schema version number. Must be `1`.

### `name`

- **Type:** `string`
- **Required:** No

Human-readable project name used in logs and reports.

### `description`

- **Type:** `string`
- **Required:** No

Human-readable one-line description of the project. Descriptive metadata only — harness does not consume it. Declared so the shared config loader treats it as a legitimate top-level key rather than stripping it with an "ignored unknown key" warning.

### `stack`

- **Type:** `object`
- **Required:** No

Declarative tech-stack metadata for the workspace — a plural, root-level superset of the singular `template.language` / `template.framework` / `template.tooling.*` fields. Harness does not consume it; it is recognized so it is not stripped with a warning, and unknown facets are preserved (the object is passthrough).

| Field            | Type       | Description                                            |
| ---------------- | ---------- | ------------------------------------------------------ |
| `languages`      | `string[]` | Programming languages, e.g. `["typescript"]`           |
| `frameworks`     | `string[]` | Application/UI frameworks, e.g. `["expo", "nextjs"]`   |
| `buildTools`     | `string[]` | Build/bundler tooling, e.g. `["turborepo", "webpack"]` |
| `testRunners`    | `string[]` | Test runners, e.g. `["jest", "vitest"]`                |
| `packageManager` | `string`   | Primary package manager, e.g. `"pnpm"`                 |

```json
{
  "stack": {
    "languages": ["typescript"],
    "frameworks": ["expo", "react-native", "nextjs", "nativewind"],
    "buildTools": ["turborepo", "metro", "webpack"],
    "testRunners": ["jest", "vitest"],
    "packageManager": "pnpm"
  }
}
```

### `rootDir`

- **Type:** `string`
- **Default:** `"."`
- **Required:** No

Root directory of the project, relative to the config file location. All patterns in other fields are resolved relative to this directory.

### `agentsMapPath`

- **Type:** `string`
- **Default:** `"./AGENTS.md"`
- **Required:** No

Path to the AGENTS.md file that defines agent roles and responsibilities.

### `docsDir`

- **Type:** `string`
- **Default:** `"./docs"`
- **Required:** No

Path to the documentation directory used by doc validation and generation tools.

### `updateCheckInterval`

- **Type:** `number` (integer, minimum `0`)
- **Required:** No

How often (in milliseconds) to check for CLI updates. Omit or set to `0` to disable update checks.

### `mcp`

- **Type:** `object`
- **Required:** No

Harness MCP server settings for manual AI sessions (Claude Code / Cursor / Codex / Gemini running against the harness MCP server).

- `contextBudget.maxTokens` (`number`, positive integer) — the per-response context-replay budget. The manual-session counterpart to the orchestrator's per-leaf budget (`agent.contextBudget`, issue #1524). When set, any MCP tool response whose estimated token load exceeds `maxTokens` gets a loud steer notice appended pointing the session at graph-scoped retrieval (`code_outline` / `code_unfold` / `find_context_for`) instead of raw file reads. The check WARNs, it never blocks. Omit to disable — with no budget configured, MCP behavior is byte-identical to before this field existed.

```json
{
  "mcp": {
    "contextBudget": { "maxTokens": 200000 }
  }
}
```

### `toolchain`

- **Type:** `object`
- **Required:** No

Toolchain expectations this workspace declares.

| Key          | Type     | Description                                                        |
| ------------ | -------- | ------------------------------------------------------------------ |
| `cliVersion` | `string` | Semver range naming the `@harness-engineering/cli` line to expect. |

```json
{
  "toolchain": {
    "cliVersion": ">=11"
  }
}
```

A stale scanner does not fail — it re-reports findings the workspace has already
justified and suppressed, so its output is well-formed, confident, and wrong.
When `cliVersion` is set, the CLI compares its own version against the range
before running any findings-producing command (`check-arch`,
`check-deployment`, `check-deps`, `check-docs`, `check-harness-strength`,
`check-perf`, `check-security`, `cleanup`, `cross-check`, `review-ci`,
`validate`):

- Range satisfied — silent.
- Two or more majors below the range minimum — **refuses** and exits `3`
  (the abstain code: the command examined nothing, so it must never read as
  green, and must not be confused with exit `1`, which is what these commands
  return when they found real findings).
- Exactly one major below, or unsatisfied at a smaller distance — warns and
  proceeds. Being one major behind is the normal state of a repository partway
  through an upgrade.

`doctor`, `update`, `setup`, and `init` are never gated — those are the commands
you need when the toolchain is wrong.

When `cliVersion` is omitted, the CLI falls back to a `@harness-engineering/cli`
range declared in the project's `package.json` (`devDependencies`, then
`dependencies`). Non-semver specifiers such as `workspace:*`, `file:`, `link:`,
`git+`, `*`, and `latest` are ignored rather than coerced. When no expected
version can be resolved at all, the check is silent.

Set `HARNESS_NO_VERSION_GUARD=1` to downgrade a refusal to a warning. It does not
silence the warning — a variable that hid the message entirely would restore the
silent failure the check exists to prevent.

## `layers`

- **Type:** `Array<Layer>`
- **Required:** No

Defines the dependency layers in your project. Each layer declares which other layers it may depend on, enabling enforcement of a strict dependency hierarchy.

### Layer Object

| Field                 | Type       | Required | Description                                |
| --------------------- | ---------- | -------- | ------------------------------------------ |
| `name`                | `string`   | Yes      | Unique layer identifier                    |
| `pattern`             | `string`   | Yes      | Glob pattern matching files in this layer  |
| `allowedDependencies` | `string[]` | Yes      | Names of layers this layer may import from |

### Example

```json
{
  "layers": [
    { "name": "types", "pattern": "src/types/**", "allowedDependencies": [] },
    { "name": "repository", "pattern": "src/repository/**", "allowedDependencies": ["types"] },
    {
      "name": "service",
      "pattern": "src/service/**",
      "allowedDependencies": ["types", "repository"]
    },
    {
      "name": "api",
      "pattern": "src/api/**",
      "allowedDependencies": ["types", "repository", "service"]
    }
  ]
}
```

Layers are evaluated top-down. A file matching the `api` pattern that imports from a module matching `types` is allowed because `"types"` appears in `allowedDependencies`. An import from `api` into `repository` that is not listed would be flagged as a violation.

## `deps`

- **Type:** `DepsConfig`
- **Required:** No

Tunes `harness check-deps` discovery — the set of files considered for both layer-boundary validation and circular-dependency detection.

`check-deps` **always** skips vendored and generated directories (`node_modules`, `dist`, virtualenvs, caches — the shared default skip-list documented under [`ingest`](#ingest)). This means a broad layer `pattern` such as `packages/**` no longer walks into `packages/foo/node_modules/**`, so circular dependencies inside third-party packages (e.g. `yargs`, `@grpc/grpc-js`) never fail the gate — they are not the consuming repo's to fix.

### DepsConfig Object

| Field                      | Type                          | Default  | Description                                                                                                                                                         |
| -------------------------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exclude`                  | `string[]`                    | `[]`     | Extra glob patterns (minimatch) excluded from `check-deps` discovery, stacked on top of the built-in skip-list. Lets you scope without shrinking a layer `pattern`. |
| `fallbackBehavior`         | `"skip" \| "warn" \| "error"` | `"skip"` | What `check-deps` does when the analysis engine cannot run (the parser reports itself unavailable). See below.                                                      |
| `resolveWorkspacePackages` | `boolean`                     | `false`  | Follow imports of workspace packages by name (`@scope/pkg`, `@scope/pkg/sub`) so layer `allowedDependencies` are enforced **between** packages. See below.          |

Mirrors [`analysis.exclude`](#analysis) and [`design.exclude`](#design). Prefer `deps.exclude` over narrowing a layer `pattern` to silence a finding — narrowing the pattern also shrinks what the gate actually checks.

`check-deps` reports the analyzed-module count ("Analyzed N module(s) across M layer(s).") so the scanned denominator is observable. The count is the number of source files whose imports were actually read — directories, non-source files a layer glob happens to match, and files that failed to parse are not counted. A run with layers configured that discovers **zero** source modules never reports clean: it is an abstention, not a violation. `check-deps` exits 3 (nothing was examined) under a `layer validation` entry that says the layers contain no source modules yet (the state of every freshly scaffolded project, whose layer directories hold only `.gitkeep`) or that the patterns matched no files. The `harness ci check` deps step reports `skip` and the `check_dependencies` MCP tool returns `valid: false` with the same entry. `deps.fallbackBehavior: "warn"` does not downgrade this case.

A source file that **fails to parse** (a syntax error, or import extraction failing) is never dropped silently: its imports — and any layer violation or cycle among them — were not checked. Each such file is reported by path on the "checks that could not run" channel below and is treated like an engine abstention: exit `3` by default, downgraded to `0` (still reported) under `fallbackBehavior: "warn"`. Fix the file, or exclude it with `deps.exclude`.

#### Cross-package imports (`resolveWorkspacePackages`)

By default only **relative** imports become edges in the layer check, so in a monorepo a package-to-package import such as `import { x } from '@scope/core'` is never checked against `allowedDependencies` — a layer declared per package documents intent but does not enforce it between packages (issue #2216).

`deps.resolveWorkspacePackages: true` resolves a bare specifier that names a workspace package to a source file inside it. Workspace members come from `pnpm-workspace.yaml` `packages`, or the root `package.json` `workspaces` field, keyed by each member's `package.json` `name`. The package's `exports` (or `source`/`module`/`main`) target is mapped back from a build directory (`dist/`, `build/`, `lib/`, `out/`) to `src/`, falling back to `src/index` (or `src/<subpath>`). A specifier that names no workspace package — `lodash`, `node:fs` — is ignored, as before. Wildcard (`./*`) export patterns are not expanded.

It is **opt-in** because turning it on in an existing monorepo can surface violations that were previously invisible. Enable it, triage what it reports (fix the import, or update the layer's `allowedDependencies` if the dependency is intended), then keep it on. It applies to `harness check-deps`, the `check_dependencies` MCP tool, the `layer-violations` metric of `harness check-arch`, and the `deps` step of `harness ci check`, so all four agree on cross-package edges.

#### When the analysis engine cannot run

An engine that cannot run has **abstained**, not passed. `check-deps` reports the abstention on its own "checks that could not run" channel — in the text output, in the `--json` payload (`unavailableChecks`), and in the `--findings-json` count — and exits `3` (`ZERO_DENOMINATOR`: the command ran but examined nothing). That is deliberately distinct from `0` (validated and clean), `1` (validated and found violations), and `2` (the engine malfunctioned).

`deps.fallbackBehavior` selects the policy:

| Value     | Behaviour                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `"skip"`  | Default. The engine abstains; `check-deps` reports it and exits `3`.                                                                                                                             |
| `"warn"`  | **Escape hatch.** The abstention is still reported in every output mode, but the exit code is downgraded back to `0` — for projects that need the previous exit code while they fix their setup. |
| `"error"` | The engine fails hard rather than abstaining; `check-deps` records an `analysisError` and exits `2`.                                                                                             |

### Example

```json
{
  "deps": {
    "exclude": ["packages/*/generated/**", "**/*.pb.ts"],
    "fallbackBehavior": "skip",
    "resolveWorkspacePackages": true
  }
}
```

## `forbiddenImports`

- **Type:** `Array<ForbiddenImport>`
- **Required:** No

Defines import restrictions that prevent specific file patterns from importing certain modules. Useful for keeping layers free of heavy runtime dependencies.

### ForbiddenImport Object

| Field      | Type       | Required | Description                                          |
| ---------- | ---------- | -------- | ---------------------------------------------------- |
| `from`     | `string`   | Yes      | Glob pattern of source files the rule applies to     |
| `disallow` | `string[]` | Yes      | Module names or patterns that must not be imported   |
| `message`  | `string`   | No       | Custom error message shown when the rule is violated |

### Example

```json
{
  "forbiddenImports": [
    {
      "from": "src/types/**",
      "disallow": ["express", "pg"],
      "message": "Types layer must not depend on runtime libraries"
    },
    {
      "from": "src/repository/**",
      "disallow": ["express"],
      "message": "Repository layer must not depend on the HTTP framework"
    }
  ]
}
```

## `boundaries`

- **Type:** `BoundaryConfig`
- **Required:** No

Configures boundary enforcement for files that must have a corresponding schema definition.

### BoundaryConfig Object

| Field           | Type       | Required | Description                                                                                                                                                                                                         |
| --------------- | ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requireSchema` | `string[]` | Yes      | Glob patterns for files that must have a schema, relative to this file (`packages/app/src/api/**`) or from `src/` onward (`src/api/**`). See [`require-boundary-schema`](./eslint-rules.md#require-boundary-schema) |

### Example

```json
{
  "boundaries": {
    "requireSchema": ["src/api/**", "src/events/**"]
  }
}
```

## `agent`

- **Type:** `AgentConfig`
- **Required:** No

Controls how agent tasks are executed.

### AgentConfig Object

| Field      | Type                                    | Default        | Description                                  |
| ---------- | --------------------------------------- | -------------- | -------------------------------------------- |
| `executor` | `"subprocess"` \| `"cloud"` \| `"noop"` | `"subprocess"` | Execution backend for agent tasks            |
| `timeout`  | `number`                                | `300000`       | Task timeout in milliseconds (5 min default) |
| `skills`   | `string[]`                              | --             | List of skill names available to the agent   |

### Example

```json
{
  "agent": {
    "executor": "subprocess",
    "timeout": 600000,
    "skills": ["check-dependencies", "detect-entropy", "analyze-diff"]
  }
}
```

## `ingest`

- **Type:** `IngestConfig`
- **Required:** No

Controls which directories and files `harness scan` and `harness ingest --source code` walk when building the knowledge graph.

The default skip-list is comprehensive — it excludes `node_modules`, `.git`, framework caches (`.turbo`, `.vite`, `.next`, `.nuxt`, `.svelte-kit`, `.parcel-cache`, `.docusaurus`, `.wrangler`, `.astro`, `.remix`, `storybook-static`), test/coverage outputs (`coverage`, `.nyc_output`, `playwright-report`, `test-results`, `.pytest_cache`), Python virtualenvs and bytecode (`__pycache__`, `.venv`, `venv`, `.tox`, `.mypy_cache`, `.ruff_cache`), JVM build outputs (`.gradle`, `.gradle-home`, `target`, `build`, `out`, `bin`, `obj`, `_build`, `deps`), package-manager stores (`.pnpm-store`, `.yarn`, `vendor`), IDE metadata (`.idea`, `.vscode`, `.vs`), the `.harness` directory itself, and AI agent sandboxes (`.claude`, `.cursor`, `.codex`, `.gemini`, `.aider`, `.agents`, `.agentastic`, `.playwright-mcp`).

These fields are escape hatches for projects with non-standard cache or output directories.

### IngestConfig Object

| Field                | Type       | Default | Description                                                                                                      |
| -------------------- | ---------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `skipDirs`           | `string[]` | --      | Replace the default skip-dirs set entirely. Each entry is a single path segment matched as a directory name.     |
| `additionalSkipDirs` | `string[]` | --      | Extend the default skip-dirs set. The recommended extension point.                                               |
| `excludePatterns`    | `string[]` | --      | Glob patterns (minimatch syntax) excluded from ingestion. Matched against the project-relative POSIX-style path. |
| `respectGitignore`   | `boolean`  | `true`  | Treat lines in `<rootDir>/.gitignore` as additional exclude patterns. Negation (`!pattern`) is not supported.    |

### Example

```json
{
  "ingest": {
    "additionalSkipDirs": ["my-custom-cache", "vendored-deps"],
    "excludePatterns": ["apps/legacy/**", "**/*.snap"],
    "respectGitignore": true
  }
}
```

## `entropy`

- **Type:** `EntropyConfig`
- **Required:** No

Configures codebase entropy analysis — the decay that accumulates as code and docs evolve apart: documentation drift (`drift`), dead code (unreachable exports and files, traced from `entryPoints`), pattern violations (`patterns`), and duplicated code units (`duplication`). It backs `harness cleanup`, the `detect_entropy` MCP tool, and the `entropy` check of `harness ci check`. The drift, dead-code and pattern analyzers are TypeScript-based; set `enabled: false` to declare them not applicable on other stacks. This block does not scan for secrets or high-entropy strings — that is the [`security`](#security) scanner's job.

### EntropyConfig Object

| Field             | Type       | Default                                  | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ---------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`         | `boolean`  | `true`                                   | Whether the doc-drift / dead-code / pattern gate applies at all. `false` declares it not applicable (the analyzers are TypeScript-based; every language-base template sets it): `harness ci check` reports the gate as `skip`, `harness cleanup` and `detect_entropy` with type `all` skip those analyzers and say so, and an explicit `-t drift`, `-t dead-code` or `-t patterns` refuses rather than running. Duplication is governed by `entropy.duplication`, not by this key |
| `excludePatterns` | `string[]` | `["**/node_modules/**", "**/*.test.ts"]` | Glob patterns to exclude from entropy scans. `harness check-perf` honours the same patterns and also skips every gitignored path                                                                                                                                                                                                                                                                                                                                                  |
| `autoFix`         | `boolean`  | `false`                                  | Automatically apply fixes when detected                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### Example

```json
{
  "entropy": {
    "excludePatterns": ["**/node_modules/**", "**/*.test.ts", "**/fixtures/**", "**/*.snap"],
    "autoFix": false
  }
}
```

## `security`

- **Type:** `SecurityConfig`
- **Required:** No

Configures security scanning for the project. When enabled, Harness scans source files for security issues such as hardcoded credentials, insecure patterns, and known vulnerabilities.

### SecurityConfig Object

| Field     | Type                                                      | Default | Description                                       |
| --------- | --------------------------------------------------------- | ------- | ------------------------------------------------- |
| `enabled` | `boolean`                                                 | `true`  | Whether security scanning is enabled              |
| `strict`  | `boolean`                                                 | `false` | When true, fail on any security warning           |
| `rules`   | `Record<string, "off" \| "error" \| "warning" \| "info">` | --      | Rule-specific severity overrides keyed by rule ID |
| `exclude` | `string[]`                                                | --      | Glob patterns to exclude from security scans      |

### Example

```json
{
  "security": {
    "enabled": true,
    "strict": false,
    "rules": {
      "SEC-CRY-001": "warning"
    },
    "exclude": ["**/node_modules/**", "**/dist/**", "**/*.test.ts", "**/tests/fixtures/**"]
  }
}
```

## `constraintPacks`

- **Type:** `string[]`
- **Required:** No

Opts the project into named **constraint packs** — bundles of blocking rules enforced per lifecycle stage rather than all-or-nothing. Each pack maps onto existing security rule sets and elevates a set of rules to blocking at the stage(s) it declares (`pre-commit`, `pre-merge`, `pre-release`). Leaving this empty or absent changes nothing — no pack rules are enforced.

Opting into a pack is equivalent to setting **only** that pack's `security.rules` overrides by hand — no more. A pack elevates exactly the rule prefixes it names (for example `web-hardening` blocks `SEC-XSS-*`, `SEC-PTH-*`, `SEC-NET-*`, and `SEC-CRY-*`); it never promotes unrelated rules. A project's own explicit `security.rules` entry always wins over a pack, so you can still dial an individual rule back down.

If a pack is opted in while `security.enabled` is `false`, the pack turns the security check back on — but only its own rule prefixes block. Every other rule the scanner would run by default is held at `off`, so opting into one pack never enables the whole scanner. When security is already enabled, the pack's elevations are layered on top of your existing rules and defaults.

`harness ci check --stage <stage>` enforces only the packs that apply at that stage; without `--stage`, every stage of every opted-in pack is enforced (the most conservative combined gate). An unrecognized `--stage` value is rejected with an error rather than silently running every stage. The check report includes a per-pack, per-stage compliance summary (`compliant` / `non-compliant` / `n/a`); a stage is marked `non-compliant` only when a failing security finding belongs to one of that pack's own rule prefixes. If packs are opted in but the security check is skipped, `harness ci check` warns that their rules were not enforced.

### Built-in packs

| Pack                    | Blocks                                                                 | Stage(s)                   |
| ----------------------- | ---------------------------------------------------------------------- | -------------------------- |
| `secrets-and-injection` | Hardcoded secrets and injection vulnerabilities                        | `pre-merge`, `pre-release` |
| `ai-agent-safety`       | Unsafe AI-agent and MCP configurations (prompt-injection, tool access) | `pre-merge`                |
| `web-hardening`         | XSS, path traversal, unsafe network calls, weak crypto                 | `pre-release`              |

### Example

```json
{
  "constraintPacks": ["secrets-and-injection", "web-hardening"]
}
```

## `performance`

- **Type:** `PerformanceConfig`
- **Required:** No

Configures performance budgets and complexity thresholds. Each sub-field accepts a free-form record so you can define project-specific thresholds.

### PerformanceConfig Object

| Field        | Type                  | Default | Description                                 |
| ------------ | --------------------- | ------- | ------------------------------------------- |
| `complexity` | `Record<string, any>` | --      | Complexity thresholds per module or pattern |
| `coupling`   | `Record<string, any>` | --      | Coupling limits between modules             |
| `sizeBudget` | `Record<string, any>` | --      | Size budget for bundles or directories      |

Additional properties are allowed and passed through to performance analyzers.

### Example

```json
{
  "performance": {
    "complexity": {
      "enabled": true,
      "thresholds": {
        "cyclomaticComplexity": { "error": 15, "warn": 10 },
        "nestingDepth": { "warn": 4 },
        "functionLength": { "warn": 50 },
        "parameterCount": { "warn": 5 }
      }
    },
    "coupling": {
      "enabled": true,
      "thresholds": {
        "fanOut": { "warn": 15 },
        "fanIn": { "info": 20 },
        "couplingRatio": { "warn": 0.7 }
      }
    },
    "sizeBudget": {
      "enabled": false,
      "budgets": {}
    }
  }
}
```

## `comprehension`

- **Type:** `ComprehensionConfig`
- **Required:** No

Configures the **compiled comprehension substrate** — the per-module understanding
layer (summary, invariants, interface contract, dependency slice) compiled by
`harness comprehend`, served to agents as primary context via `gather_context` /
`get_comprehension`, and kept correct by a serve-time source-hash gate. Every knob
defaults to a sane, adopter-safe value; the substrate delivers value with zero
configuration and **never requires a credential in its default posture** —
correctness, `git push`, and CI run with no LLM and no API token.

### ComprehensionConfig Object

| Field                    | Type                             | Default       | Description                                                                                                                                                                                                                                                                                                |
| ------------------------ | -------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                | `"committed" \| "cache"`         | `"committed"` | Where units live. `committed` writes git-tracked units under `.harness/comprehension/` (versioned alongside the code); `cache` writes disposable, git-ignored units.                                                                                                                                       |
| `semantic`               | `boolean`                        | `true`        | Whether to generate the advisory LLM half (summary + invariants). `false` ⇒ **static-only**, never resolves a provider or calls an LLM.                                                                                                                                                                    |
| `model`                  | `string \| null`                 | `null`        | Override the semantic-tier model. `null` uses the default cheap/fast tier (comprehension summarizes, it does not reason).                                                                                                                                                                                  |
| `maxTokensPerRun`        | `number` (positive int)          | `200000`      | Per-run semantic token budget. When exhausted the run fails loud; remaining modules are left `semantic: absent`, never silently partial.                                                                                                                                                                   |
| `concurrency`            | `number` (positive int)          | `4`           | Bounded concurrency for semantic generation.                                                                                                                                                                                                                                                               |
| `ci`                     | `"verify" \| "refresh" \| "off"` | `"verify"`    | CI behavior. `verify` runs the token-free static/hash freshness backstop (non-blocking); `refresh` is an opt-in, token-gated regeneration job; `off` disables the CI step.                                                                                                                                 |
| `maxSemanticAbsentRatio` | `number` (0–1)                   | unset (off)   | Optional ceiling on the committed substrate's `semantic: absent` share. Unset ⇒ `harness comprehend --check` only warns with the ratio on `main`; set ⇒ `--check` fails on `main` when the absent ratio exceeds it. Never applies with `--context pr` (static-only units are expected there, ADR 0116 §4). |
| `hook`                   | `boolean`                        | `false`       | Opt-in git pre-commit hook. When `true`, a config-gated, **static-only, non-blocking** step runs `harness comprehend --changed --static --stage` so a source change lands with its refreshed unit in the same commit. Never calls an LLM and never blocks a commit.                                        |

### Example

```json
{
  "comprehension": {
    "storage": "committed",
    "semantic": true,
    "model": null,
    "maxTokensPerRun": 200000,
    "concurrency": 4,
    "ci": "verify",
    "hook": false
  }
}
```

For a static-only, credential-free posture (no LLM ever), set `"semantic": false`.
See the [comprehension substrate knowledge doc](../knowledge/comprehension/comprehension-substrate.md)
and ADRs 0106–0108 for the design.

### Remote (hosted) comprehension

An optional opt-in reads compiled comprehension from a **hosted vault**
(`harness-comprehension-serve`, e.g. pnyon) instead of — or in front of — the local
`.harness/comprehension/` tree, so a team shares one always-fresh substrate without every
developer recompiling. The non-secret routing is committed; the serve token never is.

The routing lives in a `comprehension.remote` block in `harness.config.json`, and every field is
also overridable per developer/machine by an env var (**env wins per field**):

| Config field         | Env override                         | Default                  | Description                                                                               |
| -------------------- | ------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------- |
| `remote.enabled`     | `HARNESS_COMPREHENSION_STORAGE`      | `false` / local          | Turn remote-read on. Env value `remote` enables; any other value disables.                |
| `remote.url`         | `HARNESS_COMPREHENSION_REMOTE_URL`   | `https://core.pnyon.com` | Hosted vault base URL. Omit to use the built-in default (the one value nobody can guess). |
| `remote.outpost`     | `HARNESS_COMPREHENSION_OUTPOST`      | —                        | The Outpost (UUID) whose comprehension to read.                                           |
| `remote.trustRemote` | `HARNESS_COMPREHENSION_TRUST_REMOTE` | `false`                  | Serve a remote unit with no local source (Mode B). Off by default.                        |

```json
{
  "comprehension": {
    "remote": {
      "enabled": true,
      "outpost": "00000000-0000-4000-8000-000000000000"
    }
  }
}
```

**The serve token is the one value never committed.** It is a per-developer secret, so it comes
only from outside `harness.config.json`, resolved in this precedence:

1. `PNYON_COMPREHENSION_SERVE_TOKEN` (env) — an explicit per-machine override, always wins.
2. The global `pnyon login` credential — `pnyon login` writes an identity-bound, read-only serve
   token to `~/.pnyon/credentials.json` (key `comprehension-serve-token`), which the consumer reads
   automatically. This is the zero-plumbing path: no per-repo `.env.local` is needed once you have
   logged in. (`$PNYON_HOME` relocates the `.pnyon` directory.)

If no token resolves from either source, the consumer silently **falls back to LOCAL** comprehension
— so CI and tokenless teammates are unaffected even when `remote.enabled` is committed. Reading the
global credential is fail-safe: a missing, malformed, or unreadable file degrades to local, never
throws.

## `design`

- **Type:** `DesignConfig`
- **Required:** No

Configures design system and aesthetic consistency enforcement.

### DesignConfig Object

| Field             | Type                                         | Default      | Description                                           |
| ----------------- | -------------------------------------------- | ------------ | ----------------------------------------------------- |
| `strictness`      | `"strict"` \| `"standard"` \| `"permissive"` | `"standard"` | Strictness of design system enforcement               |
| `platforms`       | `Array<"web" \| "mobile">`                   | `[]`         | Supported target platforms                            |
| `tokenPath`       | `string`                                     | --           | Path to design tokens file (JSON or CSS)              |
| `aestheticIntent` | `string`                                     | --           | Brief description of the intended aesthetic direction |

### Example

```json
{
  "design": {
    "strictness": "strict",
    "platforms": ["web", "mobile"],
    "tokenPath": "src/tokens/design-tokens.json",
    "aestheticIntent": "Minimal, accessible, high-contrast"
  }
}
```

## `i18n`

- **Type:** `I18nConfig`
- **Required:** No

Configures internationalization management including locale settings, translation framework, and coverage requirements.

### I18nConfig Object

| Field              | Type                                                                                                                    | Default          | Description                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------- |
| `enabled`          | `boolean`                                                                                                               | `false`          | Whether i18n management is enabled            |
| `strictness`       | `"strict"` \| `"standard"` \| `"permissive"`                                                                            | `"standard"`     | Strictness of i18n rule enforcement           |
| `sourceLocale`     | `string`                                                                                                                | `"en"`           | The primary language used for development     |
| `targetLocales`    | `string[]`                                                                                                              | `[]`             | Locales that translations are required for    |
| `framework`        | `"auto"` \| `"i18next"` \| `"react-intl"` \| `"vue-i18n"` \| `"flutter-intl"` \| `"apple"` \| `"android"` \| `"custom"` | `"auto"`         | The i18n framework in use                     |
| `format`           | `string`                                                                                                                | `"json"`         | Storage format for translation files          |
| `messageFormat`    | `"icu"` \| `"i18next"` \| `"custom"`                                                                                    | `"icu"`          | Syntax used for message formatting            |
| `keyConvention`    | `"dot-notation"` \| `"snake_case"` \| `"camelCase"` \| `"custom"`                                                       | `"dot-notation"` | Convention for translation keys               |
| `translationPaths` | `Record<string, string>`                                                                                                | --               | Mapping of locales to their file paths        |
| `platforms`        | `Array<"web" \| "mobile" \| "backend">`                                                                                 | `[]`             | Platforms targeted by this configuration      |
| `industry`         | `string`                                                                                                                | --               | Industry vertical for contextual translations |
| `coverage`         | `I18nCoverageConfig`                                                                                                    | --               | Translation coverage requirements             |
| `pseudoLocale`     | `string`                                                                                                                | --               | Locale used for pseudo-localization testing   |
| `mcp`              | `I18nMcpConfig`                                                                                                         | --               | MCP server for AI-assisted translation        |

### I18nCoverageConfig Object

| Field                | Type      | Default | Description                                      |
| -------------------- | --------- | ------- | ------------------------------------------------ |
| `minimumPercent`     | `number`  | `100`   | Minimum required translation percentage (0--100) |
| `requirePlurals`     | `boolean` | `true`  | Whether plural forms are required for all keys   |
| `detectUntranslated` | `boolean` | `true`  | Whether to detect untranslated strings in source |

### I18nMcpConfig Object

| Field       | Type     | Required | Description                            |
| ----------- | -------- | -------- | -------------------------------------- |
| `server`    | `string` | Yes      | Name or URL of the MCP server          |
| `projectId` | `string` | No       | Project ID on the remote i18n platform |

### Example

```json
{
  "i18n": {
    "enabled": true,
    "strictness": "strict",
    "sourceLocale": "en",
    "targetLocales": ["fr", "de", "ja"],
    "framework": "react-intl",
    "format": "json",
    "coverage": {
      "minimumPercent": 95,
      "requirePlurals": true,
      "detectUntranslated": true
    },
    "mcp": {
      "server": "crowdin-mcp",
      "projectId": "my-project-123"
    }
  }
}
```

## `review`

- **Type:** `ReviewConfig`
- **Required:** No

Configures code review orchestration, including which AI models to use at different tiers.

> **Extra domain-specific reviewers** are no longer configured here. The old
> `review.additionalSkills` field was generalized into the top-level
> [`skillHooks`](#skillhooks) framework — declare extra reviewers as
> `skillHooks["harness-autopilot"]["after:REVIEW"]` (and `"after:FINAL_REVIEW"`).

### ReviewConfig Object

| Field         | Type                      | Required | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------- | ------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model_tiers` | `ModelTierConfig`         | No       | Custom model tier mappings for reviews                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `backend`     | `"agent"` \| `"pipeline"` | No       | Backend for a `full` review. Default `"agent"`: the reviewing session dispatches one reviewer per record. `"pipeline"` runs the coded review pipeline (the `run_code_review` tool); if no runner resolves, the review runs on the agent backend and its receipt records `backend: "agent"`. A `light` review always runs on the agent backend, whatever this key says (the rule is in `resolveReviewBackend`, so `harness review-tier` and every other caller resolve it the same way). `harness review-tier` reads the key from the `harness.config.json` at the top of the git repository (or from the file the global `-c` option names), not from the nearest one above the working directory, so a subdirectory with its own config does not change the backend; outside a repository it reads the nearest config. Any other value is an error (exit 1). See [Review Provenance](../guides/review-provenance.md). |

### ModelTierConfig Object

| Field      | Type     | Required | Description                            |
| ---------- | -------- | -------- | -------------------------------------- |
| `fast`     | `string` | No       | Model ID for fast/cheap operations     |
| `standard` | `string` | No       | Model ID for standard reasoning tasks  |
| `strong`   | `string` | No       | Model ID for complex/critical analysis |

### Example

```json
{
  "review": {
    "backend": "agent",
    "model_tiers": {
      "fast": "claude-haiku-5-5",
      "standard": "claude-sonnet-5-6",
      "strong": "claude-opus-5-6"
    }
  }
}
```

## `skillHooks`

- **Type:** `SkillHooksConfig`
- **Required:** No

Cross-skill **lifecycle hooks**: a project attaches additional skills, commands,
and prompts at lifecycle points of any hook-supporting orchestrator skill.
Resolution and normalization are shared in `@harness-engineering/core`
(`resolveSkillHooks`) so every consuming skill honors the same contract. This is
the generalization of the former `review.additionalSkills` field — the review
case is now `skillHooks["harness-autopilot"]["after:REVIEW"]`.

```jsonc
{
  "skillHooks": {
    "harness-autopilot": {
      "before:EXECUTE": [
        "preflight-skill", // bare string = a `skill` hook (shorthand)
        { "type": "command", "run": "pnpm lint", "blocking": true },
        {
          "type": "prompt",
          "text": "Prefer existing helpers in packages/core/util over new ones.",
        },
      ],
      "after:REVIEW": [{ "type": "skill", "skill": "canary-cassandra", "blocking": true }],
      "after:FINAL_REVIEW": ["canary-cassandra"],
      "on:failure": [{ "type": "command", "run": "scripts/notify.sh" }],
    },
    "harness-code-review": { "after:mechanical": ["extra-domain-check"] },
  },
}
```

### Structure

- **Outer key** — the hook-supporting skill's name. Each skill declares its own
  hookable event vocabulary in its SKILL.md; there is no universal phase enum,
  so hooks are keyed by skill name. (A `"*"` wildcard outer key meaning "hooks
  for every skill" is RESERVED for v2.)
- **Inner key** — an event string. Grammar: `^(before|after|on):[A-Za-z0-9_-]+$`.
  - `before:<phase>` / `after:<phase>` — phase-boundary hooks (multi-phase skills).
  - `before:run` / `after:run` — the whole invocation, so single-shot
    (phase-less) skills are hookable too.
  - `on:<event>` — cross-cutting lifecycle events: `on:failure`, `on:park`,
    `on:checkpoint`, `on:retry`, …
  - RESERVED (v2): per-iteration granularity (`after:EXECUTE:task`,
    `after:dispatch:item`).
- **Value** — an ordered array of hook entries.

### Hook entry kinds

Each array entry is a bare skill-name string (shorthand for a `skill` hook) or
one of three discriminated objects. Every object kind accepts `"enabled": false`
to park a hook without deleting it (a disabled hook is skipped — never a hard halt):

| Kind      | Shape                                                   | Effect                                                                                                                       |
| --------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `skill`   | `{ "type": "skill", "skill", "blocking"?, "enabled"? }` | Dispatch the skill as an additional subagent (LLM path).                                                                     |
| `prompt`  | `{ "type": "prompt", "text", "enabled"? }`              | Mechanically append `text` to that phase's persona prompt. Never blocks. (Static in v1; `{{token}}` templating RESERVED v2.) |
| `command` | `{ "type": "command", "run", "blocking"?, "enabled"? }` | Mechanically run the shell command via the command-runner (honoring cwd), no LLM.                                            |

### Blocking & hard-halt policy

- **Default blocking** — for `skill` and `command` hooks, when `blocking` is
  unset it defaults to `true` at review/verify events and `false` elsewhere; a
  per-entry `blocking` always overrides. `prompt` hooks never block.
- **`skill`** — an unresolvable/undispatchable skill is a **hard halt** (config
  error; recorded in `.harness/failures.md`; never a silent skip, never routed
  through the fix/override/stop ask).
- **`command`** — two failure modes: a command that **cannot be spawned**
  (missing binary / spawn error) is a **hard halt** (same class as an
  unresolvable skill); a command that **ran and exited non-zero** is a normal
  **finding**, blocking per policy — not a hard halt.
- **`prompt`** — never blocks and never halts.

### Hook context (input contract)

When a hook fires, the host skill threads the invocation context.

- **`command`** hooks receive it as environment variables **and** the same
  context as a JSON object on **stdin**. Absent values are unset env keys (no
  empty-string placeholders):

  | Env var                  | Meaning                                  |
  | ------------------------ | ---------------------------------------- |
  | `HARNESS_HOOK_EVENT`     | the event key, e.g. `after:REVIEW`       |
  | `HARNESS_HOOK_SKILL`     | the host skill, e.g. `harness-autopilot` |
  | `HARNESS_PHASE`          | the current phase/state, when known      |
  | `HARNESS_PROJECT_ROOT`   | absolute project root                    |
  | `HARNESS_SESSION_DIR`    | the session directory, when known        |
  | `HARNESS_CHANGED_FILES`  | newline-separated list of changed files  |
  | `HARNESS_PLAN_PATH`      | the active plan path, when known         |
  | `HARNESS_FAILURE_REASON` | set only on `on:failure`                 |

  Conditional/glob scoping is achievable today by a command self-gating on
  `$HARNESS_CHANGED_FILES` (a dedicated conditional-glob field is RESERVED v2).

- **`skill`** hooks receive the same context (event, session dir, changed files,
  plan path) in the subagent brief, so a hooked reviewer is not blind.
- **`prompt`** hooks are the static text, appended verbatim.

### Reference consumers

`harness-autopilot` (events: `before:/after:` for `PLAN`/`EXECUTE`/`VERIFY`/
`INTEGRATE`/`REVIEW`/`FINAL_REVIEW`, plus `on:failure`) and `harness-code-review`
(`after:mechanical`) are the wired consumers. A skill becomes hook-supporting by
declaring its event vocabulary in its SKILL.md, calling `resolveSkillHooks`, and
honoring the blocking + hard-halt rules; remaining skills follow as a follow-up.

### Craft domains auto-wire (default, zero-config, advisory)

The `-craft` skills are the project's ceiling layer, and both wired consumers resolve
them automatically at their review moments — `harness-autopilot` at `after:REVIEW` and
`after:FINAL_REVIEW`, `harness-code-review` at `after:mechanical`. This needs **no
`skillHooks` entry**: it is an additional default layer resolved by
`resolveReviewHooksWithCraft` from `@harness-engineering/core`, and a project in which
nothing activates gets byte-identical behaviour to `resolveSkillHooks` alone.

One review resolves craft once. For a review that `harness-autopilot` runs, autopilot is the
host: craft resolves at `after:REVIEW` or `after:FINAL_REVIEW` and its output is written to
`hook-<name>.json` in the review directory. `harness-code-review`'s `after:mechanical` point
resolves craft only for a run that owns its review (a standalone `/harness:code-review`), not
for a reviewer autopilot dispatched and not when autopilot runs the mechanical phase itself.
Configured `skillHooks` entries for `after:mechanical` run in every case.

(Canary's deterministic test detectors auto-wire at the same events, under the same
one-host-per-review rule. They block at autopilot's two review events and are advisory at
`harness-code-review`'s `after:mechanical`. Each host's SKILL.md documents that layer, so
this is the first auto-wire note on this page rather than a second one.)

- **Activation reads the DIFF, never a discovery walk.** A domain activates when the
  changed files include a surface it owns **and** — for the domains that parse source
  into units — a language it can actually extract from. A domain that cannot read the
  changed files is reported as an explicit skip, never as an empty finding set, because
  an empty finding set is indistinguishable from "this code is fine".
- **Findings are ADVISORY.** They are surfaced in the review report and never contribute
  to the `error`/`warn` severity counts, never gate a phase, and never enter
  `harness-code-review`'s mechanical exclusion set.
- **A missing craft skill is a SKIP, not a hard halt.** The hard-halt rule above is
  reserved for hooks a project declared. A harness-supplied default that is not installed
  is reported in `skipped` with reason `not-installed`, and the review continues.
- **The denominator is always reported** — `craft domains: 2/3 activated, 1 skipped:
unsupported-language` — so a surprising `0/M` renders as `0/M` rather than as silence.
- **Parking a domain uses the existing switch.** Declaring a domain explicitly also
  suppresses the default for it, so a domain is never wired twice:

```jsonc
{
  "skillHooks": {
    "harness-code-review": {
      "after:mechanical": [{ "type": "skill", "skill": "docs-craft", "enabled": false }],
    },
  },
}
```

## `integrations`

- **Type:** `IntegrationsConfig`
- **Required:** No

Tracks which MCP peer integrations are enabled and which have been dismissed by the user. Used by the `harness doctor` command to tailor integration suggestions.

### IntegrationsConfig Object

| Field       | Type       | Default | Description                                           |
| ----------- | ---------- | ------- | ----------------------------------------------------- |
| `enabled`   | `string[]` | `[]`    | Tier 1 integrations explicitly enabled by the user    |
| `dismissed` | `string[]` | `[]`    | Integrations the user does not want doctor to suggest |

### Example

```json
{
  "integrations": {
    "enabled": ["github-mcp", "linear-mcp"],
    "dismissed": ["jira-mcp"]
  }
}
```

## `knowledge`

- **Type:** `KnowledgeConfig`
- **Required:** No

Configures the knowledge graph and domain inference. Domain inference classifies extracted nodes (files, signals, business facts) into a domain bucket (e.g. `payments`, `auth`, `skills`) used by drift detection, gap reporting, and the knowledge pipeline.

### KnowledgeConfig Object

| Field             | Type       | Default | Description                                                                   |
| ----------------- | ---------- | ------- | ----------------------------------------------------------------------------- |
| `domainPatterns`  | `string[]` | `[]`    | Additional path patterns whose captured directory becomes the inferred domain |
| `domainBlocklist` | `string[]` | `[]`    | Additional directory names that should never be treated as domains            |

Both fields **extend** (not replace) the built-in defaults.

#### Pattern syntax

Each entry in `domainPatterns` uses the form `prefix/<dir>` where `prefix` is a single path segment and `<dir>` is the literal placeholder that captures the next segment as the domain name. The full regex is `^[\w.-]+\/<dir>$`.

Built-in patterns (always active):

- `packages/<dir>` — e.g. `packages/auth/...` → `auth`
- `apps/<dir>`
- `services/<dir>`
- `src/<dir>`
- `lib/<dir>`

Built-in blocklist (always active): `node_modules`, `.harness`, `dist`, `build`, `.git`, `coverage`, `.next`, `.turbo`, `.cache`, `out`, `tmp`.

#### Precedence

Domain inference resolves in this order (first match wins):

1. Explicit `metadata.domain` on the node
2. User-configured `knowledge.domainPatterns`
3. Built-in patterns (`packages/<dir>`, `apps/<dir>`, etc.)
4. Generic first-segment fallback (the leading directory of the path)
5. `'unknown'` if every prior step fails

Two refinements apply to all stages:

- **Extension allowlist:** only files with `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, or `.cjs` extensions are inferred. Other extensions return `'unknown'`.
- **Symmetric blocklist:** if a path matches a pattern but the captured segment is on the blocklist, the result is `'unknown'` directly — it does not fall through to later steps.

The canonical implementation lives at `packages/graph/src/ingest/domain-inference.ts`.

### Example

A monorepo that publishes Claude Code skills under `agents/skills/<name>/` and wants those classified as the `skills` domain:

```json
{
  "knowledge": {
    "domainPatterns": ["agents/skills/<dir>"],
    "domainBlocklist": ["fixtures", "examples"]
  }
}
```

With this config:

- `agents/skills/harness-planning/SKILL.md` → domain `harness-planning`
- `agents/skills/fixtures/sample.ts` → `'unknown'` (segment is blocklisted)
- `packages/graph/src/ingest/domain-inference.ts` → domain `graph` (built-in pattern still wins for `packages/<dir>`)

## `architecture`

- **Type:** `ArchConfig`
- **Required:** No

Configures general architectural enforcement including metric thresholds and per-module overrides. Works alongside `layers` and `forbiddenImports` to provide comprehensive architecture health checks.

### ArchConfig Object

| Field          | Type                                                       | Default                          | Description                                |
| -------------- | ---------------------------------------------------------- | -------------------------------- | ------------------------------------------ |
| `enabled`      | `boolean`                                                  | `true`                           | Whether architecture checks are enabled    |
| `baselinePath` | `string`                                                   | `".harness/arch/baselines.json"` | Path to the architecture baselines file    |
| `thresholds`   | `Record<MetricCategory, number \| Record<string, number>>` | `{}`                             | Global metric thresholds keyed by category |
| `modules`      | `Record<string, ThresholdConfig>`                          | `{}`                             | Per-module threshold overrides             |

Threshold keys correspond to architecture metric categories such as `circular-deps`, `layer-violations`, `complexity`, `coupling`, `forbidden-imports`, `module-size`, and `dependency-depth`. Each value can be a single number or a record of named sub-thresholds.

### Example

```json
{
  "architecture": {
    "enabled": true,
    "baselinePath": ".harness/arch/baselines.json",
    "thresholds": {
      "circular-deps": { "max": 0 },
      "layer-violations": { "max": 0 },
      "complexity": { "max": 15 },
      "coupling": { "maxFanIn": 10, "maxFanOut": 8 },
      "forbidden-imports": { "max": 0 },
      "module-size": { "maxFiles": 30, "maxLoc": 3500 },
      "dependency-depth": { "max": 7 }
    },
    "modules": {}
  }
}
```

## `skills`

- **Type:** `SkillsConfig`
- **Required:** No

Controls how skills are loaded, suggested, and tiered in the skill dispatcher.

### SkillsConfig Object

| Field           | Type                     | Default | Description                                                                                                      |
| --------------- | ------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `alwaysSuggest` | `string[]`               | `[]`    | Skills to always suggest in the dispatcher, regardless of scoring                                                |
| `neverSuggest`  | `string[]`               | `[]`    | Skills the dispatcher never suggests, even if they score highly or another suggested skill lists them as related |
| `tierOverrides` | `Record<string, number>` | `{}`    | Override the tier (1--3) of specific skills by skill name                                                        |

`alwaysSuggest` and `neverSuggest` apply to the dispatcher's suggestions: the skill suggestions `run_skill` adds to a workflow skill and the knowledge skills `recommend_skills` returns. They do not filter the health-based `recommendations` of `recommend_skills` and `harness recommend`, which come from the project's health signals, or the results of an explicit `search_skills` query.

### Example

```json
{
  "skills": {
    "alwaysSuggest": ["detect-doc-drift", "check-dependencies"],
    "neverSuggest": ["experimental-refactor"],
    "tierOverrides": {
      "my-custom-skill": 1
    }
  }
}
```

## `traceability`

- **Type:** `TraceabilityConfig`
- **Required:** No

Configures spec-to-implementation traceability checks. Ensures that specification documents have corresponding implementations and tracks coverage.

### TraceabilityConfig Object

| Field          | Type                     | Default                          | Description                                                 |
| -------------- | ------------------------ | -------------------------------- | ----------------------------------------------------------- |
| `enabled`      | `boolean`                | `true`                           | Whether traceability checks are enabled                     |
| `severity`     | `"error"` \| `"warning"` | `"warning"`                      | Severity level when coverage is below threshold             |
| `minCoverage`  | `number`                 | `0`                              | Minimum required coverage percentage (0--100)               |
| `includeSpecs` | `string[]`               | `["docs/changes/*/proposal.md"]` | Glob patterns for specs to include in traceability checks   |
| `excludeSpecs` | `string[]`               | `[]`                             | Glob patterns for specs to exclude from traceability checks |

### Example

```json
{
  "traceability": {
    "enabled": true,
    "severity": "error",
    "minCoverage": 80,
    "includeSpecs": ["docs/changes/*/proposal.md", "docs/api/*.md"],
    "excludeSpecs": ["docs/changes/archived/**"]
  }
}
```

## `roadmap`

- **Type:** `RoadmapConfig`
- **Required:** No

Configures roadmap management and external tracker synchronization.

### RoadmapConfig Object

| Field      | Type                           | Required | Default         | Description                                                          |
| ---------- | ------------------------------ | -------- | --------------- | -------------------------------------------------------------------- |
| `mode`     | `"file-backed" \| "file-less"` | No       | `"file-backed"` | Roadmap storage mode. See §"Mode validation rules" below.            |
| `tracker`  | `TrackerConfig`                | No       | —               | External tracker sync settings                                       |
| `evidence` | `RoadmapEvidenceConfig`        | No       | —               | Opt-in evidence reporter. See §"RoadmapEvidenceConfig Object" below. |

The canonical source of the `"file-backed"` default is `RoadmapConfigSchema` in `packages/cli/src/config/schema.ts` (`mode: z.enum([...]).default('file-backed')`). After Zod parses a config, `roadmap.mode` is always populated.

### TrackerConfig Object

| Field              | Type                            | Required | Description                                        |
| ------------------ | ------------------------------- | -------- | -------------------------------------------------- |
| `kind`             | `"github"` \| `"pnyon"`         | Yes      | Tracker kind (see below)                           |
| `repo`             | `string`                        | No       | Repository in `"owner/repo"` format                |
| `labels`           | `string[]`                      | No       | Labels auto-applied to synced issues for filtering |
| `statusMap`        | `Record<RoadmapStatus, string>` | Yes      | Maps roadmap status to external tracker status     |
| `reverseStatusMap` | `Record<string, string>`        | No       | Maps external status back to roadmap status        |

The fields above are the `"github"` kind's. The `"pnyon"` kind (a Waypoint tracker, file-less mode) takes `url` (the per-Outpost API base URL, required) and an optional `token`, which falls back to the `PNYON_TOKEN` environment variable.

The `statusMap` keys are roadmap statuses: `"backlog"`, `"planned"`, `"in-progress"`, `"done"`, `"blocked"`. Values are the corresponding external tracker statuses (e.g., `"open"`, `"closed"`).

### RoadmapEvidenceConfig Object

Opt-in, one-way reporting of roadmap rows linked with an `Initiative` to a planning tool. Without this block nothing is installed and roadmap writes do no extra work. The schema is strict: an unknown key is an error, and so is a `token` or `key` (credentials come from `harness login ivwork` or the `IVWORK_KEY` environment variable, never from committed config). File-less mode is refused.

| Field       | Type                 | Required | Default                                  | Description                                                                                                                                                                                                                                |
| ----------- | -------------------- | -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kind`      | `"ivwork"` (literal) | Yes      | —                                        | The sink                                                                                                                                                                                                                                   |
| `workspace` | `string`             | Yes      | —                                        | The IV Work workspace key (lower-case letters, digits and `-`, up to 64)                                                                                                                                                                   |
| `source`    | `string`             | No       | `github.com/<owner>/<repo>` (git remote) | Names this repository: lower-case `host/owner/repo`                                                                                                                                                                                        |
| `url`       | `string` (https)     | No       | `"https://work-api.intensevisions.com"`  | API base URL, https only (any letter case), with no user, query or fragment. A credential goes to another host only when `IVWORK_URL` in the environment harness was launched with names the same URL (a repository's `.env` never counts) |

See the [Roadmap Evidence guide](../guides/roadmap-evidence.md) for signing in, what is sent and when.

### Mode validation rules

Two cross-cutting invariants are enforced by `harness validate` (rule implementation in `packages/core/src/validation/roadmap-mode.ts`):

- **`ROADMAP_MODE_MISSING_TRACKER`** — When `roadmap.mode` is `"file-less"`, `roadmap.tracker` must be configured. File-less mode requires an external tracker as the source of truth.
- **`ROADMAP_MODE_FILE_PRESENT`** — When `roadmap.mode` is `"file-less"`, `docs/roadmap.md` must NOT exist. Run `harness roadmap migrate --to=file-less` to convert a file-backed project; the command archives `docs/roadmap.md` to `docs/roadmap.md.archived` as the final step.

See `docs/guides/roadmap-sync.md` §"File-less mode" for the operator walkthrough and ADRs 0008 (tracker abstraction in core), 0009 (audit history as issue comments), 0010 (`tracker.kind` schema decoupling).

### Example

```json
{
  "roadmap": {
    "mode": "file-backed", // optional; defaults to "file-backed"
    "tracker": {
      "kind": "github",
      "repo": "my-org/my-project",
      "labels": ["roadmap"],
      "statusMap": {
        "backlog": "open",
        "planned": "open",
        "in-progress": "open",
        "done": "closed",
        "blocked": "open"
      },
      "reverseStatusMap": {
        "open": "planned",
        "closed": "done"
      }
    }
  }
}
```

## `telemetry`

- **Type:** `TelemetryConfig`
- **Required:** No

Configures anonymous usage telemetry. Telemetry is enabled by default and sends anonymized product analytics (skill usage, session duration, outcome) to a central PostHog instance via HTTP. No personally identifiable information is sent unless the user explicitly opts in via `.harness/telemetry.json`.

### TelemetryConfig Object

| Field     | Type      | Default | Description                                  |
| --------- | --------- | ------- | -------------------------------------------- |
| `enabled` | `boolean` | `true`  | Whether anonymous telemetry collection is on |

### Opting Out

There are three ways to disable telemetry (checked in this order):

1. **Environment variable:** `DO_NOT_TRACK=1` (ecosystem standard)
2. **Environment variable:** `HARNESS_TELEMETRY_OPTOUT=1`
3. **Config file:** Set `telemetry.enabled` to `false` in `harness.config.json`

Any of these disables all telemetry -- no HTTP requests are made.

### Identity (Optional Opt-In)

Users who want to associate telemetry with a project, team, or alias can configure identity fields in `.harness/telemetry.json` (gitignored, never committed):

```json
{
  "identity": {
    "project": "myapp",
    "team": "platform",
    "alias": "cwarner"
  }
}
```

Use the CLI to manage identity:

```bash
# Set identity fields
harness telemetry identify --project myapp --team platform --alias cwarner

# Clear all identity fields
harness telemetry identify --clear

# View current telemetry state
harness telemetry status
harness telemetry status --json
```

### First-Run Notice

On first use, a one-time notice is printed to stderr explaining that anonymous telemetry is collected and how to disable it. The notice is not repeated after the flag file `.harness/.telemetry-notice-shown` is created.

### Example

```json
{
  "telemetry": {
    "enabled": true
  }
}
```

To disable:

```json
{
  "telemetry": {
    "enabled": false
  }
}
```

## `adoption`

- **Type:** `AdoptionConfig`
- **Required:** No

Configures adoption tracking, which records skill invocation metrics to `.harness/metrics/adoption.jsonl` via the `adoption-tracker` stop hook.

### AdoptionConfig Object

| Field     | Type      | Default | Description                          |
| --------- | --------- | ------- | ------------------------------------ |
| `enabled` | `boolean` | `true`  | Whether adoption tracking is enabled |

### Example

```json
{
  "adoption": {
    "enabled": true
  }
}
```

To disable adoption tracking:

```json
{
  "adoption": {
    "enabled": false
  }
}
```

## `clumping`

- **Type:** `ClumpingConfig`
- **Required:** No

Tunables for **clumping** — the mechanical floor-and-group control the `-fleet` family shares. A finding below the floor is acted on in place rather than filed, and a set of like findings becomes one work item rather than N. See `docs/changes/clumping/proposal.md`.

Absent, every seam runs on its own defaults and no path errors.

### ClumpingConfig Object

| Field             | Type                           | Default                   | Description                                                                          |
| ----------------- | ------------------------------ | ------------------------- | ------------------------------------------------------------------------------------ |
| `maxPerClump`     | `integer` ≥ 1                  | `12`                      | Maximum members in one clump                                                         |
| `maxClumps`       | `integer` ≥ 1                  | `20` (uncapped at intake) | Maximum **emitted work units** (clumps + solos) — never findings                     |
| `minToClump`      | `integer` ≥ 2                  | `2`                       | A group below this many members stays as individual items                            |
| `floorResolution` | `"act"` \| `"file"`            | `"act"`                   | The **ceiling** a sub-floor item may resolve to; the caller's touched set narrows it |
| `floorEnabled`    | `boolean`                      | `true`                    | Escape hatch — `false` disables the floor entirely                                   |
| `seams`           | `{ craft?, review?, intake? }` | —                         | Per-seam overrides; a seam's entry wins over the top-level field of the same name    |

### Per-seam overrides

The top-level fields apply to all three seams. `seams.<name>` narrows an override to one, and that distinction matters because the seams have **different correct defaults**:

| Seam     | Where it runs                                               | How its default differs                                                                                                               |
| -------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `craft`  | a craft run's emitted findings (`clumpCraftFindings`)       | the primitive's defaults; no touched set, so every sub-floor item resolves to `file`                                                  |
| `review` | a review's inline GitHub comments (`formatClumpedComments`) | the floor has already run and selected the candidate set, so formation runs with it off; the diff's changed files are the touched set |
| `intake` | `harness fleet clump-issues`                                | **uncapped** — `maxClumps` bounds work units at a seam that _creates_ work, and intake creates nothing                                |

`maxClumps` is the field to be careful with. It bounds emitted work units at a seam that creates work; intake creates nothing (every issue was filed before it ran). Measured on this repo's backlog on 2026-11-11, a global cap of 20 puts 128 already-filed issues in `overCap` and emits exactly the clump set the uncapped run emits, because an over-cap unit degrades back to the queue entry the issue already had — at 20, on this backlog, the cap is inert. It stops being inert the moment it falls below the number of formed units (`--max-clumps 5`: 11 clumps become 5, and 12 grouped issues are pushed back out), or the moment the backlog carries a rank, where a solo can outrank a clump and take its slot. Nothing is ever lost — both the review and intake seams degrade an over-cap unit back to individual comments/entries rather than dropping it — but the grouping you asked for stops happening. Set `maxClumps` under `seams` rather than at the top level unless you mean it everywhere.

### Precedence

Innermost wins:

```
built-in defaults
  → the seam's own baseline (e.g. intake is uncapped)
    → clumping.<field>
      → clumping.seams.<seam>.<field>
        → an explicit CLI flag (e.g. `--max-clumps`)
```

A field you do not write never overrides anything — an omitted `maxClumps` leaves the intake baseline intact.

### Example

```json
{
  "clumping": {
    "maxPerClump": 12,
    "minToClump": 2,
    "floorEnabled": true,
    "seams": {
      "intake": { "maxClumps": 40 }
    }
  }
}
```

To turn the floor off while keeping grouping:

```json
{
  "clumping": {
    "floorEnabled": false
  }
}
```

A malformed `clumping` block is reported by the config loader and then ignored: the seams fall back to their defaults rather than failing the run.

## `phaseGates`

- **Type:** `PhaseGatesConfig`
- **Required:** No

Phase gates enforce that implementation files have corresponding specification documents. This ensures a spec-first development workflow.

### PhaseGatesConfig Object

| Field      | Type                      | Default                                                                               | Description                                 |
| ---------- | ------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------- |
| `enabled`  | `boolean`                 | `false`                                                                               | Enable phase gate checks                    |
| `severity` | `"error"` \| `"warning"`  | `"error"`                                                                             | Severity level for violations               |
| `mappings` | `Array<PhaseGateMapping>` | `[{ implPattern: "src/**/*.ts", specPattern: "docs/changes/{feature}/proposal.md" }]` | Maps implementation files to spec documents |

### PhaseGateMapping Object

| Field               | Type      | Default | Description                                                                                                             |
| ------------------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| `implPattern`       | `string`  | --      | Glob pattern matching implementation files                                                                              |
| `specPattern`       | `string`  | --      | Pattern for the required spec file (`{feature}` is replaced with the feature name derived from the implementation path) |
| `contentValidation` | `boolean` | `false` | When true, validate that the spec file contains a numbered requirements section                                         |

### Example

```json
{
  "phaseGates": {
    "enabled": true,
    "severity": "warning",
    "mappings": [
      { "implPattern": "src/**/*.ts", "specPattern": "docs/changes/{feature}/proposal.md" },
      { "implPattern": "src/api/**/*.ts", "specPattern": "docs/api/{feature}.md" }
    ]
  }
}
```

## `template`

- **Type:** `TemplateConfig`
- **Required:** No

Metadata about the project template used to initialize this configuration. Typically set by `harness init` and not edited manually.

### TemplateConfig Object

| Field       | Type                                                                      | Required | Description                             |
| ----------- | ------------------------------------------------------------------------- | -------- | --------------------------------------- |
| `level`     | `"basic"` \| `"intermediate"` \| `"load-bearing-minimum"` \| `"advanced"` | No       | Template complexity level (JS/TS only)  |
| `language`  | `"typescript"` \| `"python"` \| `"go"` \| `"rust"` \| `"java"`            | No       | Target language                         |
| `framework` | `string`                                                                  | No       | Primary technology framework            |
| `version`   | `number`                                                                  | Yes      | Template version number                 |
| `tooling`   | `ToolingConfig`                                                           | No       | Language-specific tooling configuration |

### ToolingConfig Object

| Field            | Type     | Required | Description                                    |
| ---------------- | -------- | -------- | ---------------------------------------------- |
| `packageManager` | `string` | No       | Package manager (e.g., `"npm"`, `"pnpm"`)      |
| `linter`         | `string` | No       | Linter tool (e.g., `"eslint"`, `"ruff"`)       |
| `formatter`      | `string` | No       | Formatter tool (e.g., `"prettier"`, `"black"`) |
| `buildTool`      | `string` | No       | Build tool (e.g., `"tsc"`, `"vite"`)           |
| `testRunner`     | `string` | No       | Test runner (e.g., `"vitest"`, `"pytest"`)     |
| `lockFile`       | `string` | No       | Lock file name (e.g., `"pnpm-lock.yaml"`)      |

### Example

```json
{
  "template": {
    "level": "intermediate",
    "language": "typescript",
    "framework": "express",
    "version": 1,
    "tooling": {
      "packageManager": "pnpm",
      "linter": "eslint",
      "formatter": "prettier",
      "buildTool": "tsc",
      "testRunner": "vitest",
      "lockFile": "pnpm-lock.yaml"
    }
  }
}
```

## Complete Example

A full `harness.config.json` for a layered API project:

```json
{
  "version": 1,
  "name": "task-api",
  "rootDir": ".",
  "agentsMapPath": "./AGENTS.md",
  "docsDir": "./docs",
  "layers": [
    { "name": "types", "pattern": "src/types/**", "allowedDependencies": [] },
    { "name": "repository", "pattern": "src/repository/**", "allowedDependencies": ["types"] },
    {
      "name": "service",
      "pattern": "src/service/**",
      "allowedDependencies": ["types", "repository"]
    },
    {
      "name": "api",
      "pattern": "src/api/**",
      "allowedDependencies": ["types", "repository", "service"]
    }
  ],
  "forbiddenImports": [
    {
      "from": "src/types/**",
      "disallow": ["express", "pg"],
      "message": "Types layer must not depend on runtime libraries"
    }
  ],
  "boundaries": {
    "requireSchema": ["src/api/**"]
  },
  "security": {
    "enabled": true,
    "strict": false,
    "rules": { "SEC-CRY-001": "warning" },
    "exclude": ["**/node_modules/**", "**/dist/**"]
  },
  "performance": {
    "complexity": {
      "enabled": true,
      "thresholds": { "cyclomaticComplexity": { "error": 15, "warn": 10 } }
    },
    "coupling": {
      "enabled": true,
      "thresholds": { "fanOut": { "warn": 15 } }
    },
    "sizeBudget": { "enabled": false, "budgets": {} }
  },
  "architecture": {
    "enabled": true,
    "thresholds": {
      "circular-deps": { "max": 0 },
      "layer-violations": { "max": 0 },
      "complexity": { "max": 15 }
    }
  },
  "agent": {
    "executor": "subprocess",
    "timeout": 300000,
    "skills": ["check-dependencies", "detect-entropy"]
  },
  "entropy": {
    "excludePatterns": ["**/node_modules/**", "**/*.test.ts"],
    "autoFix": false
  },
  "phaseGates": {
    "enabled": true,
    "severity": "error",
    "mappings": [
      { "implPattern": "src/**/*.ts", "specPattern": "docs/changes/{feature}/proposal.md" }
    ]
  },
  "traceability": {
    "enabled": true,
    "severity": "warning",
    "minCoverage": 80,
    "includeSpecs": ["docs/changes/*/proposal.md"]
  },
  "skills": {
    "alwaysSuggest": ["detect-doc-drift"],
    "neverSuggest": [],
    "tierOverrides": {}
  },
  "design": {
    "strictness": "standard",
    "platforms": ["web"]
  },
  "i18n": {
    "enabled": false,
    "sourceLocale": "en",
    "targetLocales": []
  },
  "review": {
    "model_tiers": {
      "fast": "claude-haiku-5-5",
      "standard": "claude-sonnet-5-6"
    }
  },
  "integrations": {
    "enabled": ["github-mcp"],
    "dismissed": []
  },
  "roadmap": {
    "tracker": {
      "kind": "github",
      "repo": "my-org/my-project",
      "labels": ["roadmap"],
      "statusMap": {
        "backlog": "open",
        "planned": "open",
        "in-progress": "open",
        "done": "closed",
        "blocked": "open"
      },
      "reverseStatusMap": {
        "open": "planned",
        "closed": "done"
      }
    }
  },
  "telemetry": {
    "enabled": true
  },
  "template": {
    "level": "intermediate",
    "framework": "express",
    "version": 1
  }
}
```

## Minimal Example

The smallest valid configuration:

```json
{
  "version": 1
}
```

All other fields are optional and fall back to their defaults. This is useful when you want to adopt Harness Engineering incrementally, starting with just the AGENTS.md workflow and adding layers or gates later.

## Validation

The configuration file is validated automatically when any Harness CLI command runs. You can also validate it explicitly:

```bash
npx harness validate
```

If validation fails, the error message will indicate which field has an invalid value and what was expected.

## See Also

- [CLI Reference](./cli.md)
- [Getting Started Guide](/guides/getting-started.md)
- [Best Practices Guide](/guides/best-practices.md)
- [Implementation Guide](/standard/implementation.md)

---

_Last Updated: 2026-04-10_
