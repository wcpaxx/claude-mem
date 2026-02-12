import { describe, test, expect, beforeAll, afterAll } from "bun:test"

let mockServer: ReturnType<typeof Bun.serve>
let mockPort: number

beforeAll(() => {
  mockServer = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url)
      if (url.pathname === "/api/context/inject") {
        const projectPath = url.searchParams.get("project_path")
        const sessionId = url.searchParams.get("session_id")
        
        if (projectPath === "/error") {
          return new Response("Internal Server Error", { status: 500 })
        }
        if (projectPath === "/empty") {
          return new Response(JSON.stringify({ context: "" }), { status: 200 })
        }
        if (projectPath === "/missing") {
          return new Response(JSON.stringify({}), { status: 200 })
        }
        
        return new Response(JSON.stringify({ 
          context: `Memory context for ${projectPath}${sessionId ? ` session:${sessionId}` : ""}` 
        }), { status: 200 })
      }
      return new Response("Not Found", { status: 404 })
    },
  })
  mockPort = mockServer.port!
})

afterAll(() => {
  mockServer.stop()
})

async function fetchMemoryContextWithPort(
  sessionID: string | undefined,
  directory: string,
  port: number
): Promise<string | null> {
  try {
    const params = new URLSearchParams({ project_path: directory })
    if (sessionID) params.set("session_id", sessionID)
    
    const response = await fetch(`http://127.0.0.1:${port}/api/context/inject?${params}`)
    if (!response.ok) return null
    
    const data = await response.json() as { context?: string }
    return data.context || null
  } catch {
    return null
  }
}

describe("fetchMemoryContext", () => {
  test("returns string when worker responds with context", async () => {
    const result = await fetchMemoryContextWithPort("session-123", "/project/path", mockPort)
    expect(result).toBe("Memory context for /project/path session:session-123")
  })

  test("returns null when worker returns error", async () => {
    const result = await fetchMemoryContextWithPort("session-123", "/error", mockPort)
    expect(result).toBeNull()
  })

  test("returns null on network timeout", async () => {
    const result = await fetchMemoryContextWithPort("session-123", "/project", 59998)
    expect(result).toBeNull()
  })

  test("includes project_path in request", async () => {
    const result = await fetchMemoryContextWithPort("session-456", "/my/project", mockPort)
    expect(result).toContain("/my/project")
  })

  test("omits session_id when undefined", async () => {
    const result = await fetchMemoryContextWithPort(undefined, "/project", mockPort)
    expect(result).toBe("Memory context for /project")
    expect(result).not.toContain("session:")
  })

  test("returns null when context is empty", async () => {
    const result = await fetchMemoryContextWithPort("session-123", "/empty", mockPort)
    expect(result).toBeNull()
  })

  test("returns null when context is missing from response", async () => {
    const result = await fetchMemoryContextWithPort("session-123", "/missing", mockPort)
    expect(result).toBeNull()
  })
})
