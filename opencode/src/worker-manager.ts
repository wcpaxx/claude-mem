const WORKER_PORT = 37777;
const WORKER_HOST = "127.0.0.1";
const HEALTH_CHECK_TIMEOUT_MS = 5000;

export function getWorkerBaseUrl(): string {
  return `http://${WORKER_HOST}:${WORKER_PORT}`;
}

export function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(
      () => reject(new Error(`Request timed out after ${timeoutMs}ms`)),
      timeoutMs
    );
    fetch(url, init).then(
      (response) => {
        clearTimeout(timeoutId);
        resolve(response);
      },
      (err) => {
        clearTimeout(timeoutId);
        reject(err);
      }
    );
  });
}

export async function checkWorkerHealth(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetchWithTimeout(
      `${baseUrl}/api/health`,
      {},
      HEALTH_CHECK_TIMEOUT_MS
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function ensureWorkerRunning(): Promise<boolean> {
  return checkWorkerHealth(getWorkerBaseUrl());
}
