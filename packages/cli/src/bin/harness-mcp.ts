#!/usr/bin/env node
// First: snapshot the launch environment before a repository's .env is loaded.
import './launch-env';
import 'dotenv/config';
import { startServer } from '../mcp/index.js';

startServer().catch((error: unknown) => {
  console.error('Failed to start MCP server:', error);
  process.exit(1);
});
