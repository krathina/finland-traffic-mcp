# finland-traffic-mcp

[![CI](https://github.com/krathina/finland-traffic-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/krathina/finland-traffic-mcp/actions/workflows/ci.yml)

An [MCP](https://modelcontextprotocol.io) server that lets AI assistants answer **Finnish road traffic
questions with live data**: Claude Desktop and Claude Code, Cursor, VS Code with GitHub Copilot, and other
MCP clients.

- _I'm driving from Espoo to Helsinki now. Which way is faster?_
- _Is Turunväylä congested right now?_
- _Are the roads icy between Turku and Helsinki this morning?_

It compares the realistic routes for a trip and checks each one against live
[Fintraffic Digitraffic](https://www.digitraffic.fi/en/) data: traffic speeds, incidents, roadworks and
road weather. It works without any API key. A Google Maps API key is optional and improves travel-time
estimates.

> **Status:** early development. Not yet published to npm.

## Data sources

- Traffic, incidents, roadworks and road weather: **Fintraffic / digitraffic.fi**, licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Routing: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.

## Development

Requires Node.js 22 or newer.

```bash
npm install
npm test          # unit tests (offline)
npm run lint      # lint + format check (Biome)
npm run typecheck
npm run build     # compiles to dist/
```

## License

MIT
