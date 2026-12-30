import { NPM_PACKAGE_NAME, PINNED_NPM_PACKAGE, SERVER_NAME, SERVER_VERSION } from "../constants.js";
import { buildCapabilities } from "./capabilities.js";
import { buildPrivacyAudit } from "./privacy-audit.js";

export type CgmAgentClient = "claude" | "codex" | "cursor" | "windsurf" | "hermes" | "openclaw" | "generic";

const SUPPORTED_CLIENTS: CgmAgentClient[] = [
  "claude",
  "codex",
  "cursor",
  "windsurf",
  "hermes",
  "openclaw",
  "generic",
];

const TOOLS = [
  "cgm_agent_manifest",
  "cgm_authorize_url",
  "cgm_capabilities",
  "cgm_connection_status",
  "cgm_daily_summary",
  "cgm_data_inventory",
  "cgm_demo",
  "cgm_glucose_now",
  "cgm_glucose_window",
  "cgm_hypo_events",
  "cgm_libre_login",
  "cgm_libre_status",
  "cgm_meal_response",
  "cgm_onboarding",
  "cgm_privacy_audit",
  "cgm_profile_get",
  "cgm_profile_update",
  "cgm_quickstart",
  "cgm_time_in_range",
] as const;

export interface CgmAgentManifest {
  name: string;
  version: string;
  client: string;
  supported_clients: CgmAgentClient[];
  install: { command: string; args: string[]; optional_env: string[] };
  recommended_first_calls: string[];
  standard_tools: ReadonlyArray<string>;
  tools: ReadonlyArray<string>;
  resources: string[];
  agent_rules: string[];
  community: { repo: string; issues: string; twitter: string; docs: string; invite: string };
  capabilities: ReturnType<typeof buildCapabilities>;
  privacy: ReturnType<typeof buildPrivacyAudit>;
}

export function buildAgentManifest(client: CgmAgentClient = "generic"): CgmAgentManifest {
  return {
    name: SERVER_NAME,
    version: SERVER_VERSION,
    client,
    supported_clients: SUPPORTED_CLIENTS,
    install: {
      command: "npx",
      args: ["-y", PINNED_NPM_PACKAGE],
      optional_env: [
        "CGM_PROVIDER",
        "DEXCOM_ENV",
        "DEXCOM_CLIENT_ID",
        "DEXCOM_CLIENT_SECRET",
        "DEXCOM_REDIRECT_URI",
        "DEXCOM_ACCESS_TOKEN",
        "DEXCOM_REFRESH_TOKEN",
        "LIBRELINKUP_EMAIL",
        "LIBRELINKUP_PASSWORD",
        "LIBRELINKUP_REGION",
        "LIBRELINKUP_PATIENT_ID",
        "LIBRELINKUP_TOKEN",
        "LIBRELINKUP_ACCOUNT_ID",
        "WELLNESS_CGM_HOST",
        "WELLNESS_CGM_PORT",
        "WELLNESS_CGM_TRANSPORT",
        "WELLNESS_CGM_ALLOWED_ORIGIN",
        "WELLNESS_CGM_QUIET",
      ],
    },
    recommended_first_calls: ["cgm_profile_get", "cgm_quickstart", "cgm_glucose_now"],
    standard_tools: TOOLS,
    tools: TOOLS,
    resources: [
      "wellness-cgm-mcp://agent-manifest",
      "wellness-cgm-mcp://capabilities",
      "wellness-cgm-mcp://connection-status",
      "wellness-cgm-mcp://inventory",
      "wellness-cgm-mcp://privacy-audit",
    ],
    agent_rules: [
      "Call cgm_connection_status before any provider-backed tool — it reports the active provider (dexcom | libre) and mock vs live.",
      "Two real backends are supported: Dexcom (Developer API) and FreeStyle Libre via LibreLink Up. Select with CGM_PROVIDER, or it auto-detects (Libre when LIBRELINKUP_* creds are set and no DEXCOM_ACCESS_TOKEN).",
      "For FreeStyle Libre, run cgm_libre_login first to verify credentials and discover the patientId before reading glucose.",
      "FreeStyle Libre (LibreLink Up) returns at most ~12h of history per live read — its graph endpoint takes no start/end parameter. Windowed tools report hours_requested, hours_covered, observed_window and window_truncated_by_provider: report hours_covered, never the requested window. A 12h GMI / CV / time-in-range is NOT a multi-day result; use Dexcom for multi-day metrics. This includes cgm_hypo_events: \"no hypos\" covers hours_covered only, never the requested from/to.",
      "window_truncated_by_provider is structural — it flags a provider that cannot cover a span that wide, not a read that happened to come back short (a sensor applied 2h ago reports hours_covered 2, truncated false, no note). Empty notes means no known ceiling was hit, NOT full coverage: compare hours_covered against hours_requested yourself.",
      "Without any provider credentials, all glucose tools return mock data — clearly tagged.",
      "Surface the time-in-range profile being used (diabetic 70-180 vs metabolic-health 70-140).",
      "When meal_response band is 'poor', cross-reference the meal in wellness-nourish and suggest a swap.",
      "Treat CGM data as medical-record sensitive. Defer insulin / medication dosing to clinician.",
      "Hypo events (cgm_hypo_events) always include a MEDICAL DISCLAIMER — never use the output for treatment decisions; defer to the user's clinician.",
      "Never claim diagnostic accuracy.",
      "privacy_mode=summary on read tools omits device/patient identifiers; structured/raw return full payloads.",
    ],
    community: {
      repo: "https://github.com/davidmosiah/wellness-cgm-mcp",
      issues: "https://github.com/davidmosiah/wellness-cgm-mcp/issues",
      twitter: "https://x.com/delx369",
      docs: "https://wellness.delx.ai/connectors/cgm",
      invite:
        "If wellness-cgm-mcp helps your agent close the metabolic-health loop, a star on the repository increases visibility for other AI builders.",
    },
    capabilities: buildCapabilities(),
    privacy: buildPrivacyAudit(),
  };
}
