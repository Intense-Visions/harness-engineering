import { describe, it, expect } from 'vitest';
import { ShellLine, isHarmlessGrepPattern } from '../../src/security/grep-pattern';

/** Lines whose grep pattern is excused. */
const HARMLESS = [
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
  `grep '^API_KEY=' .env | head -1`,
  `KEY=$(grep '^API_KEY=' .env | cut -d'=' -f2)`,
  `(grep '^API_KEY=' .env; echo "$X")`,
  `grep -q '^API_KEY=' .env || echo "API_KEY=\${{ secrets.API_KEY }}" >> .env`,
];

/** Fake secrets: joined to the text around them, as a word, and quoted. */
const LITERALS = [
  'hunter2x',
  ' hunter2x ',
  ' Swordfish ',
  ` 'Tr$ecret9' `,
  ` "$A"hunter2x `,
  ' X=hunter2x ',
];

/** Text that makes a badly written pattern backtrack. */
const REPEATED = [
  ...[' ', 'a', 'A', '1', '$', '$a', '${', '${a', '${{', '-', '--a-', '.', './', '.env', '.a', '='],
  ...[
    '^',
    '^a',
    '{ ',
    '{ print $1',
    '\\',
    '\\"',
    '<',
    '>',
    '>&',
    '&',
    '|',
    ';',
    '(',
    ')',
    '`',
    '#',
  ],
  ...['!', '! ', 'if ', 'run: ', '- ', '* ', 'export ', 'a=', '"$a" ', "'", '"', `"'`, ' # '],
];

describe('ShellLine', () => {
  it.each([
    [`grep '^API_KEY=' .env`, 7, "'"],
    [`grep "^API_KEY=" .env`, 7, '"'],
    [`a='x' API_KEY=`, 6, null],
    [`echo "it's API_KEY=`, 11, '"'],
    [`echo "a\\"b API_KEY=`, 11, '"'],
    [`echo 'a\\' API_KEY=`, 11, null],
  ])('%s at %i → %s', (text, index, expected) => {
    expect(new ShellLine(text).openAt(index)?.quote ?? null).toBe(expected);
  });

  it('gives the same answers when one line is asked about many indices', () => {
    const text = `a 'b "c' "d \\" e" 'f\\' g "h`;
    const shared = new ShellLine(text);
    const indices = [...Array(text.length + 1).keys()];
    for (const i of [...indices, ...indices.reverse()]) {
      expect(shared.openAt(i)).toEqual(new ShellLine(text).openAt(i));
    }
  });
});

describe('isHarmlessGrepPattern (capwell#3311)', () => {
  /** Asks about the first `API_KEY` on the line and the quote after its `=`. */
  const closes = (text: string) =>
    isHarmlessGrepPattern(
      new ShellLine(text),
      text.indexOf('API_KEY'),
      text.indexOf('API_KEY=') + 8
    );

  it.each(HARMLESS)('is true when the quote ends the enclosing word: %s', (text) => {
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
    ['a literal in a leading subshell', `(run hunter2x; grep '^API_KEY=' .env)`],
    ['a literal after a leading semicolon', `;run hunter2x; grep '^API_KEY=' .env`],
    ['text joined to a quoted reference', `grep '^API_KEY=' .env || echo "$A"hunter2x`],
    ['text after an input redirect', `grep '^API_KEY=' .env; cat <&3 hunter2x`],
    ['an awk print of a literal', `grep '^API_KEY=' .env | awk '{print "hunter2x"}'`],
    ['an escaped literal', `grep '^API_KEY=' .env; echo \\h\\u\\n\\t`],
    ['a single-quoted dollar path', `grep '^API_KEY=' .env; echo '$ecret.env'`],
    ['a CI fallback', `grep '^API_KEY=' .env || echo "\${{ secrets.K || 'hunter2x' }}"`],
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

  // Every shape above was once found by hand. This one tries all positions.
  it.each(HARMLESS)('is false once a literal is added anywhere in: %s', (text) => {
    const missed: string[] = [];
    for (const before of ['', '(', ';', '`', '! ', 'if ', '# ', '- run: ']) {
      const line = before + text;
      for (let i = 0; i <= line.length; i++) {
        // Inside a pattern or a variable name, the text is part of that name.
        if (/['"]\^[\w.-]*$|\$(?:\{?|\{\{[\s\w.-]*)\w*$/.test(line.slice(0, i))) continue;
        for (const literal of LITERALS) {
          // Nor is a longer variable name a value: `KEYhunter2x=$(…)`.
          if (/^\w+$/.test(literal) && /^\w*=[$"]/.test(line.slice(i))) continue;
          const changed = line.slice(0, i) + literal + line.slice(i);
          if (closes(changed)) missed.push(changed);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  it('stays fast on one long line of any repeated text', () => {
    const slow: string[] = [];
    for (const part of REPEATED) {
      for (const quote of ['', '"', "'"]) {
        // The `X` makes a pattern that has matched so far fail at the end.
        const body = `${part.repeat(60_000 / part.length)}X`;
        const text = `grep '^API_KEY=' .env ${quote}${body}${quote} x`;
        const start = performance.now();
        closes(text);
        if (performance.now() - start > 1_000) slow.push(quote + part);
      }
    }
    expect(slow).toEqual([]);
  }, 60_000);
});
