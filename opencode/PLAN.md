# Claude-Mem OpenCode Plugin - Implementation Plan

## Executive Summary

| Attribute | Value |
|-----------|-------|
| **Total Tasks** | 8 |
| **Parallel Waves** | 3 |
| **Estimated Effort** | 4-6 hours |
| **Dependencies** | @opencode-ai/plugin, @opencode-ai/sdk |

---

## Task Dependency Graph

```
Wave 1 (Foundation - Parallel):
  [T1] Build Config ──┐
  [T2] Worker Manager ─┼──→ Wave 2
  [T3] Context Injector┘

Wave 2 (Core - Parallel after Wave 1):
  [T4] Event Handler ──┐
  [T5] Custom Tools ───┼──→ Wave 3
  
Wave 3 (Integration - Sequential):
  [T6] Plugin Entry (depends on T1-T5) ──→ [T7] Integration Test ──→ [T8] Documentation
```

---

## Wave 1: Foundation (Parallel)

### T1: Build Configuration

**Goal**: Set up TypeScript project with proper build tooling.

**Files to Create**:
- `opencode/package.json`
- `opencode/tsconfig.json`

**Acceptance Criteria**:
- [ ] `npm install` completes without errors
- [ ] `npm run build` produces `dist/` with ES modules
- [ ] Type definitions generated (`.d.ts` files)

**Implementation**:

```json
// package.json
{
  "name": "claude-mem-opencode",
  "version": "1.0.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "watch": "tsc --watch",
    "clean": "rm -rf dist"
  },
  "devDependencies": {
    "@opencode-ai/plugin": "^0.1.0",
    "@opencode-ai/sdk": "^0.1.0",
    "typescript": "^5.0.0"
  }
}
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "declaration": true,
    "esModuleInterop": true
  },
  "include": ["src/**/*"]
}
```

**Agent Instructions**:
```
TASK: Create build configuration files
EXPECTED OUTCOME: TypeScript project that builds to ES modules
REQUIRED TOOLS: write, bash (npm install, npm run build)
MUST DO: 
  - Use exact versions shown above
  - Verify build produces dist/index.js
MUST NOT DO:
  - Add unnecessary dependencies
  - Use CommonJS modules
CONTEXT: E:\work\popo\code\cloud_doc\claude-mem\opencode\
```

---

### T2: Worker Manager

**Goal**: Module to check worker health and auto-start if needed.

**File**: `opencode/src/worker-manager.ts`

**Acceptance Criteria**:
- [ ] `isWorkerHealthy()` returns true when worker running on port 37777
- [ ] `isWorkerHealthy()` returns false with 2s timeout when worker not running
- [ ] `ensureWorkerRunning()` starts worker if not running
- [ ] `waitForWorker()` polls until healthy or timeout

**Key Functions**:
```typescript
export async function ensureWorkerRunning($: BunShell): Promise<boolean>
async function isWorkerHealthy(): Promise<boolean>
async function startWorker($: BunShell): Promise<void>
async function waitForWorker(): Promise<boolean>
```

**Agent Instructions**:
```
TASK: Create worker-manager.ts module
EXPECTED OUTCOME: Module that manages claude-mem worker lifecycle
REQUIRED TOOLS: write
MUST DO:
  - Use AbortSignal.timeout(2000) for health checks
  - Use $`command &`.quiet() for background process
  - Handle Windows/macOS/Linux paths
  - Export ensureWorkerRunning as main entry point
MUST NOT DO:
  - Block indefinitely
  - Throw unhandled errors
CONTEXT: 
  - Worker runs on http://localhost:37777
  - Worker location: ~/.claude/plugins/marketplaces/thedotmack/
  - Health endpoint: GET /health
```

---

### T3: Context Injector

**Goal**: Module to fetch memory context from worker for system prompt injection.

**File**: `opencode/src/context-injector.ts`

**Acceptance Criteria**:
- [ ] `fetchMemoryContext()` returns string when context available
- [ ] Returns null on timeout or error (graceful degradation)
- [ ] Includes project_path and session_id in request

**Key Functions**:
```typescript
export async function fetchMemoryContext(
  sessionID: string | undefined,
  directory: string
): Promise<string | null>
```

**Agent Instructions**:
```
TASK: Create context-injector.ts module
EXPECTED OUTCOME: Module that fetches memory context from worker API
REQUIRED TOOLS: write
MUST DO:
  - Call GET /context/inject?project_path=...&session_id=...
  - Use 5s timeout
  - Return null on any error (never throw)
  - Parse JSON response and extract context field
MUST NOT DO:
  - Throw exceptions
  - Return undefined (use null)
CONTEXT:
  - Worker API: http://localhost:37777
  - Endpoint returns: { context: string, ... }
```

---

## Wave 2: Core Logic (Parallel, after Wave 1)

### T4: Event Handler

**Goal**: Module to handle OpenCode events and map to worker API calls.

**File**: `opencode/src/event-handler.ts`

**Acceptance Criteria**:
- [ ] `handleSessionCreated()` calls POST /sessions/init
- [ ] `handleToolResult()` calls POST /sessions/:id/observations
- [ ] `handleSessionIdle()` calls summarize + complete endpoints
- [ ] `inferObservationType()` correctly categorizes tool names
- [ ] Session map tracks active sessions

**Key Functions**:
```typescript
export const sessionMap: Map<string, SessionInfo>
export async function handleSessionCreated(sessionID: string, directory: string): Promise<void>
export async function handleToolResult(sessionID: string, part: ToolResultPart): Promise<void>
export async function handleSessionIdle(sessionID: string): Promise<void>
export function inferObservationType(toolName: string): string
```

**Agent Instructions**:
```
TASK: Create event-handler.ts module
EXPECTED OUTCOME: Module that handles OpenCode events and syncs with worker
REQUIRED TOOLS: write
MUST DO:
  - Export sessionMap for cross-module access
  - Define SessionInfo interface with dbId, startTime, directory
  - Use platform: "opencode" in session init
  - Categorize tools: edit/write→file_change, read→file_read, bash/shell→command, etc.
  - Gracefully handle missing sessions (return early, don't throw)
MUST NOT DO:
  - Throw on HTTP errors (log and continue)
  - Forget to delete session from map after completion
CONTEXT:
  - Worker API endpoints in DESIGN.md
  - Session init returns { session_db_id: number }
```

---

### T5: Custom Tools

**Goal**: Native OpenCode tool definitions for mem-search and mem-save.

**File**: `opencode/src/tools.ts`

**Acceptance Criteria**:
- [ ] `memSearchTool` executes search query against worker
- [ ] `memSaveTool` saves observation with current session
- [ ] Both tools have proper JSON Schema parameters
- [ ] Tools gracefully handle worker unavailability

**Key Exports**:
```typescript
export const memSearchTool: ToolDefinition
export const memSaveTool: ToolDefinition
```

**Agent Instructions**:
```
TASK: Create tools.ts with native tool definitions
EXPECTED OUTCOME: Two tool definitions that can be registered with OpenCode
REQUIRED TOOLS: write
MUST DO:
  - Use tool() helper from @opencode-ai/plugin
  - Define proper JSON Schema for parameters
  - mem-search: query (required), limit (optional, default 10)
  - mem-save: text (required), title (optional)
  - Import sessionMap from event-handler for mem-save
MUST NOT DO:
  - Hardcode session IDs
  - Return raw HTTP errors (format nicely)
CONTEXT:
  - Worker search: GET /search?q=...&limit=...
  - Worker save: POST /sessions/:id/observations
```

---

## Wave 3: Integration (Sequential)

### T6: Plugin Entry

**Goal**: Main plugin entry point that wires everything together.

**File**: `opencode/src/index.ts`

**Dependencies**: T1, T2, T3, T4, T5

**Acceptance Criteria**:
- [ ] Plugin exports default function matching Plugin type
- [ ] Calls ensureWorkerRunning on init
- [ ] Registers event handler for session/message events
- [ ] Implements experimental.chat.system.transform hook
- [ ] Registers custom tools

**Implementation Structure**:
```typescript
import type { Plugin, Hooks } from "@opencode-ai/plugin"
import { ensureWorkerRunning } from "./worker-manager"
import { fetchMemoryContext } from "./context-injector"
import { handleSessionCreated, handleToolResult, handleSessionIdle } from "./event-handler"
import { memSearchTool, memSaveTool } from "./tools"

export const ClaudeMemPlugin: Plugin = async ({ directory, $ }) => {
  await ensureWorkerRunning($)
  
  return {
    event: async ({ event }) => { /* ... */ },
    "experimental.chat.system.transform": async (input, output) => { /* ... */ },
    tool: {
      "mem-search": memSearchTool,
      "mem-save": memSaveTool
    }
  }
}

export default ClaudeMemPlugin
```

**Agent Instructions**:
```
TASK: Create main plugin entry point
EXPECTED OUTCOME: Complete plugin that integrates all modules
REQUIRED TOOLS: write, read (to verify module exports)
MUST DO:
  - Export both named (ClaudeMemPlugin) and default export
  - Handle events: session.created, message.part.updated, session.idle
  - Inject context via experimental.chat.system.transform hook
  - Log plugin initialization status
MUST NOT DO:
  - Block on worker startup failure (gracefully degrade)
  - Throw unhandled exceptions from hooks
CONTEXT:
  - See DESIGN.md for complete implementation
  - event.properties.part.type === "tool-result" for tool completion
```

---

### T7: Integration Test

**Goal**: Verify complete plugin functionality.

**Dependencies**: T6

**Acceptance Criteria**:
- [ ] Plugin builds without TypeScript errors
- [ ] Plugin can be loaded by OpenCode (syntax check)
- [ ] Worker manager detects running/stopped worker
- [ ] Context injection hook is triggered

**Manual Test Steps**:
1. Build: `cd opencode && npm run build`
2. Verify output: `ls dist/` shows index.js, index.d.ts
3. Syntax check: `node --check dist/index.js`
4. (If worker running) Test health: `curl http://localhost:37777/health`

**Agent Instructions**:
```
TASK: Run integration verification
EXPECTED OUTCOME: Confirm plugin builds and basic functionality works
REQUIRED TOOLS: bash, read
MUST DO:
  - Run npm install && npm run build
  - Verify no TypeScript errors
  - Check dist/ contains expected files
  - Run syntax check on output
MUST NOT DO:
  - Skip any verification step
  - Mark complete if build fails
CONTEXT: E:\work\popo\code\cloud_doc\claude-mem\opencode\
```

---

### T8: Documentation

**Goal**: Update README and add usage instructions.

**Dependencies**: T7

**Files**:
- `opencode/README.md` (create)
- Update main project README if needed

**Acceptance Criteria**:
- [ ] README explains installation (local file:// and npm)
- [ ] README explains configuration (opencode.json)
- [ ] README documents available tools and hooks
- [ ] README includes troubleshooting section

**Agent Instructions**:
```
TASK: Create comprehensive README.md
EXPECTED OUTCOME: Users can install and configure plugin following README
REQUIRED TOOLS: write
MUST DO:
  - Include quick start with opencode.json config
  - Document both MCP approach and native plugin approach
  - List all registered tools with examples
  - Include troubleshooting for common issues
MUST NOT DO:
  - Duplicate content from main project README
  - Include implementation details (link to DESIGN.md instead)
CONTEXT: Target audience is OpenCode users who want claude-mem integration
```

---

## Execution Instructions

### For Sisyphus Agent

Execute waves in order. Within each wave, tasks can run in parallel.

```
Wave 1: task(T1) || task(T2) || task(T3)
  ↓ (all complete)
Wave 2: task(T4) || task(T5)
  ↓ (all complete)
Wave 3: task(T6) → task(T7) → task(T8)
```

### Verification After Each Task

Every task must pass its acceptance criteria before marking complete:
1. Run any specified commands
2. Check file existence and content
3. Verify no TypeScript/linting errors
4. Document any deviations

### Risk Mitigation

| Risk | Mitigation |
|------|------------|
| OpenCode plugin API changes | Pin @opencode-ai/plugin version |
| Worker not running | Graceful degradation in all modules |
| Windows path issues | Use path.join(), os.homedir() |
| TypeScript build errors | Fix before proceeding to dependent tasks |

---

## Success Criteria

Plan is complete when:
- [ ] All 8 tasks marked complete
- [ ] `npm run build` succeeds in opencode/
- [ ] Plugin can be loaded (syntax check passes)
- [ ] README.md provides clear usage instructions
- [ ] No TypeScript errors in any file

---

## File Tree (Expected Final State)

```
claude-mem/opencode/
├── DESIGN.md          # Design document (exists)
├── PLAN.md            # This file (exists)
├── README.md          # Usage documentation (T8)
├── package.json       # Build config (T1)
├── tsconfig.json      # TypeScript config (T1)
├── src/
│   ├── index.ts       # Plugin entry (T6)
│   ├── worker-manager.ts    # Worker lifecycle (T2)
│   ├── context-injector.ts  # Context fetching (T3)
│   ├── event-handler.ts     # Event handling (T4)
│   └── tools.ts       # Custom tools (T5)
└── dist/              # Built output (after T7)
    ├── index.js
    ├── index.d.ts
    └── ...
```
