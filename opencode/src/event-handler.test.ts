/**
 * Event Handler Tests - TDD Red Phase
 */
import { describe, test, expect, beforeEach, afterEach, mock, spyOn } from "bun:test"
import {
  inferObservationType,
  handleSessionCreated,
  handleSessionIdle,
  sessionMap,
  type SessionInfo
} from "./event-handler"

describe("inferObservationType", () => {
  test("returns 'file_change' for 'edit'", () => {
    expect(inferObservationType("edit")).toBe("file_change")
  })

  test("returns 'file_change' for 'write'", () => {
    expect(inferObservationType("write")).toBe("file_change")
  })

  test("returns 'file_read' for 'read'", () => {
    expect(inferObservationType("read")).toBe("file_read")
  })

  test("returns 'command' for 'bash'", () => {
    expect(inferObservationType("bash")).toBe("command")
  })

  test("returns 'tool_use' for 'unknown'", () => {
    expect(inferObservationType("unknown")).toBe("tool_use")
  })

  test("returns 'search' for 'grep'", () => {
    expect(inferObservationType("grep")).toBe("search")
  })

  test("returns 'search' for 'glob'", () => {
    expect(inferObservationType("glob")).toBe("search")
  })

  test("returns 'lsp' for 'lsp_diagnostics'", () => {
    expect(inferObservationType("lsp_diagnostics")).toBe("lsp")
  })

  test("returns 'git' for 'git_status'", () => {
    expect(inferObservationType("git_status")).toBe("git")
  })

  test("returns 'command' for 'shell'", () => {
    expect(inferObservationType("shell")).toBe("command")
  })

  test("is case-insensitive", () => {
    expect(inferObservationType("Edit")).toBe("file_change")
    expect(inferObservationType("BASH")).toBe("command")
    expect(inferObservationType("READ")).toBe("file_read")
  })
})

describe("handleSessionCreated", () => {
  beforeEach(() => {
    sessionMap.clear()
  })

  afterEach(() => {
    sessionMap.clear()
  })

  test("adds session to sessionMap", async () => {
    // Mock fetch to simulate worker response
    const originalFetch = globalThis.fetch
    globalThis.fetch = mock(async () => ({
      ok: true,
      json: async () => ({ id: 123 })
    })) as unknown as typeof fetch

    try {
      await handleSessionCreated("test-session-1", "/test/dir")
      
      expect(sessionMap.has("test-session-1")).toBe(true)
      const session = sessionMap.get("test-session-1")
      expect(session).toBeDefined()
      expect(session!.dbId).toBe(123)
      expect(session!.directory).toBe("/test/dir")
      expect(session!.startTime).toBeInstanceOf(Date)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("handles worker error gracefully", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = mock(async () => {
      throw new Error("Connection refused")
    }) as unknown as typeof fetch

    try {
      await handleSessionCreated("test-session-2", "/test/dir")
      // Should not throw, but session should not be added
      expect(sessionMap.has("test-session-2")).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

describe("handleSessionIdle", () => {
  beforeEach(() => {
    sessionMap.clear()
  })

  afterEach(() => {
    sessionMap.clear()
  })

  test("removes session from sessionMap", async () => {
    // Add a session first
    sessionMap.set("test-session-3", {
      dbId: 456,
      startTime: new Date(),
      directory: "/test/dir"
    })

    // Mock fetch
    const originalFetch = globalThis.fetch
    globalThis.fetch = mock(async () => ({
      ok: true,
      json: async () => ({})
    })) as unknown as typeof fetch

    try {
      await handleSessionIdle("test-session-3")
      expect(sessionMap.has("test-session-3")).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("handles non-existent session gracefully", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = mock(async () => ({
      ok: true,
      json: async () => ({})
    })) as unknown as typeof fetch

    try {
      await handleSessionIdle("non-existent-session")
      expect(sessionMap.has("non-existent-session")).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
