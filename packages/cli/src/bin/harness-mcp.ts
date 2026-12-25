#!/usr/bin/env node
// First: snapshot the launch environment before a repository's .env is loaded.
import './launch-env';
// Then the project's .env, without its code-loading variables (NODE_OPTIONS, ...).
import './load-project-env';
import { startServer } from '../mcp/index.js';

startServer().catch((error: unknown) => {
  console.error('Failed to start MCP server:', error);
  process.exit(1);
});
