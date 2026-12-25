#!/usr/bin/env node
// First: snapshot the launch environment before a repository's .env is loaded.
import './launch-env';
// Then the project's .env, without the variables it may not set (NODE_OPTIONS, GIT_*, ...).
import './load-project-env';
import { startServer } from '../mcp/index.js';

startServer().catch((error: unknown) => {
  console.error('Failed to start MCP server:', error);
  process.exit(1);
});
