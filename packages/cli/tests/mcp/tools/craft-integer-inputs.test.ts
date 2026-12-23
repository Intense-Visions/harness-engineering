// packages/cli/tests/mcp/tools/craft-integer-inputs.test.ts
//
// The #1921 class on the MCP side: every numeric craft input (`maxFiles`, the
// per-file caps, `promptBudget`, `prLimit`) must be refused with a tool error
// when it is not an integer at or above its minimum, the same bound the CLI's
// `integerFlag` enforces. Before the fix `maxFiles: -1` reached
// `slice(0, -1)` and silently dropped the last file, `1.5` truncated, `0`
// critiqued nothing, and each came back as a normal-looking critique.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { apiCraftDefinition, handleApiCraft } from '../../../src/mcp/tools/api-craft';
import {
  cliErgonomicsCraftDefinition,
  handleCliErgonomicsCraft,
} from '../../../src/mcp/tools/cli-ergonomics-craft';
import { codeCraftDefinition, handleCodeCraft } from '../../../src/mcp/tools/code-craft';
import { copyCraftDefinition, handleCopyCraft } from '../../../src/mcp/tools/copy-craft';
import { designCraftToolDefinition, handleDesignCraft } from '../../../src/mcp/tools/design-craft';
import { docsCraftDefinition, handleDocsCraft } from '../../../src/mcp/tools/docs-craft';
import {
  knowledgeCraftDefinition,
  handleKnowledgeCraft,
} from '../../../src/mcp/tools/knowledge-craft';
import { namingCraftDefinition, handleNamingCraft } from '../../../src/mcp/tools/naming-craft';
import {
  securityCraftDefinition,
  handleSecurityCraft,
} from '../../../src/mcp/tools/security-craft';
import { specCraftDefinition, handleSpecCraft } from '../../../src/mcp/tools/spec-craft';
import { testCraftDefinition, handleTestCraft } from '../../../src/mcp/tools/test-craft';
import {
  CRAFT_INTEGER_INPUT_MINIMUMS,
  craftIntegerInputError,
} from '../../../src/shared/craft/scope';

type Response = { content: Array<{ type: string; text: string }>; isError?: boolean };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each tool has its own input type
type Handler = (input: any) => Promise<Response>;
interface SchemaProperty {
  type?: string;
  minimum?: number;
}
interface Tool {
  definition: {
    name: string;
    inputSchema: { properties: Record<string, SchemaProperty> };
  };
  handle: Handler;
}

const TOOLS: Tool[] = [
  { definition: apiCraftDefinition, handle: handleApiCraft },
  { definition: cliErgonomicsCraftDefinition, handle: handleCliErgonomicsCraft },
  { definition: codeCraftDefinition, handle: handleCodeCraft },
  { definition: copyCraftDefinition, handle: handleCopyCraft },
  { definition: designCraftToolDefinition, handle: handleDesignCraft as Handler },
  { definition: docsCraftDefinition, handle: handleDocsCraft },
  { definition: knowledgeCraftDefinition, handle: handleKnowledgeCraft },
  { definition: namingCraftDefinition, handle: handleNamingCraft },
  { definition: securityCraftDefinition, handle: handleSecurityCraft },
  { definition: specCraftDefinition, handle: handleSpecCraft },
  { definition: testCraftDefinition, handle: handleTestCraft },
];

/** Every top-level numeric input a craft tool advertises, per tool. */
function numericInputs(tool: Tool): Array<[string, SchemaProperty]> {
  return Object.entries(tool.definition.inputSchema.properties).filter(
    ([, prop]) => prop.type === 'number' || prop.type === 'integer'
  );
}

const CASES = TOOLS.flatMap((tool) =>
  numericInputs(tool).map(([name]) => ({ tool: tool.definition.name, name, handle: tool.handle }))
);

describe('craft MCP numeric inputs (#1921 class)', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-int-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('the sweep found numeric inputs to check', () => {
    // Positive control: a sweep that found nothing would pass vacuously.
    expect(CASES.length).toBeGreaterThanOrEqual(20);
  });

  it('every advertised numeric input has a bound, and the schema states it as an integer', () => {
    for (const tool of TOOLS) {
      for (const [name, prop] of numericInputs(tool)) {
        const where = `${tool.definition.name}.${name}`;
        expect(CRAFT_INTEGER_INPUT_MINIMUMS[name], where).toBeTypeOf('number');
        expect(prop.type, where).toBe('integer');
        expect(prop.minimum, where).toBe(CRAFT_INTEGER_INPUT_MINIMUMS[name]);
      }
    }
  });

  it.each(CASES)('$tool refuses invalid `$name` values with a tool error', async (c) => {
    const min = CRAFT_INTEGER_INPUT_MINIMUMS[c.name] as number;
    for (const bad of [min - 1, -1, 1.5, '5', Number.NaN]) {
      const res = await c.handle({ path: dir, mode: 'in-session', [c.name]: bad });
      expect(res.isError, `${c.tool} ${c.name}=${String(bad)}`).toBe(true);
      const { error } = JSON.parse(res.content[0]!.text) as { error: string };
      expect(error).toContain(`${c.tool}: \`${c.name}\` must be an integer >= ${min}`);
    }
  });

  it('names NaN and Infinity in the error instead of printing "got null"', () => {
    // JSON.stringify(NaN) and JSON.stringify(Infinity) are both "null", a value
    // the caller never sent.
    expect(craftIntegerInputError('t', { maxFiles: Number.NaN })).toContain('got NaN.');
    expect(craftIntegerInputError('t', { maxFiles: Infinity })).toContain('got Infinity.');
    expect(craftIntegerInputError('t', { maxFiles: '5' })).toContain('got "5".');
  });

  it('accepts each input at its minimum and when absent or null', () => {
    for (const [name, min] of Object.entries(CRAFT_INTEGER_INPUT_MINIMUMS)) {
      expect(craftIntegerInputError('t', { [name]: min })).toBeNull();
      expect(craftIntegerInputError('t', { [name]: min + 7 })).toBeNull();
      expect(craftIntegerInputError('t', { [name]: undefined })).toBeNull();
      expect(craftIntegerInputError('t', { [name]: null })).toBeNull();
    }
  });
});
