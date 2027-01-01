/**
 * The changed files of one pull request, past the 100 that `gh pr view --json files` and GraphQL
 * return inline. Only the argv and the parsing: one caller runs `gh` synchronously, another
 * through an injected async runner. Both compare the count with the pull request's
 * `changedFiles`, because the platform serves at most 3,000 files and then looks finished.
 */

/** argv of the paginated REST file list. `repo` is `owner/name`; `host` only off the default. */
export function prFilesArgs(repo: string, pr: number, host?: string): string[] {
  return [
    'api',
    ...(host !== undefined ? ['--hostname', host] : []),
    '--paginate',
    `repos/${repo}/pulls/${pr}/files?per_page=100`,
    // One JSON string a line: pages concatenate cleanly, and no path can break a line.
    '--jq',
    '.[].filename | @json',
  ];
}

/** The paths in the output of {@link prFilesArgs}. */
export function parsePrFiles(stdout: string): string[] {
  return stdout
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as string);
}
