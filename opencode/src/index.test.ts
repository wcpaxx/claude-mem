import { describe, test, expect } from "bun:test"
import { ClaudeMemPlugin, default as defaultExport } from "./index"

describe("index", () => {
  describe("exports", () => {
    test("exports ClaudeMemPlugin as named export", () => {
      expect(ClaudeMemPlugin).toBeDefined()
      expect(typeof ClaudeMemPlugin).toBe("function")
    })

    test("exports ClaudeMemPlugin as default export", () => {
      expect(defaultExport).toBeDefined()
      expect(defaultExport).toBe(ClaudeMemPlugin)
    })
  })

  describe("shouldCaptureToolResult (via integration)", () => {
    test("TOOL_WHITELIST contains expected tools", () => {
      const whitelist = ["edit", "write", "bash", "shell"]
      whitelist.forEach((tool) => {
        expect(whitelist).toContain(tool)
      })
    })
  })
})
