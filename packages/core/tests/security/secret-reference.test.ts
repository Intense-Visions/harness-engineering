import { describe, it, expect } from 'vitest';
import {
  isReferenceOnlySecretValue,
  extractQuotedSecretValue,
  QuoteTracker,
  hasLiteralSecret,
  isHarmlessGrepPattern,
} from '../../src/security/secret-reference';

describe('QuoteTracker', () => {
  it.each([
    [`grep '^API_KEY=' .env`, 7, "'"],
    [`grep "^API_KEY=" .env`, 7, '"'],
    [`a='x' API_KEY=`, 6, null],
    [`echo "it's API_KEY=`, 11, '"'],
    [`echo "a\\"b API_KEY=`, 11, '"'],
    [`echo 'a\\' API_KEY=`, 11, null],
  ])('%s at %i → %s', (text, index, expected) => {
    expect(new QuoteTracker(text).openAt(index)?.quote ?? null).toBe(expected);
  });

  it('gives the same answers when one tracker is asked about many indices', () => {
    const text = `a 'b "c' "d \\" e" 'f\\' g "h`;
    const shared = new QuoteTracker(text);
    const indices = [...Array(text.length + 1).keys()];
    for (const i of [...indices, ...indices.reverse()]) {
      expect(shared.openAt(i)).toEqual(new QuoteTracker(text).openAt(i));
    }
  });
});

describe('isHarmlessGrepPattern (capwell#3311)', () => {
  /** Asks about the first `API_KEY` on the line and the quote after its `=`. */
  const closes = (text: string) =>
    isHarmlessGrepPattern(
      new QuoteTracker(text),
      text.indexOf('API_KEY'),
      text.indexOf('API_KEY=') + 8
    );

  it.each([
    `grep '^API_KEY=' .env`,
    `grep "^EXPO_API_KEY=" .env`,
    `grep '^API_KEY='`,
    `$(grep '^API_KEY=')`,
    `grep '^API_KEY='|cut -d= -f2`,
    `grep '^API_KEY='; echo`,
    `grep '^API_KEY='&& echo`,
    `grep '^API_KEY='>.env.bak`,
    `grep '^expo.app-API_KEY=' "apps/mobile/.env.production"`,
    `grep '^API_KEY=' "$ENV_FILE" \${DIR}/.env 2>/dev/null || exit 1`,
    `grep -m1 --only-matching '^API_KEY=' .env | tail -n 1 | tr -d '"'`,
    `if ! grep -q '^API_KEY=' .env; then exit 1; fi`,
    `grep '^API_KEY=' .env || echo ""`,
    `grep -q '^API_KEY=' .env || echo "API_KEY=$API_KEY" >> .env`,
    `grep '^API_KEY=' config.yml 2>/dev/null | cut -d : -f 2,3`,
    `if [ -z "$X" ]; then grep '^API_KEY=' "$DIR/.env"; fi`,
    `if [ -f .env ]; then export KEY=$(grep '^API_KEY=' .env); fi`,
    `KEY=$(grep '^API_KEY=' .env 2>&1) && OTHER=$(egrep '^OTHER_KEY=' .env | cut -d= -f2-)`,
    `grep '^API_KEY=' .env | awk -F= '{print $2}'`,
    `grep '^API_KEY=' .env; OTHER_TOKEN="$CI_OTHER_TOKEN"`,
  ])('is true when the quote ends the enclosing word: %s', (text) => {
    expect(closes(text)).toBe(true);
  });

  it.each([
    ['a nested literal of the other quote type', `echo "API_KEY='abc'"`],
    ['no enclosing string', `API_KEY="abc"`],
    ['an unquoted value', `grep '^API_KEY=x`],
    ['a string that closed before the name', `x='a'API_KEY=' b'`],
    ['a string that opened well before the name', `don't API_KEY=' b'`],
    ['a name with no anchor', `echo 'API_KEY=' x`],
    ['a quoted fallback', `$(grep '^API_KEY=' .env || echo "hunter2RealValue99")`],
    ['an unquoted fallback', `$(grep '^API_KEY=' .env || echo hunter2RealValue99)`],
    ['a short fallback with a digit', `$(grep '^API_KEY=' .env || echo hunter2)`],
    ['a letters-only fallback', `$(grep '^API_KEY=' .env || echo correcthorsebattery)`],
    ['a fallback with slashes', `grep '^API_KEY=' .env || echo 'API_KEY=wJalr/K7MD+bPx' >> .env`],
    ['a spaced fallback', `grep '^API_KEY=' .env || echo 'API_KEY=horse staple tree' >> .env`],
    ['a fallback with a dollar', `grep '^API_KEY=' .env || echo 'API_KEY=Tr$ecret9Xq' >> .env`],
    ['a whole-dollar fallback', `grep '^API_KEY=' .env || echo '$ecretXq'`],
    ['a fallback with operators', `grep '^API_KEY=' .env || echo 'p@ss&word!x(foo'`],
    ['a dotted fallback', `grep '^API_KEY=' .env || echo correct.horse.battery`],
    ['a literal inside then', `if grep '^API_KEY=' .env; then echo swordf; fi`],
    ['a literal written first', `echo 'API_KEY=hunter2x' > .env && grep -q '^API_KEY=' .env`],
    ['a here-string', `grep '^API_KEY=' <<< "x=hunter2"`],
    ['a literal after a leading if', `if run hunter2x; then grep '^API_KEY=' .env; fi`],
    ['a literal after a leading !', `! run hunter2x || grep '^API_KEY=' .env`],
    ['a literal after a redirect', `run 2>&1 hunter2x; grep '^API_KEY=' .env`],
    ['an awk literal', `grep '^API_KEY=' .env || awk 'BEGIN{print "hunter2x"}' >> .env`],
    ['a second grep for a value', `grep '^API_KEY=' .env; grep 'API_KEY=hunter2x' .env`],
    ['an unquoted grep for a value', `grep '^API_KEY=' .env; grep API_KEY=hunter2x .env`],
    ['a comparison with a literal', `grep '^API_KEY=' .env; [ $KEY = hunter2x ]`],
    ['a piped grep for a value', `grep '^API_KEY=' .env | cut -d= -f2 | grep -q hunter2x`],
    ['an anchored unquoted grep', `grep '^API_KEY=' .env; grep -q ^API_KEY=hunter2x .env`],
    ['a value joined to an option', `grep '^API_KEY=' .env; grep -eAPI_KEY=hunter2x .env`],
    ['an awk variable', `grep '^API_KEY=' .env | awk -vk=hunter2x '{print $1}'`],
    ['a string left open', `grep '^API_KEY=' .env; cat 'hunter2x`],
    ['text joined to a positional', `grep '^API_KEY=' .env || echo "$1hunter2x"`],
    ['a very long command', `grep '^API_KEY=' .env; echo ${'$AB '.repeat(80)}hunter2x`],
    ['a command after backticks', "K=`grep '^API_KEY=' .env` mysql -phunter2x"],
    ['a command in a comment', `grep '^API_KEY=' .env # cat .env`],
    ['text joined to the pattern', `grep '^API_KEY='hunter2x .env`],
    ['a comment', `grep '^API_KEY=' .env # hunter2`],
    ['an argument after a substitution', `run -e K=$(grep '^API_KEY=' .env) -e T=hunter2x app`],
    ['a command after an assignment', `grep '^API_KEY=' .env; A=$B mysql --password=swordf`],
    ['a pattern that grep does not run', `docker run -e '^API_KEY=' app`],
    ['a punctuated fallback', `grep '^API_KEY=' .env || echo 'API_KEY=p@ss!w0rd#x' >> .env`],
    ['a default inside a reference', `$(grep '^API_KEY=' .env || echo "\${K:-hunter2Real}")`],
    ['a sed replacement', `grep '^API_KEY=' .env && sed -i 's/^API_KEY=.*/API_KEY=hunter2x/' .env`],
    ['a password option', `grep '^API_KEY=' .env; mysql -phunter2`],
    ['text joined to the closing quote', `docker run -e 'API_KEY='hunter2RealValue99 app`],
  ])('is false for %s', (_label, text) => {
    expect(closes(text)).toBe(false);
  });
});

describe('isReferenceOnlySecretValue', () => {
  it.each([
    ['$AUTOAPPROVE_PAT', 'shell bare var'],
    ['${DEPLOY_API_KEY}', 'shell brace var'],
    ['${NAME:-default}', 'shell brace var with default'],
    ['${{ secrets.BASELINE_AUTOAPPROVE_PAT }}', 'CI secrets expression'],
    ['${{ env.MY_ENV }}', 'CI env expression'],
    ['${{ vars.MY_VAR }}', 'CI vars expression'],
    ['${{ secrets.A }}-${{ secrets.B }}', 'two CI expressions joined by punctuation'],
    ['  $TOKEN  ', 'reference with surrounding whitespace'],
    ['$(gh auth token)', 'command substitution'],
    ['$( aws secretsmanager get-secret-value )', 'command substitution with spaces'],
    ['`gh auth token`', 'backtick command substitution'],
    ['$(gh auth token) ${FALLBACK}', 'command substitution + brace ref'],
    ['$(echo sk-ant-live-hidden)', 'literal inside command substitution (documented boundary)'],
  ])('treats %s (%s) as reference-only', (value) => {
    expect(isReferenceOnlySecretValue(value)).toBe(true);
  });

  it.each([
    ['sk-ant-api03-REALLOOKINGKEY0123456789abcdef', 'literal API key'],
    ['hunter2hunter2', 'literal password'],
    ['${PREFIX}sk-live-abc123', 'partial: reference + literal residue'],
    ['prefix-${VAR}', 'partial: literal prefix + reference'],
    ['$(id)-sk-ant-literalsuffix', 'partial: command substitution + literal residue'],
    ['$(a $(b))', 'nested command substitution stays flagged (conservative)'],
    ['', 'empty string'],
    ['   ', 'whitespace only'],
  ])('treats %s (%s) as NOT reference-only', (value) => {
    expect(isReferenceOnlySecretValue(value)).toBe(false);
  });
});

describe('extractQuotedSecretValue', () => {
  it('extracts a double-quoted value', () => {
    expect(extractQuotedSecretValue('TOKEN="$AUTOAPPROVE_PAT"')).toBe('$AUTOAPPROVE_PAT');
  });

  it('extracts a single-quoted value', () => {
    expect(extractQuotedSecretValue("API_KEY='sk-live-abc'")).toBe('sk-live-abc');
  });

  it('returns null when the match carries no quoted value', () => {
    expect(extractQuotedSecretValue('postgres://user:pass@host')).toBeNull();
  });

  // capwell#1372: the value must run to the *matching* close quote. A class
  // excluding both quote types truncates at the first inner quote, and the
  // fragment left behind (`$(sed -n `, `${TOKEN#\`) no longer parses as a
  // reference — so `isReferenceOnlySecretValue` reads it as a literal and the
  // line is reported as a hardcoded secret.
  it('keeps the opposite quote type inside the value', () => {
    expect(extractQuotedSecretValue(`TOKEN="$(sed -n 's/^TOKEN=//p' .env)"`)).toBe(
      `$(sed -n 's/^TOKEN=//p' .env)`
    );
  });

  it('keeps an escaped quote inside the value', () => {
    expect(extractQuotedSecretValue('TOKEN="${TOKEN#\\"}"')).toBe('${TOKEN#\\"}');
  });

  it('extracts values that survive as reference-only end to end', () => {
    const value = extractQuotedSecretValue(`TOKEN="$(sed -n 's/^TOKEN=//p' .env)"`);
    expect(value).not.toBeNull();
    expect(isReferenceOnlySecretValue(value as string)).toBe(true);
  });

  it('still treats a literal containing an escaped quote as a literal', () => {
    const value = extractQuotedSecretValue('TOKEN="abc\\"def-sk-live-9999"');
    expect(value).toBe('abc\\"def-sk-live-9999');
    expect(isReferenceOnlySecretValue(value as string)).toBe(false);
  });
});

describe('hasLiteralSecret', () => {
  const assignment = /(?:api_key|token)\s*=\s*(['"])[^'"]{8,}\1/i;

  it('reads positions from the whole line after a skipped match', () => {
    const line = `CI_TOKEN="$OTHER_TOKEN"; K=$(grep '^API_KEY=' .env | cut -d= -f2)`;
    expect(hasLiteralSecret(assignment, line)).toBe(false);
    expect(hasLiteralSecret(assignment, `${line}; TOKEN="hunter2hunter2"`)).toBe(true);
  });

  it.each([
    ['grep patterns', `grep '^API_KEY=' .env; `],
    ['references', `API_KEY="$ABCDEFGHIJ"; `],
    ['dotenv names', `grep '^API_KEY=' .env "${'.env'.repeat(50_000)}" `],
  ])('stays fast on one long line of %s', (_label, part) => {
    const line = part.repeat(Math.ceil(200_000 / part.length));
    const start = performance.now();
    hasLiteralSecret(assignment, line);
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});
