<!-- delx-wellness header v2 -->
<h1 align="center">Wellness CGM MCP</h1>

<h3 align="center">
  Local-first continuous glucose monitor MCP for AI agents.<br>
  Dexcom Developer API + FreeStyle Libre (LibreLink Up).
</h3>

<p align="center">
  <a href="https://www.npmjs.com/package/wellness-cgm-mcp"><img src="https://img.shields.io/npm/v/wellness-cgm-mcp?style=for-the-badge&labelColor=0F172A&color=10B981&logo=npm&logoColor=white" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/wellness-cgm-mcp"><img src="https://img.shields.io/npm/dm/wellness-cgm-mcp?style=for-the-badge&labelColor=0F172A&color=0EA5A3&logo=npm&logoColor=white" alt="npm downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/LICENSE-MIT-22C55E?style=for-the-badge&labelColor=0F172A" alt="License MIT" /></a>
  <a href="https://wellness.delx.ai/connectors/cgm"><img src="https://img.shields.io/badge/SITE-wellness.delx.ai-0EA5A3?style=for-the-badge&labelColor=0F172A" alt="Site" /></a>
</p>

<p align="center">
  <a href="https://github.com/davidmosiah/wellness-cgm-mcp/stargazers"><img src="https://img.shields.io/github/stars/davidmosiah/wellness-cgm-mcp?style=for-the-badge&labelColor=0F172A&color=FBBF24&logo=github" alt="GitHub stars" /></a>
  <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/BUILT_FOR-MCP-7C3AED?style=for-the-badge&labelColor=0F172A" alt="Built for MCP" /></a>
  <a href="https://github.com/davidmosiah/delx-wellness-hermes"><img src="https://img.shields.io/badge/HERMES-profile_setup-10B981?style=for-the-badge&labelColor=0F172A" alt="Hermes" /></a>
  <a href="https://github.com/davidmosiah/delx-wellness-openclaw"><img src="https://img.shields.io/badge/OPENCLAW-profile_setup-FB923C?style=for-the-badge&labelColor=0F172A" alt="OpenClaw" /></a>
</p>

## Install 0.7.0

Use Node.js 20 or newer. Start in an empty directory. The [GitHub release](https://github.com/davidmosiah/wellness-cgm-mcp/releases/tag/v0.7.0) includes a package archive and `SHA256SUMS`. You can install the exact archive without relying on the npm `latest` tag.

```bash
npm install --ignore-scripts https://github.com/davidmosiah/wellness-cgm-mcp/releases/download/v0.7.0/wellness-cgm-mcp-0.7.0.tgz
node ./node_modules/wellness-cgm-mcp/dist/index.js status
```

With no provider credentials, `status` should report mock mode. Synthetic readings are for trying the integration. Do not use this software for treatment decisions or urgent alerts.

When using the archive, replace `npx -y wellness-cgm-mcp@0.7.0` in the examples with `node ./node_modules/wellness-cgm-mcp/dist/index.js`. For stdio clients, set the command to `node` and use the absolute path to that entry file as the only argument. The versioned npm examples require the same version to be available on npm.

> **[Set up Wellness CGM](https://wellness.delx.ai/connectors/cgm)** and connect your MCP client. Ask your agent to call `cgm_connection_status` to check the connection before requesting any readings.
>
> **This connector is optional.** Choose a command to preview it in Hermes or OpenClaw without saving a profile.
> The commands use verified GitHub releases. The installers on npm may select older connector versions.
>
> [Hermes 0.4.0 and checksum](https://github.com/davidmosiah/delx-wellness-hermes/releases/tag/v0.4.0)
>
> ```sh
> npx --yes --ignore-scripts https://github.com/davidmosiah/delx-wellness-hermes/releases/download/v0.4.0/delx-wellness-hermes-0.4.0.tgz install --connectors wellness_cgm --dry-run
> ```
>
> [OpenClaw 0.3.0 and checksum](https://github.com/davidmosiah/delx-wellness-openclaw/releases/tag/v0.3.0)
>
> ```sh
> npx --yes --ignore-scripts https://github.com/davidmosiah/delx-wellness-openclaw/releases/download/v0.3.0/delx-wellness-openclaw-0.3.0.tgz install --connectors wellness_cgm --dry-run
> ```
>
> Compare the preview with the [published connector versions](https://github.com/davidmosiah/delx-wellness/blob/main/docs/release-index.md). Back up an existing profile and include every connector you want to keep before applying changes.
>
> [GitHub v0.7.0](https://github.com/davidmosiah/wellness-cgm-mcp/releases/tag/v0.7.0) includes a downloadable package. [Check the current npm version](https://www.npmjs.com/package/wellness-cgm-mcp?activeTab=versions) before pinning.

---

## HTTP (v2 stateless)

Default is **stdio**. Optional Streamable HTTP — no session id, JSON responses, loopback only:

```bash
npx -y wellness-cgm-mcp@0.7.0 --http
# GET  http://127.0.0.1:3012/health
# POST http://127.0.0.1:3012/mcp   (sessionless)
```

Env: `WELLNESS_CGM_HOST` (`127.0.0.1`, `::1`, or `localhost`), `WELLNESS_CGM_PORT` (default `3012`), `WELLNESS_CGM_TRANSPORT=http`, `WELLNESS_CGM_ALLOWED_ORIGIN`.

<!-- /delx-wellness header v2 -->

## Overview

Local MCP server that exposes CGM data (and synthetic mock data when nothing is configured) to any MCP-aware agent. Two real backends are supported: **Dexcom** (Developer API, sandbox + production) and **FreeStyle Libre** (the OTC sensor — Libre 2 / Libre 3) via **LibreLink Up**. Pick the backend with `CGM_PROVIDER`; it auto-detects Libre when only Libre credentials are set. Both feed the same ADA time-in-range / GMI / hypo / meal-response engine.

## Try It In 60 Seconds (mock mode, zero setup)

```bash
npx -y wellness-cgm-mcp@0.7.0 doctor       # see env / mode
npx -y wellness-cgm-mcp@0.7.0 status

# In Claude Desktop / Cursor / etc., add:
# {
#   "mcpServers": {
#     "wellness-cgm": {
#       "command": "npx",
#       "args": ["-y", "wellness-cgm-mcp@0.7.0"]
#     }
#   }
# }
```

The agent now has 19 CGM tools (and 5 MCP resources). Without Dexcom or FreeStyle Libre credentials, every glucose tool returns synthetic readings tagged `mock: true` — perfect for prototyping.

## Live setup (Dexcom Developer)

```bash
# 1. Sign up at https://developer.dexcom.com (sandbox is free)
# 2. Create an app, register your redirect URI
export DEXCOM_ENV=sandbox
export DEXCOM_CLIENT_ID=...
export DEXCOM_CLIENT_SECRET=...
export DEXCOM_REDIRECT_URI=https://your.callback/redirect

# 3. Get the OAuth URL, open it, grant access, copy the code from the redirect
npx -y wellness-cgm-mcp@0.7.0 authorize

# 4. Swap code for tokens (writes ~/.wellness-cgm-mcp/tokens.json mode 0600 without printing secrets)
npx -y wellness-cgm-mcp@0.7.0 exchange <auth_code_from_redirect>

# 5. Export DEXCOM_ACCESS_TOKEN from ~/.wellness-cgm-mcp/tokens.json and restart the MCP — flips from mock to live.
```

## Live setup (FreeStyle Libre — the OTC sensor)

No developer program, no app to build — just the **same email/password you use in the LibreLinkUp follower app** (the OTC Libre 2 / Libre 3 sensor works). In the LibreLink app, share your readings; in the LibreLinkUp app, accept the invite. Then:

```bash
export CGM_PROVIDER=libre               # or just set the creds below and let it auto-detect
export LIBRELINKUP_EMAIL=you@example.com
export LIBRELINKUP_PASSWORD=...
# Optional: region shard if you're not on EU/global, and a pinned sensor:
export LIBRELINKUP_REGION=us            # eu (default) | us | de | fr | au | jp ...
# export LIBRELINKUP_PATIENT_ID=<id>    # required if you follow more than one sensor

# Verify credentials + list the sensor(s) you follow (never prints the token):
npx -y wellness-cgm-mcp@0.7.0 libre-login
```

Once logged in, every glucose tool (`cgm_glucose_now`, `cgm_daily_summary`, `cgm_time_in_range`, `cgm_meal_response`, `cgm_hypo_events`, …) reads from Libre and returns the same ADA TIR / GMI / hypo / meal-response metrics — each response carries a `provider` field so you always know the source. Without any credentials, everything returns synthetic `mock: true` data.

### Libre history limit: ~12h per read

LibreLink Up's graph endpoint takes **no start/end parameter** — it always answers with its own fixed trailing window of roughly **12 hours**. Asking for 24h or 72h does not widen it, so on Libre those extra hours simply do not exist.

Every windowed payload therefore reports what it actually covered:

```jsonc
// cgm_daily_summary({ hours: 72 }) on live Libre
{
  "window_hours": 72,          // what you asked for
  "hours_covered": 12,         // what the numbers below are ACTUALLY computed over
  "observed_window": { "start": "…", "end": "…", "hours": 12 },
  "window_truncated_by_provider": true,
  "notes": ["LibreLink Up returns ~12h of graph data per read and ignores wider spans; requested 72h, covered 12h. …"]
}
```

Read `hours_covered`, never the requested `hours` / `window_hours`. A GMI (estimated A1C), CV or time-in-range built on 12h is not a 3-day result. **For multi-day metrics use Dexcom**, whose v3 API takes an explicit start/end and honours the request. Mock mode synthesises the full requested span, so it is never truncated.

The same applies to `cgm_hypo_events`, which takes an explicit `from`/`to`: "no hypoglycemia events" is only a claim about `hours_covered`. A 3-day question answered from a live Libre read is a 12-hour answer, and the payload says so in `hours_covered`, `observed_window.hours`, `window_truncated_by_provider` and `notes`. (`events_per_day` is safe either way — its denominator is the observed span, not the requested one — but the frame around it is not.)

#### `window_truncated_by_provider` is structural, not empirical

It answers *"can this provider cover a span this wide?"* — never *"did this particular read come back short?"*. A sensor applied two hours ago answers `cgm_daily_summary({ hours: 12 })` with `hours_covered: 2`, `window_truncated_by_provider: false` and an empty `notes`, because nothing is broken and warning there would be a false alarm. That is deliberate:

> **An empty `notes` means "no known provider ceiling was hit", not "the window was fully covered".** `hours_covered` is the only number that states the real span — compare it against `hours_requested` before reporting any window.

## Tools (19)

| Tool | Purpose |
|---|---|
| `cgm_agent_manifest` | Runtime contract |
| `cgm_capabilities` | Providers, metrics, privacy modes |
| `cgm_connection_status` | env, credentials, mode (live vs mock) |
| `cgm_privacy_audit` | Local storage + outbound destinations |
| `cgm_data_inventory` | Metric catalog + TIR ranges + GMI formula |
| **`cgm_glucose_now`** | **Most recent EGV + trend.** Always check `latest.timestamp` before relying on a reading. This tool is not for treatment decisions. |
| `cgm_glucose_window` | All EGVs over last N hours (+ `hours_covered` — see the Libre ~12h limit) |
| **`cgm_daily_summary`** | **Mean / GMI / CV / 2 TIR profiles — over `hours_covered`, not the requested window** |
| **`cgm_time_in_range`** | **Windowed TIR / GMI with custom target range + wake/sleep or UTC hour-of-day filter** |
| **`cgm_meal_response`** | **Baseline → peak → return + band** |
| `cgm_authorize_url` | Dexcom OAuth URL builder |
| **`cgm_hypo_events`** | **Hypo event detection (ADA Level 1 < 70, Level 2 < 54) — "no events" applies to `hours_covered` only** |
| **`cgm_libre_status`** | **FreeStyle Libre (LibreLink Up) config + region + mode — v0.4** |
| **`cgm_libre_login`** | **Log in to LibreLink Up + list followed sensors — v0.4** |

> The table omits the shared profile/onboarding/quickstart/demo helpers (`cgm_profile_get`, `cgm_profile_update`, `cgm_onboarding`, `cgm_quickstart`, `cgm_demo`) for brevity — call `cgm_agent_manifest` for the full, always-current list.

## Two Time-In-Range profiles in every summary

- **Diabetic** (70-180 mg/dL) — ADA standard for adults with diabetes.
- **Metabolic health** (70-140 mg/dL) — Levels-style for non-DM users.

Agents surface BOTH so the user picks the one that fits their context.

## Meal response bands

| Peak Δ from baseline | Band |
|---|---|
| < 30 mg/dL | excellent |
| 30-49 | good |
| 50-79 | moderate |
| ≥ 80 | poor |

Combine with `wellness-nourish` to compute "what did I eat → what happened" automatically.

## The killer combo

```
wellness-nourish: meal at 13:15 (rice + chicken)
       ↓
wellness-cgm-mcp.cgm_meal_response(meal_time)
       ↓
{ peak: 167, peak_delta: 72, band: "moderate", peak_time_minutes: 45 }
       ↓
whoop-mcp.recovery: 67%
       ↓
Agent: "That meal hit a moderate spike (peak +72 mg/dL at 45 min)
        AND recovery is borderline. Try protein-first next time, or
        swap white rice for lentils — should drop the peak ~30 mg/dL."
```

Levels charges $199/mo for this. Here it is, free, local-first, MCP.

## Privacy

- ✅ **Credentials local only** — `DEXCOM_ACCESS_TOKEN` / `LIBRELINKUP_*` stay in env vars (or `~/.wellness-cgm-mcp/tokens.json`, mode `0600`, when using `exchange`); tokens and passwords are never printed or returned in tool output.
- ✅ **No glucose disk cache** — glucose readings stay in memory per call; only the optional shared non-secret wellness profile is written to `~/.delx-wellness/profile.json` (`0600`, validated, 256 KiB cap, symlink-rejected).
- ✅ **Mock mode by default** — every tool returns synthetic data with `mock: true` until a provider is configured.
- ✅ **No third-party telemetry** — outbound calls go only to your CGM provider (Dexcom or, for Libre, Abbott's LibreLink Up API, with strict regional shard validation and request timeouts).

Run `wellness-cgm-mcp doctor` to inspect.

## Roadmap

- ✅ **v0.4** — FreeStyle Libre via LibreLink Up (the OTC sensor). _Shipped._
- **next** — Refresh-token rotation. Per-meal historical browser (which foods spike YOU?). Threshold alerts (agent notified when glucose holds > X mg/dL for Y minutes). Cross-meal automation with wellness-nourish.

## What this is NOT

- Not medical advice or diagnosis.
- Not for insulin/medication dosing decisions — defer to clinician.
- Not affiliated with Dexcom or Abbott.

## 📧 Contact & Support

- 📨 **support@delx.ai** — general questions, integration help, partnerships
- 🐛 **Bug reports / feature requests** — [GitHub Issues](https://github.com/davidmosiah/wellness-cgm-mcp/issues)
- 🐦 **Updates** — [@delx369](https://x.com/delx369) on X
- 🌐 **Site** — [wellness.delx.ai](https://wellness.delx.ai)


## License

MIT — see [LICENSE](LICENSE).

<sub>wellness-cgm-mcp is independent open-source software. Dexcom and FreeStyle Libre are trademarks of their respective owners. Neither company is affiliated with or endorses this project.</sub>

## Skill or MCP

Same package, two doors. MCP registers tools on stdio/HTTP. The [skill](skill/SKILL.md) can drive the **same** tools through the CLI when the client has no MCP:

```bash
npx -y wellness-cgm-mcp@0.7.0 call cgm_connection_status --json '{}'
```

Copy `skill/SKILL.md` into your agent skills dir.

## 0.7.0 — candidate (2026-11-02)

This is a release candidate, not evidence of an npm publication. Existing installations are not updated automatically.

### Migration and security boundaries

- HTTP transport accepts loopback only. LAN addresses and wildcard binds are rejected; use stdio or a local loopback client instead.
- Wellness profiles are validated, limited to 256 KiB, and protected with a cooperative lock. Oversized or invalid existing profiles must be corrected before use. Symbolic links, including dangling links and legacy profile paths, are rejected. These checks do not guarantee safety against a hostile local filesystem or non-cooperating processes.
- MCP inputs have a 10,000-element budget and HTTP bodies are limited to 1 MiB; compressed request bodies are rejected. Previously accepted oversized requests may now fail; reduce request sizes rather than disabling validation.
- Dependency fixes are included. Upgrade explicitly after publication and restart the connector; old installations retain their previous behavior.
