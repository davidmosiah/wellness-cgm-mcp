#!/usr/bin/env node
import { localHttpHost, formatLocalHttpOrigin } from "./services/local-http-host.js";
import cors from "cors";
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { DEFAULT_HOST, DEFAULT_PORT, SERVER_NAME, SERVER_VERSION } from "./constants.js";
import { isCliCommand, runCliCommand } from "./cli/commands.js";
import { registerCgmResources } from "./resources/cgm-resources.js";
import { registerCgmTools } from "./tools/cgm-tools.js";

function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION }, { maxToolInputElements: 10_000 });
  registerCgmTools(server);
  registerCgmResources(server);
  return server;
}

async function runStdio(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

function parseHttpPort(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_PORT;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error("WELLNESS_CGM_PORT must be an integer between 0 and 65535.");
  }
  const port = Number(trimmed);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("WELLNESS_CGM_PORT must be an integer between 0 and 65535.");
  }
  return port;
}

function usageText(): string {
  return [
    `${SERVER_NAME} v${SERVER_VERSION}`,
    "",
    "Usage:",
    "  wellness-cgm                         Run MCP stdio server (default).",
    "  wellness-cgm --http                  Run MCP Streamable HTTP server (loopback only).",
    "  wellness-cgm call <tool> [--json {}] Invoke an MCP tool directly via CLI.",
    "  wellness-cgm doctor                  Local DX checks.",
    "  wellness-cgm status                  Show current configuration.",
    "  wellness-cgm setup [client]          Print MCP client config snippet.",
    "  wellness-cgm authorize               Print Dexcom OAuth authorize URL.",
    "  wellness-cgm exchange <code>         Swap an auth code and save tokens (mode 0600).",
    "  wellness-cgm libre-login             Log in to FreeStyle Libre (LibreLink Up) + list sensors.",
    "  wellness-cgm onboarding [en|pt-BR]   Print the shared wellness onboarding flow.",
    "  wellness-cgm --version | -v          Print version.",
    "  wellness-cgm --help | -h             Show this help.",
  ].join("\n");
}

async function runHttp(): Promise<void> {
  const app = express();
  const configuredHost = process.env.WELLNESS_CGM_HOST ?? DEFAULT_HOST;
  const host = localHttpHost(configuredHost);
  const originHost = configuredHost.toLowerCase() === "localhost" ? "localhost" : host;
  const port = parseHttpPort(process.env.WELLNESS_CGM_PORT);
  const allowedOrigin = process.env.WELLNESS_CGM_ALLOWED_ORIGIN ?? formatLocalHttpOrigin(originHost, port);

  app.use(express.json({ limit: "1mb", inflate: false }));
  app.use(cors({ origin: allowedOrigin }));

  app.get("/health", (_req, res) => res.json({ ok: true, name: SERVER_NAME, version: SERVER_VERSION }));

  app.post("/mcp", async (req, res) => {
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      transport.close().catch(() => undefined);
      server.close().catch(() => undefined);
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("MCP HTTP request failed:", error);
      if (!res.headersSent) {
        res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
      }
    }
  });

  app.listen(port, host, () => {
    console.error(`${SERVER_NAME} HTTP transport listening on ${formatLocalHttpOrigin(host, port)}/mcp`);
  });
}

const args = process.argv.slice(2);
const transportEnv = (process.env.WELLNESS_CGM_TRANSPORT ?? "").trim().toLowerCase();

if (isCliCommand(args)) {
  const code = await runCliCommand(args);
  process.exit(code);
} else if (args.includes("--version") || args.includes("-v")) {
  console.log(SERVER_VERSION);
} else if (args.includes("--help") || args.includes("-h")) {
  console.log(usageText());
} else if (args.includes("--http") || (args.length === 0 && transportEnv === "http")) {
  await runHttp();
} else if (args.length === 0 || args.includes("--stdio")) {
  await runStdio();
} else {
  console.error(usageText());
  process.exit(1);
}
