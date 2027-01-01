---
schemaVersion: 1
module: 'packages/cli/src/hooks'
sourceHash: '12371b709ecefa5259fad842911665d8b38f62e5a7d637154c53df65a96b4909'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'adoption-tracker.js',
    'agent-retrospect.ts',
    'autonomy-guard.js',
    'block-no-verify.js',
    'cost-tracker.js',
    'format-check.js',
    'launch-failures.ts',
    'node-path.ts',
    'owned-entries.ts',
    'pre-compact-state.js',
    'profiles.ts',
    'protect-config.js',
    'quality-warner.js',
    'read-hook-stdin.js',
    'sentinel-post.js',
    'sentinel-pre.js',
    'session-retrospect-codex.js',
    'session-retrospect-core.d.ts',
    'session-retrospect-core.js',
    'session-retrospect-cursor.js',
    'session-retrospect-gemini.js',
    'session-retrospect.js',
    'strict-quality-gate.js',
    'support-files.test.ts',
    'support-files.ts',
    'telemetry-reporter.js',
    'write-hook-file.ts',
  ]
---

## Interface Contract

```ts
export HOOK_LAUNCHER_FILE
export HOOK_SCRIPTS
export HOOK_SUPPORT_FILES
export NODE_PATH_RECOVERY
export PROFILES
export RETROSPECT_HOOK_ENTRY_NAME
export detectFormatter
export hookLaunchKind
export installAgentRetrospectHooks
export isHarnessHookEntry
export isRetrospectionEnabled
export parseCodexNotifyPayload
export parseHookInput
export readHookLaunchFailures
export readHookStdin
export recordNodePath
export replaceHookCommand
export retrospectLogLine
export retrospectSession
export runFormatCheck
export stripHarnessHooks
export supportFilesFor
export writeCodexNotifyHook
export writeCursorRetrospectHooks
export writeGeminiSessionEndHook
export writeHookFile
```

## Dependency Slice

```
import { REQUIRED_NODE_MAJOR } from '../utils/node-version'
import { parseHookInput, runFormatCheck } from './format-check.js'
import { replaceHookCommand } from './owned-entries'
import { HOOK_SCRIPTS } from './profiles'
import { readHookStdin } from './read-hook-stdin.js'
import { parseCodexNotifyPayload, readHookStdin, retrospectLogLine, retrospectSession } from './session-retrospect-core.js'
import { HOOK_SUPPORT_FILES, supportFilesFor } from './support-files'
import '@harness-engineering/core'
import '@harness-engineering/orchestrator'
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs, { accessSync, appendFileSync, closeSync, existsSync, fsConstants, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs'
import * as fs from 'node:fs'
import os, * as os from 'node:os'
import path, { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import * as path from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'
```
