export interface SessionInfo {
  dbId: number
  startTime: Date
  directory: string
}

export const sessionMap = new Map<string, SessionInfo>()

const WORKER_BASE_URL = "http://localhost:37777/api"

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

export async function handleSessionCreated(sessionID: string, directory: string): Promise<void> {
  try {
    const response = await fetch(`${WORKER_BASE_URL}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claude_session_id: sessionID,
        project_path: directory
      })
    })

    if (!response.ok) {
      console.error("[claude-mem] Session creation failed:", response.status)
      return
    }

    const data = await response.json() as { id: number }
    
    sessionMap.set(sessionID, {
      dbId: data.id,
      startTime: new Date(),
      directory
    })
  } catch (error) {
    console.error("[claude-mem] Session creation error:", error)
  }
}

export async function handleToolResult(
  sessionID: string,
  part: { toolName: string; toolInput: any; result: any }
): Promise<void> {
  const sessionInfo = sessionMap.get(sessionID)
  if (!sessionInfo) {
    return
  }

  try {
    await fetch(`${WORKER_BASE_URL}/observations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionInfo.dbId,
        type: inferObservationType(part.toolName),
        tool_name: part.toolName,
        tool_input: JSON.stringify(part.toolInput),
        tool_result: typeof part.result === "string" ? part.result : JSON.stringify(part.result)
      })
    })
  } catch (error) {
    console.error("[claude-mem] Observation capture error:", error)
  }
}

export async function handleSessionIdle(sessionID: string): Promise<void> {
  const sessionInfo = sessionMap.get(sessionID)
  if (!sessionInfo) {
    return
  }

  try {
    await fetch(`${WORKER_BASE_URL}/sessions/${sessionInfo.dbId}/complete`, {
      method: "POST"
    })

    sessionMap.delete(sessionID)
  } catch (error) {
    console.error("[claude-mem] Session completion error:", error)
  }
}
