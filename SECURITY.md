# Security Policy

## Reporting

Email **mosiahdavid@gmail.com** with details and reproduction. Do not open a public issue.

## Scope

CGM data is medical-record sensitive. The relevant security surfaces:

- Dexcom OAuth tokens in env vars and `~/.wellness-cgm-mcp/tokens.json` (mode `0600`, atomic write, symlink-rejected, never printed to stdout or tool output).
- FreeStyle Libre (`LIBRELINKUP_*`) credentials in env vars (never written to disk or returned in tool output; regional shard codes are strictly validated before outbound requests to `api.libreview.io` / `api-<region>.libreview.io`).
- Shared non-secret wellness profile at `~/.delx-wellness/profile.json` (mode `0600`, v1 schema validation, secret-pattern rejection, 256 KiB cap, cooperative lock, symlink rejection).
- Unauthenticated HTTP transport (`--http` or `WELLNESS_CGM_TRANSPORT=http`) fails closed unless bound to loopback (`127.0.0.1`, `::1`, or `localhost`), with a 1 MiB uncompressed JSON limit (compressed bodies rejected with `415`) and a 10,000-element MCP tool input budget.
- Outbound calls go only to `sandbox-api.dexcom.com`, `api.dexcom.com`, and `api.libreview.io` / `api-<region>.libreview.io` (with request timeouts).

If you find token leaks, unintended outbound destinations, SSRF/host injection, or unexpected behaviors with sensitive data, please report.

## Out of scope

- Upstream Dexcom API vulnerabilities — report to Dexcom.
- Upstream Abbott LibreLink Up service or account-level vulnerabilities — report to Abbott (note that LibreLink Up is an unofficial companion API integration).
