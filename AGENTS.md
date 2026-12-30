# AGENTS.md — wellness-cgm-mcp

## What this is

A local-first MCP server (v0.7.0) that exposes continuous-glucose-monitor data to AI agents across two real backends: **Dexcom Developer API** (sandbox + production) and **FreeStyle Libre** (Libre 2 / Libre 3) via **LibreLink Up**, plus synthetic mock mode when no credentials are configured.

## Source layout

- `src/index.ts` — MCP entry: stdio (default), loopback-only Streamable HTTP (`--http` / `WELLNESS_CGM_TRANSPORT=http`), and CLI dispatch.
- `src/constants.ts` — Versions, timeouts, Dexcom URLs, validated LibreLink Up regional shard builder, TIR thresholds.
- `src/services/dexcom-client.ts` — Dexcom OAuth URL/exchange + v3 EGV fetch (UTC normalized, 30-day cap, timeout-bounded, chronological sort).
- `src/services/librelink-client.ts` — LibreLink Up follower API client (SHA-256 `account-id`, validated single-hop regional redirect, timeout-bounded, ~12h graph window).
- `src/services/cgm-source.ts` — Provider-agnostic CGM source (`CGM_PROVIDER` or auto-detect) + real coverage tracking (`hours_covered`, `observed_window`, `window_truncated_by_provider`).
- `src/services/glucose-engine.ts` — Pure-function math: TIR (windowed + hour-of-day), GMI, CV, meal response, ADA Level 1/2 hypo event detection, synthetic mock generator.
- `src/services/{capabilities,privacy-audit,agent-manifest}.ts` — Standard manifest surfaces.
- `src/services/{profile-store,profile-validation,profile-file}.ts` — Shared `~/.delx-wellness/profile.json` store (v1 schema validation, secret rejection, 256 KiB cap, cooperative lock, symlink rejection).
- `src/services/local-http-host.ts` — Loopback-only HTTP host allowlist (`127.0.0.1`, `::1`, `localhost`).
- `src/tools/cgm-tools.ts` — 19 MCP tools (read tools annotated with `readOnlyHint: true` and `privacy_mode` support).
- `src/resources/cgm-resources.ts` — 5 MCP JSON resources (`wellness-cgm-mcp://*`).
- `src/cli/{commands,tool-calls}.ts` — `call`, `doctor`, `status`, `setup`, `authorize`, `exchange`, `libre-login`, `onboarding`.

## Mock mode

Without credentials for the resolved provider, all glucose tools return synthetic 5-minute-interval readings tagged with `mock: true` (chronologically ascending, oldest → newest). The synthetic series simulates a baseline of 95 mg/dL with meal spikes so TIR, GMI, meal response, and hypo tools work end-to-end with zero setup.

## Auth flows

- **Dexcom:** set `DEXCOM_CLIENT_ID`, `DEXCOM_CLIENT_SECRET`, `DEXCOM_REDIRECT_URI` → run `wellness-cgm authorize` → grant access → run `wellness-cgm exchange <auth_code>` (writes `~/.wellness-cgm-mcp/tokens.json` mode `0600` atomically, rejecting symlinks, never printing secrets) → export `DEXCOM_ACCESS_TOKEN`. Refresh-token rotation is still planned.
- **FreeStyle Libre (OTC):** set `LIBRELINKUP_EMAIL`, `LIBRELINKUP_PASSWORD` (optional `LIBRELINKUP_REGION`, `LIBRELINKUP_PATIENT_ID`) → run `wellness-cgm libre-login`. Note the ~12h per-read LibreLink Up ceiling; always report `hours_covered` rather than the requested span.

## Time-in-range & GMI

- **Diabetic** (70-180 mg/dL) — ADA standard for adults with diabetes.
- **Metabolic health** (70-140 mg/dL) — Levels-style for non-DM users.
- **GMI** (Bergenstal 2018): `GMI(%) = 3.31 + 0.02392 × mean(mg/dL)` — clearly labelled as an estimated A1C, not a lab measurement.

## Safety & Verification

- Never recommend insulin/medication adjustments. Defer to clinician.
- Mock mode clearly tagged on every response.
- Treat all readings as medical-record sensitive; `privacy_mode=summary` omits patient/device identifiers.
- Full verification gate (run during release/QA, respecting active QA policies): `npm test` (typecheck, build, smoke, libre-window, metadata, providers, skill-surface, input-limits, profile-boundaries, profile-storage, http-local-only, release-metadata, hardening).
