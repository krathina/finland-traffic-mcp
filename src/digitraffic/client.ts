import { SERVER_VERSION } from "../version.js";

export const DIGITRAFFIC_BASE_URL = "https://tie.digitraffic.fi";

/** Digitraffic asks every client to identify itself; without it requests may be rate-limited. */
export const DIGITRAFFIC_USER = `finland-traffic-mcp/${SERVER_VERSION}`;

export type FetchFn = (url: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface DigitrafficClientOptions {
  fetchFn?: FetchFn;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface DigitrafficClient {
  getJson(path: string): Promise<unknown>;
}

export class DigitrafficError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "DigitrafficError";
  }
}

export function createDigitrafficClient(options: DigitrafficClientOptions = {}): DigitrafficClient {
  const fetchFn = options.fetchFn ?? fetch;
  const baseUrl = options.baseUrl ?? DIGITRAFFIC_BASE_URL;
  const timeoutMs = options.timeoutMs ?? 10_000;

  return {
    async getJson(path) {
      const url = new URL(path, baseUrl);
      let response: Response;
      try {
        response = await fetchFn(url, {
          headers: { "Digitraffic-User": DIGITRAFFIC_USER, Accept: "application/json" },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (cause) {
        throw new DigitrafficError(
          `Digitraffic request failed for ${url.pathname}: ${describe(cause)}`,
        );
      }
      if (!response.ok) {
        throw new DigitrafficError(
          `Digitraffic returned HTTP ${response.status} for ${url.pathname}`,
          response.status,
        );
      }
      return response.json();
    },
  };
}

function describe(cause: unknown): string {
  if (cause instanceof Error && cause.name === "TimeoutError") return "timed out";
  return cause instanceof Error ? cause.message : String(cause);
}
