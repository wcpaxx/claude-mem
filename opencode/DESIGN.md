# Claude-Mem → OpenCode 移植方案

## 执行摘要

**结论**: Claude-Mem 可以**优雅地移植到 OpenCode**，无需修改原项目代码。

**推荐方案**: **MCP 方案** (最简实现) + **完整插件方案** (全功能支持)

| 方案 | 实现复杂度 | 功能覆盖 | 推荐度 |
|------|----------|---------|-------|
| **A: MCP 方案** | ⭐ 简单 | 搜索工具 | ✅ 基础 |
| **B: 完整插件方案** | ⭐⭐⭐ 复杂 | 全功能 (事件捕获+上下文注入) | ✅ 完整 |

---

## 技术调研结果

### 1. 上下文注入机制

从 OpenCode 源码 `packages/opencode/src/session/llm.ts` (第 84-91 行) 确认：

```typescript
await Plugin.trigger(
  "experimental.chat.system.transform",
  { sessionID: input.sessionID, model: input.model },
  { system },  // system 是一个 string[] 数组
)
```

**实现方式**：
- Hook 名称: `experimental.chat.system.transform`
- 输入: `{ sessionID?: string; model: Model }`
- 输出: `{ system: string[] }` - 可以修改 system 数组来注入上下文
- 调用时机: 每次 LLM stream 调用前

**claude-mem 插件实现**：
```typescript
"experimental.chat.system.transform": async (input, output) => {
  const context = await fetchMemoryContext(input.sessionID)
  if (context) {
    output.system.push(context)  // 追加记忆上下文
  }
}
```

### 2. MCP 集成

OpenCode 完全支持 MCP，可以直接复用 claude-mem 的 `mcp-server.cjs`。

**配置方式** (opencode.json):
```json
{
  "mcp": {
    "claude-mem": {
      "type": "local",
      "command": ["node", "~/.claude-mem/mcp-server.cjs"],
      "enabled": true,
      "environment": {
        "CLAUDE_MEM_WORKER_URL": "http://localhost:37777"
      }
    }
  }
}
```

**关键发现**：
- 支持 stdio 和 HTTP 两种传输方式
- 工具自动命名为 `{server_name}_{tool_name}` (如 `claude-mem_mem-search`)
- 可以通过 `tools` 配置控制每个 agent 是否启用

### 3. Worker 自动启动

**策略**: 插件初始化时检测 worker 是否运行，未运行则启动。

```typescript
async function ensureWorkerRunning($: BunShell): Promise<boolean> {
  try {
    const response = await fetch(`${BASE_URL}/api/health`, { 
      signal: AbortSignal.timeout(2000) 
    })
    return response.ok
  } catch {
    // Worker 未运行，启动它
    await startWorker($)
    return true
  }
}
```

### 4. OpenCode 插件系统

**插件类型定义** (`packages/plugin/src/index.ts`):

```typescript
export type Plugin = (input: PluginInput) => Promise<Hooks>

export type PluginInput = {
  client: ReturnType<typeof createOpencodeClient>
  project: Project
  directory: string
  worktree: string
  serverUrl: URL
  $: BunShell
}

export interface Hooks {
  event?: (input: { event: Event }) => Promise<void>
  config?: (input: Config) => Promise<void>
  tool?: { [key: string]: ToolDefinition }
  auth?: AuthHook
  "chat.message"?: (input, output) => Promise<void>
  "chat.params"?: (input, output) => Promise<void>
  "chat.headers"?: (input, output) => Promise<void>
  "tool.execute.before"?: (input, output) => Promise<void>
  "tool.execute.after"?: (input, output) => Promise<void>
  "experimental.chat.system.transform"?: (input, output) => Promise<void>
  "experimental.session.compacting"?: (input, output) => Promise<void>
  // ... 更多 hooks
}
```

### 5. 事件系统

OpenCode 使用事件总线 (`packages/opencode/src/bus/index.ts`)：

- `session.created` - 会话创建
- `session.updated` - 会话更新
- `session.deleted` - 会话删除
- `session.idle` - 会话空闲
- `session.compacted` - 会话压缩
- `session.error` - 会话错误
- `message.part.updated` - 消息部分更新（捕获工具执行结果）

---

## 方案 A: MCP 方案 (基础功能)

### 原理

OpenCode 原生支持 MCP，可以直接复用 claude-mem 现有的 `mcp-server.cjs`，无需编写任何新代码。

### 实现步骤

#### 1. 配置 MCP 服务器

在项目根目录创建或编辑 `opencode.json`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "claude-mem": {
      "type": "local",
      "command": ["node", "~/.claude/plugins/marketplaces/thedotmack/mcp-server.cjs"],
      "enabled": true,
      "timeout": 30000
    }
  }
}
```

#### 2. 确保 Worker 运行

MCP 服务器需要 Worker 运行 (端口 37777)。两种方式：

**方式 A: 手动启动** (简单)
```bash
# 在终端中运行
cd ~/.claude/plugins/marketplaces/thedotmack
npm run start-worker
```

**方式 B: 自动启动** (需要脚本)

创建 `~/.claude-mem/start-with-worker.sh`:
```bash
#!/bin/bash
# 检查 worker 是否运行
if ! curl -s http://localhost:37777/health > /dev/null 2>&1; then
  cd ~/.claude/plugins/marketplaces/thedotmack
  npm run start-worker &
  sleep 2
fi
exec node ~/.claude/plugins/marketplaces/thedotmack/mcp-server.cjs
```

更新 `opencode.json`:
```jsonc
{
  "mcp": {
    "claude-mem": {
      "type": "local",
      "command": ["bash", "~/.claude-mem/start-with-worker.sh"],
      "enabled": true
    }
  }
}
```

#### 3. 验证

```bash
opencode mcp list
# 应显示 claude-mem 已连接

opencode mcp debug claude-mem
# 调试连接问题
```

### 功能覆盖

| 功能 | MCP 方案支持 |
|------|-------------|
| mem-search 工具 | ✅ |
| mem-save 工具 | ✅ |
| timeline 工具 | ✅ |
| get_observations 工具 | ✅ |
| 会话上下文注入 | ❌ 需要插件 |
| 工具执行捕获 | ❌ 需要插件 |

---

## 方案 B: 完整插件方案 (全功能)

如果需要完整功能（自动捕获工具执行、会话上下文注入），需要开发 OpenCode 原生插件。

### 目录结构

```
claude-mem/
├── opencode/                    # 新增目录 (零侵入)
│   ├── package.json
│   ├── tsconfig.json
│   ├── DESIGN.md               # 本文档
│   └── src/
│       ├── index.ts            # 插件入口
│       ├── worker-manager.ts   # Worker 自动启动
│       ├── context-injector.ts # 上下文注入
│       └── event-handler.ts    # 事件处理
└── ... (原有代码不变)
```

### 插件入口 (`src/index.ts`)

```typescript
import type { Plugin, Hooks } from "@opencode-ai/plugin"
import { tool } from "@opencode-ai/plugin"
import { ensureWorkerRunning } from "./worker-manager"
import { fetchMemoryContext } from "./context-injector"

const WORKER_PORT = 37777
const BASE_URL = `http://127.0.0.1:${WORKER_PORT}`

// 会话追踪
const sessionMap = new Map<string, { dbId: number; startTime: Date }>()

export const ClaudeMemPlugin: Plugin = async ({ client, directory, worktree, $ }) => {
  // 插件初始化时确保 Worker 运行
  await ensureWorkerRunning($)

  const hooks: Hooks = {
    // 1. 事件处理 - 捕获会话和工具执行
    event: async ({ event }) => {
      switch (event.type) {
        case "session.created":
          await handleSessionCreated(event.properties.sessionID, directory)
          break

        case "message.part.updated":
          if (event.properties.part?.type === "tool-result") {
            await handleToolResult(event.properties.sessionID, event.properties.part)
          }
          break

        case "session.idle":
          await handleSessionIdle(event.properties.sessionID)
          break
      }
    },

    // 2. 上下文注入 - 在每次 LLM 调用前注入记忆
    "experimental.chat.system.transform": async (input, output) => {
      const context = await fetchMemoryContext(input.sessionID, directory)
      if (context) {
        output.system.push(context)
      }
    },

    // 3. 自定义工具 (可选，MCP 已提供)
    tool: {
      "mem-search": tool({
        description: "Search claude-mem memory for past observations",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Search query" },
            limit: { type: "number", description: "Max results", default: 10 }
          },
          required: ["query"]
        },
        execute: async (args) => {
          const response = await fetch(`${BASE_URL}/search?q=${encodeURIComponent(args.query)}&limit=${args.limit || 10}`)
          return await response.json()
        }
      }),

      "mem-save": tool({
        description: "Save a memory observation",
        parameters: {
          type: "object",
          properties: {
            text: { type: "string", description: "Memory content" },
            title: { type: "string", description: "Memory title" }
          },
          required: ["text"]
        },
        execute: async (args, context) => {
          const sessionInfo = sessionMap.get(context.sessionID)
          if (!sessionInfo) return { error: "No active session" }

          const response = await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/observations`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tool_name: "manual_save",
              tool_input: { title: args.title },
              tool_output: args.text,
              observation_type: "memory"
            })
          })
          return await response.json()
        }
      })
    }
  }

  return hooks
}

// --- 事件处理函数 ---

async function handleSessionCreated(sessionID: string, directory: string) {
  const response = await fetch(`${BASE_URL}/sessions/init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionID,
      project_path: directory,
      platform: "opencode"
    })
  })
  const data = await response.json()
  sessionMap.set(sessionID, { dbId: data.session_db_id, startTime: new Date() })
}

async function handleToolResult(sessionID: string, part: any) {
  const sessionInfo = sessionMap.get(sessionID)
  if (!sessionInfo) return

  await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/observations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tool_name: part.toolName,
      tool_input: part.toolInput,
      tool_output: part.result,
      observation_type: inferObservationType(part.toolName)
    })
  })
}

async function handleSessionIdle(sessionID: string) {
  const sessionInfo = sessionMap.get(sessionID)
  if (!sessionInfo) return

  // 触发摘要生成
  await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/summarize`, {
    method: "POST"
  })

  // 标记会话完成
  await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/complete`, {
    method: "POST"
  })

  sessionMap.delete(sessionID)
}

function inferObservationType(toolName: string): string {
  if (toolName.includes("edit") || toolName.includes("write")) return "file_change"
  if (toolName.includes("read")) return "file_read"
  if (toolName.includes("bash")) return "command"
  if (toolName.includes("search") || toolName.includes("grep")) return "search"
  return "tool_use"
}

export default ClaudeMemPlugin
```

### Worker 管理器 (`src/worker-manager.ts`)

```typescript
import type { BunShell } from "@opencode-ai/plugin"
import * as path from "path"
import * as os from "os"

const WORKER_PORT = 37777
const BASE_URL = `http://127.0.0.1:${WORKER_PORT}`
const MAX_WAIT_MS = 10000
const POLL_INTERVAL_MS = 500

export async function ensureWorkerRunning($: BunShell): Promise<boolean> {
  // 检查 worker 是否已运行
  if (await isWorkerHealthy()) {
    return true
  }

  // 启动 worker
  await startWorker($)

  // 等待 worker 就绪
  return await waitForWorker()
}

async function isWorkerHealthy(): Promise<boolean> {
  try {
    const response = await fetch(`${BASE_URL}/health`, {
      signal: AbortSignal.timeout(2000)
    })
    return response.ok
  } catch {
    return false
  }
}

async function startWorker($: BunShell): Promise<void> {
  const pluginDir = path.join(os.homedir(), ".claude", "plugins", "marketplaces", "thedotmack")
  
  // 使用 Bun shell 后台启动
  try {
    await $`cd ${pluginDir} && npm run start-worker &`.quiet()
  } catch (e) {
    // 忽略后台启动错误
  }
}

async function waitForWorker(): Promise<boolean> {
  const startTime = Date.now()

  while (Date.now() - startTime < MAX_WAIT_MS) {
    if (await isWorkerHealthy()) {
      return true
    }
    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
  }

  console.error("[claude-mem] Worker failed to start within timeout")
  return false
}
```

### 上下文注入器 (`src/context-injector.ts`)

```typescript
const WORKER_PORT = 37777
const BASE_URL = `http://127.0.0.1:${WORKER_PORT}`

export async function fetchMemoryContext(
  sessionID: string | undefined,
  directory: string
): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      project_path: directory,
      ...(sessionID && { session_id: sessionID })
    })

    const response = await fetch(`${BASE_URL}/context/inject?${params}`, {
      signal: AbortSignal.timeout(5000)
    })

    if (!response.ok) return null

    const data = await response.json()
    return data.context || null
  } catch {
    return null
  }
}
```

### 事件处理器 (`src/event-handler.ts`)

```typescript
/**
 * Event Handler
 * 
 * Handles OpenCode events and maps them to claude-mem worker API calls.
 */

const WORKER_PORT = 37777
const BASE_URL = `http://127.0.0.1:${WORKER_PORT}`

export interface SessionInfo {
  dbId: number
  startTime: Date
  directory: string
}

// Session tracking map
export const sessionMap = new Map<string, SessionInfo>()

/**
 * Handle session created event
 */
export async function handleSessionCreated(
  sessionID: string, 
  directory: string
): Promise<void> {
  try {
    const response = await fetch(`${BASE_URL}/sessions/init`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionID,
        project_path: directory,
        platform: "opencode"
      })
    })
    
    if (!response.ok) {
      console.error(`[claude-mem] Failed to init session: ${response.status}`)
      return
    }
    
    const data = await response.json()
    sessionMap.set(sessionID, { 
      dbId: data.session_db_id, 
      startTime: new Date(),
      directory 
    })
  } catch (error) {
    console.error("[claude-mem] Session init error:", error)
  }
}

/**
 * Handle tool result event
 */
export async function handleToolResult(
  sessionID: string, 
  part: {
    toolName: string
    toolInput: any
    result: any
  }
): Promise<void> {
  const sessionInfo = sessionMap.get(sessionID)
  if (!sessionInfo) return

  try {
    await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/observations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tool_name: part.toolName,
        tool_input: part.toolInput,
        tool_output: part.result,
        observation_type: inferObservationType(part.toolName)
      })
    })
  } catch (error) {
    console.error("[claude-mem] Observation save error:", error)
  }
}

/**
 * Handle session idle event - triggers summarization and completion
 */
export async function handleSessionIdle(sessionID: string): Promise<void> {
  const sessionInfo = sessionMap.get(sessionID)
  if (!sessionInfo) return

  try {
    // Trigger summary generation
    await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/summarize`, {
      method: "POST"
    })

    // Mark session complete
    await fetch(`${BASE_URL}/sessions/${sessionInfo.dbId}/complete`, {
      method: "POST"
    })

    sessionMap.delete(sessionID)
  } catch (error) {
    console.error("[claude-mem] Session completion error:", error)
  }
}

/**
 * Infer observation type from tool name
 */
export function inferObservationType(toolName: string): string {
  const lower = toolName.toLowerCase()
  
  if (lower.includes("edit") || lower.includes("write")) return "file_change"
  if (lower.includes("read")) return "file_read"
  if (lower.includes("bash") || lower.includes("shell")) return "command"
  if (lower.includes("search") || lower.includes("grep") || lower.includes("glob")) return "search"
  if (lower.includes("lsp")) return "lsp"
  if (lower.includes("git")) return "git"
  
  return "tool_use"
}
```

### package.json

```json
{
  "name": "claude-mem-opencode",
  "version": "1.0.0",
  "description": "Claude-Mem plugin for OpenCode - persistent memory across sessions",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "watch": "tsc --watch",
    "clean": "rm -rf dist",
    "prepublish": "npm run build"
  },
  "dependencies": {},
  "devDependencies": {
    "@opencode-ai/plugin": "^0.1.0",
    "@opencode-ai/sdk": "^0.1.0",
    "typescript": "^5.0.0"
  },
  "peerDependencies": {
    "bun": ">=1.0.0"
  },
  "files": [
    "dist",
    "README.md"
  ],
  "keywords": [
    "opencode",
    "plugin",
    "claude-mem",
    "memory",
    "context"
  ],
  "author": "Claude-Mem Team",
  "license": "AGPL-3.0"
}
```

### tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

### 安装方式

**本地开发**:
```jsonc
// opencode.json
{
  "plugin": [
    "file://./opencode"
  ]
}
```

**发布后**:
```jsonc
// opencode.json
{
  "plugin": [
    "claude-mem-opencode@1.0.0"
  ]
}
```

---

## 功能对比

| 功能 | Claude Code (原生) | OpenCode MCP | OpenCode 插件 |
|------|-------------------|--------------|---------------|
| 工具搜索 (mem-search) | ✅ | ✅ | ✅ |
| 保存记忆 (mem-save) | ✅ | ✅ | ✅ |
| 时间线查询 | ✅ | ✅ | ✅ |
| 自动上下文注入 | ✅ | ❌ | ✅ |
| 工具执行自动捕获 | ✅ | ❌ | ✅ |
| 会话摘要生成 | ✅ | ❌ | ✅ |
| Web Viewer UI | ✅ | ✅ | ✅ |
| 零代码配置 | - | ✅ | ❌ |

---

## Worker API 端点参考

Claude-Mem Worker 运行在 `http://localhost:37777`，提供以下端点：

### 会话管理
- `POST /sessions/init` - 初始化会话
- `POST /sessions/:id/observations` - 添加观察记录
- `POST /sessions/:id/summarize` - 生成摘要
- `POST /sessions/:id/complete` - 完成会话
- `GET /sessions/:id/status` - 获取会话状态

### 搜索
- `GET /search` - 统一搜索
- `GET /timeline` - 时间线上下文
- `GET /context/inject` - 获取注入上下文
- `GET /context/preview` - 预览上下文

### 数据
- `GET /observations` - 列出观察记录
- `GET /observations/:id` - 获取单个观察
- `GET /summaries` - 列出摘要
- `GET /stats` - 获取统计信息

### 系统
- `GET /health` - 健康检查
- `GET /settings` - 获取设置
- `POST /settings` - 更新设置

---

## 实施路径

### 阶段 1: MCP 方案 (立即可用)

1. 配置 `opencode.json` 添加 MCP 服务器
2. 手动启动 Worker (或创建启动脚本)
3. 验证 `opencode mcp list` 显示连接成功
4. 使用 mem-search 等工具

### 阶段 2: 完整插件 (开发实现)

1. 创建 `claude-mem/opencode/` 目录结构
2. 实现插件入口 (`src/index.ts`)
3. 实现 Worker 管理器 (`src/worker-manager.ts`)
4. 实现上下文注入器 (`src/context-injector.ts`)
5. 实现事件处理器 (`src/event-handler.ts`)
6. 构建并测试
7. 配置为本地插件测试
8. 发布到 npm (可选)

---

## 注意事项

1. **零侵入**: 所有代码都在 `opencode/` 目录下，不修改 claude-mem 原有代码
2. **Worker 依赖**: 插件需要 claude-mem Worker 运行才能工作
3. **平台标识**: 初始化会话时使用 `platform: "opencode"` 区分来源
4. **错误处理**: 所有 HTTP 调用都应该有适当的错误处理和超时
5. **类型安全**: 使用 TypeScript 确保类型安全

---

## 结论

**推荐实施完整插件方案**：

虽然 MCP 方案更简单，但完整插件方案提供了与 Claude Code 原生体验一致的功能：

- ✅ 自动上下文注入 - 无需手动搜索历史
- ✅ 自动工具捕获 - 所有操作自动记录
- ✅ 会话摘要 - 自动生成会话总结
- ✅ 零侵入原项目 - 独立目录，独立构建

两种方案可以共存，MCP 方案作为基础功能，插件方案提供增强功能。
