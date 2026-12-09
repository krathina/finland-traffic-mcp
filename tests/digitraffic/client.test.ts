import { describe, expect, it, vi } from "vitest";
import { createDigitrafficClient, DigitrafficError } from "../../src/digitraffic/client.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Digitraffic client", () => {
  it("calls the Road API with the Digitraffic-User header", async () => {
    const fetchFn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      jsonResponse({ ok: true }),
    );
    const client = createDigitrafficClient({ fetchFn });

    await expect(client.getJson("/api/tms/v1/stations")).resolves.toEqual({ ok: true });

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://tie.digitraffic.fi/api/tms/v1/stations");
    expect(new Headers(init?.headers).get("Digitraffic-User")).toMatch(/^finland-traffic-mcp\//);
  });

  it("throws a DigitrafficError with the HTTP status on a failed response", async () => {
    const client = createDigitrafficClient({
      fetchFn: async () => jsonResponse({ message: "busy" }, 503),
    });

    const error = await client.getJson("/api/tms/v1/stations").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DigitrafficError);
    expect((error as DigitrafficError).status).toBe(503);
  });

  it("gives up after the timeout", async () => {
    const never = (_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const client = createDigitrafficClient({ fetchFn: never, timeoutMs: 20 });

    await expect(client.getJson("/api/tms/v1/stations")).rejects.toThrow(DigitrafficError);
  });
});
