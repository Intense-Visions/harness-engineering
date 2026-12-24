---
title: Roadmap evidence reporter — an optional `Initiative` row field and a one-way `ivwork` evidence sink
issue: null # opened with the pull request
slug: roadmap-evidence-reporter
status: planned
tier: medium
keywords:
  - roadmap
  - initiative
  - evidence
  - reporter
  - ivwork
  - device-login
  - non-adopter-invariance
  - external-id-discipline
---

# Roadmap evidence reporter

> Let a roadmap row name the product-level initiative it serves, and let harness
> report that row's progress, one way, to a planning tool that shows initiative
> progress from evidence. Nothing is ever written back to the roadmap, and a
> project that does not opt in is unchanged.

## Overview and goals

Teams often plan in two layers: a handful of product initiatives (an owner, a
target date, a status a person sets) and many engineering rows in the harness
roadmap, worked by people and agents. Copying rows into the planning tool one for
one, or syncing both ways, makes two sources of truth. The alternative is
**evidence flowing up**: harness tells the planning tool when a row linked to an
initiative is added, removed or changes status, and the planning tool computes
"8 of 12 rows done, 1 blocked" beside the status a person set.

Goals:

1. A roadmap row can name its initiative with a new optional bullet,
   `- **Initiative:** <kind>:<ref>`, in file-backed mode (monolith and sharded)
   and in file-less mode (the tracker body's `harness-meta` block). It round-trips
   byte for byte and the monolith write guard never refuses it.
2. `manage_roadmap add` and `update` set and clear it, refusing a malformed value
   before anything is written.
3. An opt-in **evidence reporter** sends the linked rows' state to a configured
   sink after every roadmap write and from a `harness roadmap report` command.
4. The first sink is `ivwork`, a public HTTP contract (below), with device login
   for people and named integration keys for unattended jobs.
5. **Non-adopter invariance:** with no `roadmap.evidence` config, nothing is
   installed and the write path does no extra file or network I/O.

## Non-goals

- Copying rows into the planning tool, or reading anything back from it into
  the roadmap. Evidence is one way.
- Changing `roadmap.tracker` sync. A project can use GitHub tracker sync and the
  evidence reporter at the same time; they are separate seams.
- Reporting pull requests. The planning tool learns about pull requests from its
  own source control integration, so nothing can count one twice.
- Reporting from file-less mode. The `Initiative` field round-trips there, but
  the reporter refuses to start in file-less mode with a clear sentence; it can
  be added later through the same body-meta block.
- Network-touching tests (a gated live test is the one exception, Tier B).

## The `Initiative` field

```markdown
### Shared billing export

- **Status:** in-progress
- **Spec:** docs/changes/billing-export/proposal.md
- **Summary:** Export invoices as CSV.
- **Blockers:** —
- **Plan:** —
- **Initiative:** ivwork:F-12
```

- **Shape.** Tracker-neutral `<kind>:<ref>`:
  `^[a-z][a-z0-9-]{1,19}:[A-Za-z0-9._/-]{1,64}$`. A value outside it is a parse
  error naming the row, like an invalid status. A sink narrows it further: the
  `ivwork` sink accepts only `^ivwork:F-[1-9][0-9]{0,6}$`.
- **Model.** `RoadmapFeature.initiative?: string | null`, set by the parser only
  when the row carries a value, so every row without one keeps its exact shape.
  `RoadmapOptionalFieldKey` gains `'Initiative'`, so an authored
  `- **Initiative:** —` survives a round-trip.
- **Placement.** The serializer emits it after `External-ID` (and before
  `Updated-At`), only when it has a value or was authored empty. It never pulls
  in the `Assignee` / `Priority` / `External-ID` block on its own.
- **Write guard.** `Initiative` joins the modeled field keys, so a whole-file
  write never refuses a roadmap that uses it.
- **File-less mode.** The tracker body's `harness-meta` block carries it as
  `initiative: ivwork:F-12`; a value outside the shape is dropped with a warning,
  like other malformed body metadata. Trackers whose body carries the block
  (GitHub Issues, Linear) store it; `manage_roadmap` warns when a tracker did
  not keep it. `harness roadmap migrate --to=file-less` carries it over.
- **Untrusted input.** The ref is checked at parse and again at the sink: a
  request path is built only from encoded, re-checked segments, refusing `.`,
  `..`, `/`, `?`, `#` and whitespace (the External-ID discipline).

### `manage_roadmap`

`add` and `update` take `initiative` (a string; `null` or `""` clears it on
`update`). A value of the wrong shape is refused before anything is written.
With no evidence config the value is stored as given. When an evidence reporter
is configured and reachable, the sink's link check runs first: for `ivwork` it
accepts the feature ref (`F-12`) or the planning tool's current issue key
(`IV-123`), stores the canonical `ivwork:F-12` and prints the initiative's
title. If the sink can't be reached, an `F-<n>` value is stored with a warning
and an issue key is refused, since it can't be resolved.

## The reporter seam

`packages/core/src/roadmap/evidence/` holds a module-level installable reporter,
the same install pattern as the existing opt-in emitter seam:

- Entry points (the CLI and the MCP server) install it after loading config. With
  no `roadmap.evidence` config nothing is installed.
- `applyRoadmapDiff` calls `noteRoadmapWrite(before, after)` after a successful
  write. The reporter diffs the linked rows (added, removed, status changed,
  relinked: a removal under the old ref and an addition under the new) and posts
  a partial report in the background with a 5-second timeout. A failure is
  recorded and printed once, and never fails or delays the write. A CLI command
  flushes for at most 5 seconds before it exits.
- `harness roadmap report` reads the roadmap (it works even where the monolith
  write guard would refuse a write), builds every linked row of this source and
  posts a **snapshot**, so a missed write-time report settles on the next run. It
  is meant for CI. `--dry-run` prints what it would send and sends nothing;
  `--json` prints the per-row answers. It exits non-zero on a failed report or
  any `invalid` row.
- Rows are keyed by `slugifyFeatureName`, the same slug the shard store uses.

## The `ivwork` sink: public contract (v1)

Base URL `https://work-api.intensevisions.com` by default (configurable for tests
and other environments, `https:` only). Every route starts with `/v1`. Requests
send `Accept: application/json` and `User-Agent: harness-engineering/<version>`.

| Method and path          | Auth                             | Purpose                                                                                                                                                     |
| ------------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/device/code`   | none                             | Start a device login (RFC 8628)                                                                                                                             |
| `POST /v1/device/token`  | the device code or refresh token | Exchange a device code, or refresh (rotating)                                                                                                               |
| `POST /v1/device/revoke` | the refresh token                | Log out                                                                                                                                                     |
| `GET /v1/whoami`         | Bearer                           | Which workspace and credential this is (`ETag`)                                                                                                             |
| `GET /v1/features/{ref}` | Bearer                           | The link check: `F-12` or an issue key in, the canonical ref, title, state and whether this credential may report on it out (`ETag`, `If-None-Match` → 304) |
| `POST /v1/evidence`      | Bearer + `Idempotency-Key`       | Report rows                                                                                                                                                 |

A report:

```ts
interface Observation {
  feature: string; // F-12
  key: string; // the row's slug
  name?: string; // 1–200 characters; required unless removed
  status?: 'backlog' | 'planned' | 'in-progress' | 'blocked' | 'needs-human' | 'done';
  removed?: true;
  observedAt: string; // ISO time harness observed the row
}

interface EvidenceReport {
  source: string; // github.com/<owner>/<repo>, lowercased
  snapshot: boolean; // true: every linked row of this source
  observations: Observation[]; // 0–500
}

interface EvidenceAnswer {
  reportId: string;
  results: {
    index: number;
    result: 'applied' | 'unchanged' | 'stale' | 'not_found' | 'invalid';
    message?: string;
  }[];
  removedBySnapshot: number;
}
```

- **Idempotent.** `Idempotency-Key` is one ULID per report, reused only for that
  report's own retries. The same key and body answers the first answer; a
  different body answers 409 `idempotency_mismatch`.
- **Newer wins.** An observation older than the stored one answers `stale`.
- **Errors** are `{ error: { code, message, ref?, retryAfterSeconds? } }` with
  `code` one of `invalid` (400), `unauthenticated` (401, one body for every bad
  credential), `forbidden` (403), `not_found` (404, also outside the
  credential's scope), `idempotency_mismatch` (409), `too_large` (413, over
  128 KiB or 500 observations), `unsupported_media_type` (415),
  `precondition_required` (428, no `Idempotency-Key`), `rate_limited` (429,
  `Retry-After`; harness retries at most twice, 60 seconds in all) and
  `unavailable` (503).
- An integration key in its last 14 days carries `IV-Work-Key-Expires: <date>`;
  harness warns once.

## Config

```json
{
  "roadmap": {
    "evidence": {
      "kind": "ivwork",
      "workspace": "acme"
    }
  }
}
```

| Key         | Required | Meaning                                                                                                                         |
| ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `kind`      | yes      | `"ivwork"`                                                                                                                      |
| `workspace` | yes      | The workspace key (`^[a-z0-9][a-z0-9-]{0,63}$`), checked against `whoami`, so a credential in the wrong repository fails loudly |
| `source`    | no       | Default `github.com/<owner>/<repo>` from the git remote, lowercased. Required when there is no remote                           |
| `url`       | no       | The API base. `https:` only                                                                                                     |

The schema is strict: unknown keys fail, and a `token` or `key` key is refused
because the config file is committed.

## Credentials

In order:

1. `IVWORK_KEY` from the environment or the project's `.env`: a named, scoped,
   expiring integration key, for CI.
2. The tokens stored by `harness login ivwork` (device login acting as the
   person): a 1-hour access token and a rotating refresh token.

Neither present: the reporter prints once "IV Work evidence isn't signed in: run
`harness login ivwork` or set `IVWORK_KEY`", and `harness roadmap report` exits
non-zero.

Device-login tokens live in `~/.harness/credentials/ivwork.json`, mode 0600 in a
0700 directory, keyed by API URL and workspace. A refresh takes a lock file beside
it, so two processes never spend the same refresh token. Never in the repository,
never logged. `harness logout ivwork` revokes on the server, then deletes the
entry. An OS keychain store may follow later.

## What is sent

Per linked row: the initiative ref, the row's slug, its name, its status and when
harness observed it (or that it was removed), plus the source name. **Nothing
else from the repository**: never the summary, spec or plan paths, assignee,
blockers, priority, External-ID or any file content.

## Acceptance Criteria

1. When a roadmap row carries `- **Initiative:** ivwork:F-12`, the system shall
   parse it into `initiative`, serialize it back unchanged (monolith, shard and
   file-less body-meta), and the monolith write guard shall not refuse it.
2. When `manage_roadmap add` or `update` is given an `initiative` of the wrong
   shape, the system shall refuse it and write nothing; with no evidence config,
   a well-shaped value shall be stored as given, and `null` shall clear it.
3. When `harness.config.json` has `roadmap.evidence` with kind `ivwork` and a
   credential is available, a `manage_roadmap` write that adds, removes or
   changes the status of a linked row shall send one partial report in the
   background, and the write shall succeed and return as before even if the sink
   is unreachable.
4. With no `roadmap.evidence` config, a roadmap write shall make no evidence file
   or network access.
5. When `harness roadmap report` runs, the system shall send a snapshot of every
   linked row of this source, print the per-row results, and exit non-zero if the
   report failed. With `--dry-run`, it shall send nothing.
6. When `manage_roadmap update` sets `initiative` to an issue key and the sink
   answers the link check, the system shall store `ivwork:F-<n>` and print the
   initiative's title.
7. When `harness login ivwork` succeeds, the system shall store the tokens in
   `~/.harness/credentials/ivwork.json` with mode 0600, refresh them under a lock,
   and `harness logout ivwork` shall revoke them on the server and delete them.
8. The system's tests shall make no network call, and the package shall contain
   no real token and no host but the public default.
