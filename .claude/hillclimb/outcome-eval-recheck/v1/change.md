Audit patch: the judge is asked for JSON that matches the schema instead of a "structured_output tool"

One line of `packages/intelligence/src/outcome-eval/prompts.ts` changes. The audit patch also changes
`analysis-provider/anthropic.ts`; this eval goes through the `claude` CLI, so it does not test that part.
