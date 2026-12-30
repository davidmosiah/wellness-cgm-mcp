import { LOCAL_DIR_NAME } from "../constants.js";

export interface CgmPrivacyAudit {
  local_storage: string;
  outbound_destinations: string[];
  what_is_logged: string[];
  what_is_never_logged: string[];
  agent_rules: string[];
}

export function buildPrivacyAudit(): CgmPrivacyAudit {
  return {
    local_storage:
      `~/.wellness-cgm-mcp/tokens.json (Dexcom CLI 'exchange' output, mode 0600); ` +
      `~/.delx-wellness/profile.json (shared non-secret wellness profile, mode 0600). ` +
      `No glucose readings are cached to disk (legacy ~/${LOCAL_DIR_NAME} directory unused).`,
    outbound_destinations: [
      "sandbox-api.dexcom.com (Dexcom sandbox testing)",
      "api.dexcom.com (Dexcom production user data)",
      "api.libreview.io / api-<region>.libreview.io (FreeStyle Libre via LibreLink Up, when CGM_PROVIDER=libre)",
    ],
    what_is_logged: [
      "No glucose readings or credentials are written to logs or disk cache.",
      "Dexcom CLI 'exchange' writes OAuth tokens and expiry timestamp to ~/.wellness-cgm-mcp/tokens.json (mode 0600) without printing tokens to stdout.",
    ],
    what_is_never_logged: [
      "Dexcom OAuth client secret, access tokens, or refresh tokens in stdout, stderr, or tool output.",
      "LibreLink Up password or bearer auth token in stdout, stderr, tool output, or disk files.",
      "Raw shared profile contents or local paths in profile-store error messages.",
    ],
    agent_rules: [
      "CGM data is medical-record sensitive. Treat it accordingly.",
      "If a single reading shows < 70 or > 250 mg/dL, surface it but do NOT recommend insulin/medication adjustments.",
      "Cross with wellness-nourish meal logs to compute meal-glucose response band.",
      "If user has diabetes (T1/T2), defer insulin dosing decisions to clinician + their CGM app.",
      "Never claim diagnostic accuracy — these are observed readings, not medical advice.",
    ],
  };
}
