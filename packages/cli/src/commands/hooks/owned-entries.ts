/**
 * Ownership rules for the `hooks` key of `.claude/settings.json` (#1931).
 *
 * The user edits this file by hand too, so harness owns only the hook
 * entries it wrote — never the whole `hooks` key, and never the file. Every
 * command harness writes (current `buildHookCommand` form and the legacy
 * `node "$(git rev-parse --show-toplevel)/.harness/hooks/<name>.js"` form)
 * runs a script under `.harness/hooks/`; that path is the ownership mark.
 */

type HookEntry = { command?: unknown } & Record<string, unknown>;
type MatcherGroup = { hooks?: unknown } & Record<string, unknown>;

const HARNESS_HOOK_SCRIPT = /\.harness\/hooks\/[\w.-]+\.js/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True when a single hook entry runs a harness-managed script. */
export function isHarnessHookEntry(entry: unknown): boolean {
  return (
    isPlainObject(entry) &&
    typeof (entry as HookEntry).command === 'string' &&
    HARNESS_HOOK_SCRIPT.test((entry as HookEntry).command as string)
  );
}

/**
 * Return a copy of a settings `hooks` value with every harness-owned entry
 * removed. A matcher group or an event is dropped only when stripping
 * emptied it: one the user left empty themselves (`"Notification": []`,
 * `{ "hooks": [] }`) is theirs and is kept, so a settings file holding no
 * harness entries comes back exactly as it was. Anything whose shape is not
 * understood is kept as-is: an entry we cannot read is not an entry we can
 * prove we own.
 */
export function stripHarnessHooks(hooks: unknown): Record<string, unknown> {
  if (!isPlainObject(hooks)) return {};
  const kept: Record<string, unknown> = {};
  for (const [event, groups] of Object.entries(hooks)) {
    const keptGroups = Array.isArray(groups) ? stripEventGroups(groups) : groups;
    if (keptGroups !== undefined) kept[event] = keptGroups;
  }
  return kept;
}

/**
 * Strip harness entries from one event's matcher groups. Returns `undefined`
 * when stripping emptied the event (drop it), otherwise the kept groups.
 */
function stripEventGroups(groups: unknown[]): unknown[] | undefined {
  const keptGroups: unknown[] = [];
  let strippedGroup = false;
  for (const group of groups) {
    if (!isPlainObject(group) || !Array.isArray((group as MatcherGroup).hooks)) {
      keptGroups.push(group);
      continue;
    }
    const entries = (group as MatcherGroup).hooks as unknown[];
    const userEntries = entries.filter((e) => !isHarnessHookEntry(e));
    if (userEntries.length === entries.length) {
      keptGroups.push(group);
    } else if (userEntries.length > 0) {
      keptGroups.push({ ...group, hooks: userEntries });
    } else {
      strippedGroup = true;
    }
  }
  return keptGroups.length === 0 && strippedGroup ? undefined : keptGroups;
}
