import { SERVER_VERSION } from "./version.js";

/** Sent to the public routing and geocoding servers, as their usage policies ask. */
export const USER_AGENT = `finland-traffic-mcp/${SERVER_VERSION} (+https://github.com/krathina/finland-traffic-mcp)`;

export type FetchFn = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** A failed call to an outside service (router, geocoder). */
export class UpstreamError extends Error {
  constructor(
    readonly service: string,
    message: string,
    readonly status?: number,
  ) {
    super(`${service}: ${message}`);
    this.name = "UpstreamError";
  }
}

export interface GetJsonOptions {
  fetchFn?: FetchFn;
  timeoutMs?: number;
}

/** GET a JSON document; network errors, timeouts and HTTP errors become an UpstreamError. */
export async function getJson(
  service: string,
  url: URL,
  { fetchFn = fetch, timeoutMs = 10_000 }: GetJsonOptions = {},
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    const reason = cause instanceof Error && cause.name === "TimeoutError" ? "timed out" : cause;
    throw new UpstreamError(service, `request failed: ${describe(reason)}`);
  }
  if (!response.ok) {
    const detail = await errorDetail(response);
    throw new UpstreamError(
      service,
      `HTTP ${response.status}${detail ? ` (${detail})` : ""}`,
      response.status,
    );
  }
  return response.json();
}

/** Routers put a readable reason in the body of an error response; use it when there is one. */
async function errorDetail(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object") {
      const { error, message } = body as { error?: unknown; message?: unknown };
      if (typeof error === "string") return error;
      if (typeof message === "string") return message;
    }
  } catch {
    // Not JSON: the status alone will do.
  }
  return undefined;
}

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
