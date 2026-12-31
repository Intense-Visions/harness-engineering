// Stands in for the `claude` command. Adds flags so the judge sees only its
// prompt (no repo files, tools, hooks, MCP servers or CLAUDE.md), and keeps the
// raw reply so the runner can read the served model and full usage.
// argv: <raw-output file> <case id> ...the provider's own arguments
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [raw, id, ...args] = process.argv.slice(2);
const fake = process.env.OE_FAKE;
if (fake) { // self-test only: answers without calling any model
  if (fake === 'error') { console.error('API Error: 500 simulated'); process.exit(1); }
  if (fake === 'garbage') { console.log(JSON.stringify({ type: 'result', result: 'I think it is fine.' })); process.exit(0); }
  const c = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'cases.json'), 'utf8')).find((x) => x.id === id);
  const verdict = fake === 'oracle' ? c.expected : fake; // or a constant verdict
  const crit = c.brokenCriterion?.split(',')[0];
  const model = process.env.OE_FAKE_MODEL || args[args.indexOf('--model') + 1];
  const out = JSON.stringify({ type: 'result', result: '', structured_output: { verdict, confidence: verdict === 'NOT_SATISFIED' ? 'high' : 'medium', rationale: 'fake', unmetCriteria: verdict === 'NOT_SATISFIED' ? [fake === 'oracle' ? `Criterion ${crit}: x` : 'everything'] : [] },
    usage: { input_tokens: 1, output_tokens: 1 }, modelUsage: { [model]: { inputTokens: 1, outputTokens: 1, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } } });
  appendFileSync(raw, out + '\n'); console.log(out); process.exit(0);
}
const cwd = mkdtempSync(join(tmpdir(), 'oe-judge-'));
try {
  const env = { ...process.env };
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_EFFORT']) delete env[k];
  const r = spawnSync('claude', [...args, '--safe-mode', '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--effort', 'medium'],
    { cwd, env, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'], timeout: 170_000 });
  if (r.stdout) appendFileSync(raw, r.stdout.trim().replaceAll('\n', ' ') + '\n');
  process.stdout.write(r.stdout ?? ''); process.stderr.write(r.stderr ?? '');
  if (r.error) console.error(r.error.message);
  process.exitCode = r.status ?? 1;
} finally { rmSync(cwd, { recursive: true, force: true }); }
