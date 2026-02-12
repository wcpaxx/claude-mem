import type { Plugin, Hooks } from "@opencode-ai/plugin"
import { ensureWorkerRunning } from "./worker-manager.js"
import { fetchMemoryContext } from "./context-injector.js"
import {
  handleSessionCreated,
  handleToolResult,
  handleSessionIdle,
} from "./event-handler.js"

const TOOL_WHITELIST = ["edit", "write", "bash", "shell"]

function shouldCaptureTool(toolName: string): boolean {
  const lower = toolName.toLowerCase()
  return TOOL_WHITELIST.some((t) => lower.includes(t))
}

export const ClaudeMemPlugin: Plugin = async ({ directory }) => {
  await ensureWorkerRunning()

  const hooks: Hooks = {
    event: async ({ event }) => {
      switch (event.type) {
        case "session.created":
          await handleSessionCreated(event.properties.info.id, directory)
          break

        case "session.idle":
          await handleSessionIdle(event.properties.sessionID)
          break
      }
    },

    "tool.execute.after": async (input, output) => {
      if (shouldCaptureTool(input.tool)) {
        await handleToolResult(input.sessionID, {
          toolName: input.tool,
          toolInput: {},
          result: output.output,
        })
      }
    },

    "experimental.chat.system.transform": async (input, output) => {
      const context = await fetchMemoryContext(input.sessionID, directory)
      if (context) {
        output.system.push(context)
      }
    },
  }

  return hooks
}

export default ClaudeMemPlugin
