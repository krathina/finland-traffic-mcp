import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer, SERVER_NAME } from "../src/server.js";

describe("server", () => {
  it("connects and reports its name and attribution instructions", async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-client", version: "0.0.0" });

    await createServer().connect(serverTransport);
    await client.connect(clientTransport);

    expect(client.getServerVersion()?.name).toBe(SERVER_NAME);
    expect(client.getInstructions()).toContain("digitraffic.fi (CC BY 4.0)");
    expect(client.getInstructions()).toContain("OpenStreetMap contributors");

    await client.close();
  });
});
