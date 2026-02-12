import { fetchWithTimeout, getWorkerBaseUrl } from "./worker-manager.js"

const CONTEXT_TIMEOUT_MS = 5000

export async function fetchMemoryContext(
  sessionID: string | undefined,
  directory: string
): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      project_path: directory,
    })

    if (sessionID) {
      params.set("session_id", sessionID)
    }

    const baseUrl = getWorkerBaseUrl()
    const url = `${baseUrl}/api/context/inject?${params}`

    const response = await fetchWithTimeout(url, {}, CONTEXT_TIMEOUT_MS)

    if (!response.ok) return null

    const data = (await response.json()) as { context?: string }
    return data.context || null
  } catch {
    return null
  }
}
