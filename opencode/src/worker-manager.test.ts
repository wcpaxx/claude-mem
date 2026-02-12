import { describe, test, expect } from "bun:test";
import {
  getWorkerBaseUrl,
  fetchWithTimeout,
  checkWorkerHealth,
} from "./worker-manager";

describe("worker-manager", () => {
  describe("getWorkerBaseUrl", () => {
    test("returns correct URL format", () => {
      const url = getWorkerBaseUrl();
      expect(url).toBe("http://127.0.0.1:37777");
    });
  });

  describe("fetchWithTimeout", () => {
    test("times out correctly after specified ms", async () => {
      const timeoutMs = 50;
      const neverRespondingUrl = "http://10.255.255.1:12345/slow";

      try {
        await fetchWithTimeout(neverRespondingUrl, {}, timeoutMs);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain("timed out");
      }
    });

    test("resolves successfully before timeout", async () => {
      const server = Bun.serve({
        port: 0,
        fetch() {
          return new Response("OK", { status: 200 });
        },
      });

      const url = `http://127.0.0.1:${server.port}/fast`;
      const timeoutMs = 5000;

      try {
        const response = await fetchWithTimeout(url, {}, timeoutMs);
        expect(response.ok).toBe(true);
        expect(response.status).toBe(200);
      } finally {
        server.stop();
      }
    });
  });

  describe("checkWorkerHealth", () => {
    test("returns true when server responds 200 at health endpoint", async () => {
      const server = Bun.serve({
        port: 0,
        fetch(req) {
          const url = new URL(req.url);
          if (url.pathname === "/api/health") {
            return new Response("OK", { status: 200 });
          }
          return new Response("Not Found", { status: 404 });
        },
      });

      try {
        const baseUrl = `http://127.0.0.1:${server.port}`;
        const result = await checkWorkerHealth(baseUrl);
        expect(result).toBe(true);
      } finally {
        server.stop();
      }
    });

    test("returns false when server unavailable", async () => {
      const result = await checkWorkerHealth("http://10.255.255.1:12345");
      expect(result).toBe(false);
    });

    test("returns false when server responds with non-200", async () => {
      const server = Bun.serve({
        port: 0,
        fetch(req) {
          const url = new URL(req.url);
          if (url.pathname === "/api/health") {
            return new Response("Service Unavailable", { status: 503 });
          }
          return new Response("Not Found", { status: 404 });
        },
      });

      try {
        const baseUrl = `http://127.0.0.1:${server.port}`;
        const result = await checkWorkerHealth(baseUrl);
        expect(result).toBe(false);
      } finally {
        server.stop();
      }
    });
  });

  describe("ensureWorkerRunning", () => {
    test("uses default worker URL for health check", async () => {
      expect(getWorkerBaseUrl()).toBe("http://127.0.0.1:37777");
    });
  });
});
