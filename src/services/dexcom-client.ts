import { fetchProvider, providerJson } from "./provider-response.js";
/**
 * Dexcom Developer API client (sandbox + production).
 * Docs: https://developer.dexcom.com/docs/dexcomv2/overview
 *
 * v0.1 ships:
 * - OAuth authorize URL builder
 * - Token exchange (auth_code → access_token)
 * - EGV (estimated glucose value) read
 * - Mock mode when no token is present
 */
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  DEXCOM_OAUTH_AUTHORIZE,
  DEXCOM_OAUTH_TOKEN,
  DEXCOM_PRODUCTION_BASE,
  DEXCOM_SANDBOX_BASE,
  USER_AGENT,
  type DexcomEnv,
} from "../constants.js";
import type { GlucoseReading } from "./glucose-engine.js";

export interface DexcomTokens {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  scope: string;
}

export interface DexcomClientOptions {
  env?: DexcomEnv;
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  fetchImpl?: typeof fetch;
  accessToken?: string;
  timeoutMs?: number;
}

const READING_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/;
const TRENDS = new Set(["none", "doubleUp", "singleUp", "fortyFiveUp", "flat", "fortyFiveDown", "singleDown", "doubleDown", "notComputable", "rateOutOfRange", "unknown"]);

export class DexcomClient {
  readonly env: DexcomEnv;
  readonly baseUrl: string;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly redirectUri?: string;
  readonly accessToken?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(opts: DexcomClientOptions = {}) {
    const rawEnv = (opts.env ?? process.env.DEXCOM_ENV ?? "sandbox").trim().toLowerCase();
    if (rawEnv && rawEnv !== "production" && rawEnv !== "sandbox") throw new Error("DEXCOM_ENV must be sandbox or production");
    this.env = rawEnv === "production" ? "production" : "sandbox";
    this.baseUrl = this.env === "production" ? DEXCOM_PRODUCTION_BASE : DEXCOM_SANDBOX_BASE;
    this.clientId = opts.clientId ?? process.env.DEXCOM_CLIENT_ID;
    this.clientSecret = opts.clientSecret ?? process.env.DEXCOM_CLIENT_SECRET;
    this.redirectUri = opts.redirectUri ?? process.env.DEXCOM_REDIRECT_URI;
    this.accessToken = opts.accessToken ?? process.env.DEXCOM_ACCESS_TOKEN;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    const configuredTimeout = opts.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
    if (!Number.isSafeInteger(configuredTimeout) || configuredTimeout <= 0 || configuredTimeout > 2147483647) {
      throw new Error("timeoutMs must be a positive finite number");
    }
    this.timeoutMs = configuredTimeout;
  }

  hasAuth(): boolean {
    return Boolean(this.accessToken);
  }

  buildAuthorizeUrl(state: string = "delx", scope: string = "offline_access"): string {
    if (!this.clientId || !this.redirectUri) {
      throw new Error("DEXCOM_CLIENT_ID and DEXCOM_REDIRECT_URI required to build the authorize URL");
    }
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: "code",
      scope,
      state,
    });
    return `${this.baseUrl}${DEXCOM_OAUTH_AUTHORIZE}?${params.toString()}`;
  }

  async exchangeAuthCode(code: string): Promise<DexcomTokens> {
    if (!this.clientId || !this.clientSecret || !this.redirectUri) {
      throw new Error("DEXCOM_CLIENT_ID, DEXCOM_CLIENT_SECRET, DEXCOM_REDIRECT_URI all required");
    }
    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: this.redirectUri,
    });
    const res = await fetchProvider(this.fetchImpl, `${this.baseUrl}${DEXCOM_OAUTH_TOKEN}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
      body: body.toString(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Dexcom token exchange failed: HTTP ${res.status}`);
    const json = (await providerJson(res)) as Record<string, unknown>;
    const accessToken = typeof json.access_token === "string" ? json.access_token.trim() : "";
    if (!accessToken || /\s/.test(accessToken)) {
      throw new Error("Dexcom token exchange returned no access_token");
    }
    const expiresInSec = Number(json.expires_in);
    const validExpiresSec = Number.isFinite(expiresInSec) && expiresInSec > 0 && expiresInSec <= 2147483647 ? expiresInSec : 0;
    return {
      access_token: accessToken,
      refresh_token: typeof json.refresh_token === "string" ? json.refresh_token : "",
      expires_at: new Date(Date.now() + validExpiresSec * 1000).toISOString(),
      scope: typeof json.scope === "string" ? json.scope : "",
    };
  }

  async getEgvs(startDate: string, endDate: string): Promise<GlucoseReading[]> {
    if (!this.accessToken) throw new Error("DEXCOM_ACCESS_TOKEN required");
    const range = normalizeDexcomUtcRange(startDate, endDate);
    const url = `${this.baseUrl}/v3/users/self/egvs?startDate=${encodeURIComponent(range.startDate)}&endDate=${encodeURIComponent(range.endDate)}`;
    const res = await fetchProvider(this.fetchImpl, url, {
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Dexcom egvs failed: HTTP ${res.status}`);
    const json = (await providerJson(res)) as { records?: Array<Record<string, unknown>> };
    const records = json.records ?? [];
    // Dexcom v3 returns records newest-first; sort ascending to match LibreLink Up and mock mode.
    return records
      .map((rec) => ({
        timestamp: String(rec.systemTime ?? rec.displayTime ?? ""),
        mgdl: Number(rec.value ?? rec.mgdl ?? 0),
        trend: typeof rec.trend === "string" && TRENDS.has(rec.trend) ? rec.trend : undefined,
      }))
      .filter((r) => READING_TIME.test(r.timestamp) && Number.isFinite(Date.parse(r.timestamp)) && Number.isFinite(r.mgdl) && r.mgdl > 0)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }
}

function normalizeDexcomUtcRange(startDate: string, endDate: string): { startDate: string; endDate: string } {
  const parse = (value: string, field: string): Date => {
    if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      throw new Error(`${field} must be a valid ISO 8601 date-time`);
    }
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      throw new Error(`${field} must be a valid ISO 8601 date-time`);
    }
    return date;
  };
  const start = parse(startDate, "startDate");
  const end = parse(endDate, "endDate");
  if (start.getTime() >= end.getTime()) {
    throw new Error("startDate must be before endDate");
  }
  if (end.getTime() - start.getTime() > 30 * 24 * 60 * 60 * 1000) {
    throw new Error("Dexcom query windows must be 30 days or less");
  }
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}
