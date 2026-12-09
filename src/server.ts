import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SERVER_VERSION } from "./version.js";

export const SERVER_NAME = "finland-traffic";
export { SERVER_VERSION };

const INSTRUCTIONS = `Live road traffic for Finland: compares driving routes using Fintraffic Digitraffic
data (traffic speeds, incidents, roadworks, road weather). Name the data source and how fresh the data
is in every answer. Sources: Fintraffic / digitraffic.fi (CC BY 4.0), © OpenStreetMap contributors.`;

/** Builds the MCP server. Tools are registered here as they are added. */
export function createServer(): McpServer {
  return new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: INSTRUCTIONS },
  );
}
