# Roadmap Evidence

Roadmap evidence lets a planning tool show how a product initiative is going from the roadmap rows that serve it. Harness reports the linked rows; the planning tool shows them beside the initiative. The first, and so far only, sink is **IV Work** (`kind: "ivwork"`).

It is **opt-in and one way**:

- Nothing happens unless `harness.config.json` has a `roadmap.evidence` block. Without it, roadmap writes do no extra work, open no file and make no network call.
- Harness only sends. Nothing is read back into the roadmap, and the planning tool never changes a row.
- A failed report never fails or slows a roadmap write. It is printed once, and the next report or snapshot catches up.

For the design, see [the proposal](../changes/roadmap-evidence-reporter/proposal.md).

## Linking a row: the `Initiative` field

A row joins an initiative through its optional `Initiative` field (see [the Roadmap Guide](./roadmap-sync.md#the-initiative-field)):

```markdown
### Shared billing export

- **Status:** in-progress
- **Spec:** —
- **Summary:** Export invoices as CSV.
- **Blockers:** —
- **Plan:** —
- **Initiative:** ivwork:F-12
```

An IV Work row always holds the feature's ref, `ivwork:F-<n>`. The ref never changes, while the issue key (`IV-123`) moves with the issue. A row with any other `ivwork:` value is listed as not sent, with the reason.

With `roadmap.evidence` configured, `manage_roadmap` `add` and `update` accept the feature in any of four forms: `F-12`, `IV-123`, `ivwork:F-12` and `ivwork:IV-123`. Each is looked up in IV Work (the _link check_) and stored as `ivwork:F-<n>`, and the answer names the feature:

| What happens                                         | Result                                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| IV Work finds the feature                            | `ivwork:F-<n>` is stored, and the feature's title is shown                                     |
| The credential can't see that feature                | The rest of the change is saved; the link is left as it was, with a note                       |
| IV Work can't be asked (offline, not signed in, ...) | An `F-<n>` is stored unchecked, with a warning; an issue key is refused and nothing is written |
| The credential may see but not report on it          | Stored, with a warning that its evidence will be refused until the credential covers it        |

Without the config there is no link check, and the value is stored as given, if it has the `<kind>:<ref>` shape.

## Configuration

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

| Field       | Required | Default                                  | Description                                                                                                            |
| ----------- | -------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `kind`      | Yes      | —                                        | `"ivwork"`                                                                                                             |
| `workspace` | Yes      | —                                        | The IV Work workspace key. A credential for another workspace is refused.                                              |
| `source`    | No       | `github.com/<owner>/<repo>` (git remote) | Names this repository in IV Work: lower case, `host/owner/repo`, no part only dots. Set it when there's no git remote. |
| `url`       | No       | `https://work-api.intensevisions.com`    | The API base. https only, with no user, query or fragment. Another host also needs `IVWORK_URL` (see below).           |

The block is strict: an unknown key is an error, and so is a `token` or `key`, because `harness.config.json` is committed. Credentials never go in config (see below). Evidence needs a file-backed roadmap: file-less mode is refused for now.

## Signing in

Harness uses the first credential it finds:

1. **`IVWORK_KEY`**, an integration key, from the environment or the project's `.env` file. Use this in CI. A key is named, scoped (to the workspace, some teams or some features) and expiring. Make one in IV Work under Settings › Integrations, and store it as a CI secret. When a key nears its expiry, IV Work says so and harness prints the date once.
2. **`harness login ivwork`**, for people. It prints a short code and an address, and opens the address in a browser when it can. The page doesn't fill the code in: type it there yourself, and approve it only if you started it. Harness then keeps a 1-hour access token and a refresh token in `~/.harness/credentials/ivwork.json`. The file has mode 0600 in a 0700 directory and is keyed by API URL and workspace. The refresh token rotates on every use, lives 30 days from its last use and at most 90 days in all, and refreshes run under a lock file beside the credentials, so two harness processes never spend the same token.

```bash
harness login ivwork          # sign in (uses this project's roadmap.evidence url and workspace)
harness login ivwork --no-browser
harness logout ivwork         # revoke the session in IV Work, then delete it here
```

**A repository can't choose where your credential goes.** `url` comes from committed config, so anyone who can change the repository could point it at their own server. Your credential is therefore sent only to IV Work's own API (`https://work-api.intensevisions.com`), unless you name the other host yourself: set `IVWORK_URL` in the environment you start harness from to exactly the configured `url` (the letter case of the scheme and host, and a trailing slash, don't matter; a shorter or longer URL on the same host is not the same URL). Only the environment harness was launched with counts: a `.env` file in the repository can never confirm the host. harness loads the project's `.env` into its environment at startup, so the CLI and the MCP server read `IVWORK_URL` before that load, and an `IVWORK_URL` that only the `.env` sets is ignored. Without it, `IVWORK_KEY` isn't sent and the reporter prints once _IVWORK_KEY is only sent to IV Work's own API, but roadmap.evidence.url is …; nothing was sent_, and `harness login ivwork` refuses to start a sign-in or open a page there. A device login is stored for the URL it was made at, so it is only ever sent back to that host. `harness logout ivwork` needs no confirmation: it only revokes tokens that host issued.

Two cases where the launch environment isn't one you typed. Neither lets a repository do more than it already could:

- **A harness process started by harness.** Its launch environment is whatever its parent passed to it. A maintenance task or agent can start `harness roadmap …` from an orchestrator whose environment already includes the project's `.env`. But that child runs commands the repository chose, so the repository could already make it send anything anywhere.
- **An MCP server entry in the repository's `.mcp.json`.** Claude Code starts a project's MCP server with the `env` that entry names, so that `env` is part of the server's launch environment and can set `IVWORK_URL`. A project's server only starts once you approve it, and approving it already lets the repository choose the command that runs.

If you have neither, the reporter prints once: _IV Work evidence isn't signed in: run `harness login ivwork` or set `IVWORK_KEY`_, and `harness roadmap report` exits non-zero.

A sign-in that was revoked, has expired, or whose refresh token was used twice (IV Work then revokes the whole session) is deleted here, with a message to run `harness login ivwork` again. Once a refresh token has been rotated, presenting it again more than 60 seconds later revokes the whole session, so harness never falls back to an older copy: if a refreshed token can't be saved, the sign-in ends here too.

## What is sent

Per linked row, exactly:

- the feature ref (`F-12`);
- the row's slug (its key in the roadmap, e.g. `shared-billing-export`);
- the row's name, cut to 200 characters;
- its status;
- the time harness observed it.

A row whose link is removed, or that is deleted, is sent as removed, by ref and slug only. Nothing else leaves the repository: no summary, spec or plan path, assignee, blocker, priority, External-ID or file content. Harness reports no pull requests. The report also names the repository (`source`).

## When reports go

- **After every roadmap write**, when configured. That covers `manage_roadmap`, the `harness roadmap` commands, the roadmap auto-sync and tracker sync. Harness sends that write's changes to linked rows in the background, at most 500 rows a report, each with a 5-second timeout that covers the whole send (the credential check, a token refresh and waiting for another process's refresh, not only the upload). The CLI waits at most 5 seconds for pending reports before it exits, and stops any still open, so none keeps the process running.
- **`harness roadmap report`** sends a _snapshot_: every linked row. IV Work marks removed any row of this repository it holds that the snapshot lacks (among the features the credential may report on), so a missed write-time report, an offline laptop or a deleted roadmap file settles on the next run. It only reads the roadmap, so it works even where the single-file write guard refuses to rewrite a hand-edited `docs/roadmap.md`.

```bash
harness roadmap report --dry-run   # print what would be sent; send nothing
harness roadmap report             # send the snapshot, print a row-by-row table
harness roadmap report --json      # the report and the per-row answers as JSON
```

It exits non-zero when the report fails, when a row is answered `invalid` or `not_found`, or when a linked row can't be sent. A snapshot carries at most 500 rows, and a larger one is refused rather than split. Run it in CI on a schedule or after merges, with `IVWORK_KEY`:

```yaml
- run: npx harness roadmap report
  env:
    IVWORK_KEY: ${{ secrets.IVWORK_KEY }}
```

## Troubleshooting

Harness prints IV Work's own sentence with each failure. The codes:

| Code                     | What it means and what to do                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `unauthenticated`        | The credential is missing, revoked or expired. Run `harness login ivwork`, or replace `IVWORK_KEY`.                     |
| `forbidden`              | The credential can't report on that feature or workspace: widen the key's scope, or check `roadmap.evidence.workspace`. |
| `not_found`              | No feature with that ref is visible to the credential. Check the row's `Initiative`.                                    |
| `invalid`                | The report or a row was refused, with the reason. Per row it shows in `harness roadmap report`'s table.                 |
| `rate_limited`           | Too many reports. Harness waits as told and retries twice within a minute, then gives up until the next report.         |
| `unavailable`            | IV Work can't be reached or isn't taking reports. Roadmap writes carry on; run `harness roadmap report` later.          |
| `too_large`              | The report is over the size limit. Snapshots are capped at 500 rows.                                                    |
| `idempotency_mismatch`   | The same report id arrived with a different body. Report it as a harness bug.                                           |
| `precondition_required`  | A conditional request was refused. Report it as a harness bug.                                                          |
| `unsupported_media_type` | The request wasn't JSON. Report it as a harness bug.                                                                    |

Other messages:

- **"the credential is for the IV Work workspace "x", but roadmap.evidence.workspace is "y""**: the credential belongs to another workspace. Harness stops reporting for that run. Sign in to the right workspace, or fix the config.
- **"row "…" (ivwork:…) isn't reported"**: the row's `Initiative` isn't `ivwork:F-<n>`, or its name doesn't make a usable slug. Fix the row.
- **"Your IV Work sign-in has ended"** or **"couldn't be saved after a refresh"**: you'll need to run `harness login ivwork` again. Refresh tokens rotate on every use, and IV Work ends the whole session when an old one comes back. Restoring an older copy of `~/.harness/credentials/ivwork.json` (from a backup, another machine or version control) ends the login the next time it refreshes, so don't copy that file around: sign in on each machine.
- **"IV Work evidence is off for this run: …"**: the `roadmap.evidence` block or `IVWORK_KEY` is malformed. The message names the field.

To stop reporting, remove `roadmap.evidence` from the config. Nothing is installed then, and `Initiative` values stay in the rows as plain text.
