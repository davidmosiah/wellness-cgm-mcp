---
name: wellness-cgm
description: >
  Local-first CGM MCP for agents. Prefer MCP tools if connected; otherwise the package CLI.
  Use when the user wants Wellness CGM data or actions through an agent.
---

# Wellness CGM — skill or MCP

Use the same binary for both interfaces. For the [release archive](https://github.com/davidmosiah/wellness-cgm-mcp/releases/tag/v0.7.0), follow the README install instructions and substitute `node ./node_modules/wellness-cgm-mcp/dist/index.js` for `npx -y wellness-cgm-mcp@0.7.0`. The npm pin requires that version to be live.

## Choose a surface

**MCP** — tools appear natively after stdio/HTTP config:

```json
{ "mcpServers": { "wellness-cgm": { "command": "npx", "args": ["-y", "wellness-cgm-mcp@0.7.0"] } } }
```

Do not put mutation flags in that snippet.

**Skill / CLI** — no MCP client required. Same tools:

```bash
npx -y wellness-cgm-mcp@0.7.0 call cgm_connection_status --json '{}'
```

If MCP tools named `cgm_*` are already available, use them. Do not also shell out.

## Loop

1. Call `cgm_connection_status` (or `doctor --json` when that exists).
2. Use read tools as asked.
3. Stop on `USER_ACTION_REQUIRED`. Do not invent env flags. Do not enable mutations from this skill.

## Never

- Paste tokens into git, chat logs, or the prompt
- Copy a mutations-enabled assignment into config
