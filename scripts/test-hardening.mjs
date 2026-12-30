#!/usr/bin/env node
/**
 * Regression tests for the 2026-12-24 release-readiness hardening pass:
 *   - LibreLink Up region shard validation (blocks host/URL injection & bad redirects)
 *   - Outbound fetch AbortSignal timeouts + Dexcom env/token response validation
 *   - Chronological ascending ordering (mockReadings + Dexcom v3 descending payloads)
 *   - glucose-engine guards (inverted TIR bounds, zero-mean CV, invalid meal_time)
 *   - privacy_mode=summary redaction on cgm_libre_login + newest reading on cgm_glucose_now
 *   - CLI status/doctor/quickstart Libre live detection, --version/--help, port validation, exchange symlink rejection
 *
 * All fixtures are synthetic and run fully offline with a fresh temporary HOME.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { DEFAULT_FETCH_TIMEOUT_MS, SERVER_VERSION, libreLinkUpBase } from "../dist/constants.js";
import { DexcomClient } from "../dist/services/dexcom-client.js";
import { LibreLinkUpClient } from "../dist/services/librelink-client.js";
import { mealResponse, mockReadings, summarize, timeInRangeWindow } from "../dist/services/glucose-engine.js";

const cwd = fileURLToPath(new URL("..", import.meta.url));

function jsonRes(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function cleanEnv(home, extra = {}) {
  const env = {
    PATH: process.env.PATH ?? "",
    HOME: home,
    USERPROFILE: home,
    WELLNESS_CGM_QUIET: "1",
    ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot ?? "" } : {}),
    ...extra,
  };
  return env;
}

// 1. LibreLink Up region shard validation (SSRF / host injection prevention)
assert.equal(libreLinkUpBase(), "https://api.libreview.io");
assert.equal(libreLinkUpBase(""), "https://api.libreview.io");
assert.equal(libreLinkUpBase("eu"), "https://api.libreview.io");
assert.equal(libreLinkUpBase(" US "), "https://api-us.libreview.io");
assert.equal(libreLinkUpBase("eu2"), "https://api-eu2.libreview.io");
const invalidRegionMessages = new Set();
for (const bad of ["evil.com#", "us@evil.com#", "us/path", "us:8443", "../etc", "eu.evil.com", "us?x=1", "a"]) {
  assert.throws(
    () => libreLinkUpBase(bad),
    (err) => {
      invalidRegionMessages.add(err.message);
      return /^Invalid LibreLink Up region;/.test(err.message) && (bad.length <= 1 || !err.message.includes(bad));
    },
    `must reject invalid region without echoing it: ${bad}`,
  );
}
assert.equal(invalidRegionMessages.size, 1, "invalid region errors must use a single static message (never echo input)");

// 2. LibreLinkUpClient rejects malicious redirect region before second hop & sends AbortSignal
{
  let fetchCount = 0;
  const signals = [];
  const client = new LibreLinkUpClient({
    email: "synthetic@example.invalid",
    password: "synthetic-password",
    region: "eu",
    timeoutMs: 2500,
    fetchImpl: async (_url, init = {}) => {
      fetchCount += 1;
      signals.push(init.signal);
      return jsonRes({ status: 2, data: { redirect: true, region: "evil.com#" } });
    },
  });
  await assert.rejects(client.login(), /Invalid LibreLink Up region/);
  assert.equal(fetchCount, 1, "malicious redirect region must fail before transmitting credentials to hop 2");
  assert.ok(signals[0] instanceof AbortSignal, "LibreLinkUpClient must pass AbortSignal timeout");
  assert.throws(() => new LibreLinkUpClient({ timeoutMs: 0 }), /positive finite number/);
}

// 3. DexcomClient: env normalization, timeout signal, token validation, chronological sort
{
  const prevEnv = process.env.DEXCOM_ENV;
  try {
    process.env.DEXCOM_ENV = "";
    assert.equal(new DexcomClient().env, "sandbox");
    process.env.DEXCOM_ENV = "PRODUCTION";
    assert.equal(new DexcomClient().env, "production");
  } finally {
    if (prevEnv === undefined) delete process.env.DEXCOM_ENV;
    else process.env.DEXCOM_ENV = prevEnv;
  }

  assert.throws(() => new DexcomClient({ timeoutMs: -5 }), /positive finite number/);
  assert.ok(DEFAULT_FETCH_TIMEOUT_MS > 0);

  const calls = [];
  const client = new DexcomClient({
    env: "sandbox",
    clientId: "cid",
    clientSecret: "csec",
    redirectUri: "http://localhost:3012/callback",
    accessToken: "tok",
    timeoutMs: 2500,
    fetchImpl: async (url, init = {}) => {
      assert.equal(init.redirect, "error");
      calls.push({ url: String(url), init });
      if (String(url).includes("/oauth2/token")) {
        return jsonRes({ expires_in: "not-a-number" });
      }
      // Dexcom v3 returns newest-first; client must sort ascending.
      return jsonRes({
        records: [
          { systemTime: "2026-07-16T12:10:00Z", value: 120, trend: "flat" },
          { systemTime: "2026-07-16T12:00:00Z", value: 100, trend: "flat" },
          { systemTime: "2026-07-16T12:05:00Z", value: 110, trend: "flat" },
        ],
      });
    },
  });
  await assert.rejects(client.exchangeAuthCode("code-1"), /returned no access_token/);
  assert.ok(calls[0].init.signal instanceof AbortSignal, "Dexcom token exchange must pass AbortSignal timeout");

  const egvs = await client.getEgvs("2026-07-16T11:00:00Z", "2026-07-16T13:00:00Z");
  assert.ok(calls[1].init.signal instanceof AbortSignal, "Dexcom getEgvs must pass AbortSignal timeout");
  assert.deepEqual(
    egvs.map((r) => r.mgdl),
    [100, 110, 120],
    "Dexcom getEgvs must sort readings chronologically ascending",
  );
}

// 4. glucose-engine ordering & edge guards
{
  const series = mockReadings(2, 95);
  assert.ok(series.length >= 2);
  for (let i = 1; i < series.length; i++) {
    assert.ok(
      Date.parse(series[i].timestamp) >= Date.parse(series[i - 1].timestamp),
      "mockReadings must be sorted chronologically ascending",
    );
  }
  assert.throws(
    () => timeInRangeWindow(series, { low: 180, high: 70 }),
    /target_low must be less than target_high/,
  );
  assert.equal(mealResponse(series, "not-a-date"), null);
  const zeroSummary = summarize([{ timestamp: "2026-07-16T12:00:00Z", mgdl: 0 }]);
  assert.equal(zeroSummary.cv_pct, 0, "zero-mean CV must not produce NaN");
}

// 5. Real stdio MCP + CLI checks in isolated temp HOME
const home = await mkdtemp(join(tmpdir(), "cgm-hardening-"));
let client;
try {
  // 5a. Stdio MCP: cgm_glucose_now returns newest reading; cgm_libre_login summary redacts PII; invalid meal_time rejected
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["dist/index.js"],
    cwd,
    env: cleanEnv(home),
  });
  client = new Client({ name: "wellness-cgm-hardening", version: "0.0.1" }, { capabilities: {} });
  await client.connect(transport);

  const nowRes = JSON.parse((await client.callTool({ name: "cgm_glucose_now", arguments: {} })).content[0].text);
  assert.equal(nowRes.ok, true);
  const ageMs = Date.now() - Date.parse(nowRes.latest.timestamp);
  assert.ok(ageMs >= -5000 && ageMs < 10 * 60 * 1000, `cgm_glucose_now latest should be recent (got age ${ageMs}ms)`);

  for (const name of ["cgm_profile_get", "cgm_onboarding"]) {
    const result = await client.callTool({ name, arguments: { privacy_mode: "summary" } });
    for (const value of [JSON.parse(result.content[0].text), result.structuredContent]) {
      assert.equal(value.ok, true);
      assert.equal(value.privacy_mode, "summary");
      for (const key of ["profile", "current_profile", "storage_path", "summary"]) assert.equal(Object.hasOwn(value, key), false);
    }
  }
  const badStatus = spawnSync(process.execPath, ["dist/index.js", "status"], {
    cwd, env: cleanEnv(home, { LIBRELINKUP_REGION: "private-fixture.invalid" }), encoding: "utf8"
  });
  assert.notEqual(badStatus.status, 0);
  assert.doesNotMatch(badStatus.stdout + badStatus.stderr, /private-fixture/);

  const libreRedacted = JSON.parse(
    (await client.callTool({ name: "cgm_libre_login", arguments: { privacy_mode: "summary" } })).content[0].text,
  );
  assert.equal(libreRedacted.ok, true);
  assert.equal(libreRedacted.privacy_mode, "summary");
  assert.equal(libreRedacted.connections[0].patientId, undefined, "summary mode must omit patientId");
  assert.equal(libreRedacted.connections[0].firstName, undefined, "summary mode must omit firstName");
  assert.equal(libreRedacted.connections[0].lastName, undefined, "summary mode must omit lastName");

  const badMeal = JSON.parse(
    (await client.callTool({ name: "cgm_meal_response", arguments: { meal_time: "not-a-date" } })).content[0].text,
  );
  assert.equal(badMeal.ok, false);
  assert.equal(badMeal.error, "invalid_meal_time");

  await client.close();
  client = undefined;

  // 5b. CLI status & doctor report mode=live for FreeStyle Libre
  const libreEnv = cleanEnv(home, {
    LIBRELINKUP_EMAIL: "fixture@example.invalid",
    LIBRELINKUP_PASSWORD: "synthetic-password",
  });
  const statusRun = spawnSync(process.execPath, ["dist/index.js", "status"], { cwd, env: libreEnv, encoding: "utf8" });
  assert.equal(statusRun.status, 0, statusRun.stderr);
  const statusJson = JSON.parse(statusRun.stdout);
  assert.equal(statusJson.provider, "libre");
  assert.equal(statusJson.mode, "live", "CLI status must report live when FreeStyle Libre credentials are set");

  const doctorRun = spawnSync(process.execPath, ["dist/index.js", "doctor"], { cwd, env: libreEnv, encoding: "utf8" });
  assert.equal(doctorRun.status, 0, doctorRun.stderr);
  const doctorJson = JSON.parse(doctorRun.stdout);
  assert.equal(doctorJson.provider, "libre");
  assert.equal(doctorJson.mode, "live", "CLI doctor must report live when FreeStyle Libre credentials are set");

  // 5c. cgm_quickstart reports live mode when FreeStyle Libre is active
  const quickstartRun = spawnSync(process.execPath, ["dist/index.js", "call", "cgm_quickstart", "--json", "{}"], {
    cwd,
    env: libreEnv,
    encoding: "utf8",
  });
  assert.equal(quickstartRun.status, 0, quickstartRun.stderr);
  const qsJson = JSON.parse(quickstartRun.stdout);
  assert.equal(qsJson.provider, "libre");
  assert.equal(qsJson.current_mode, "live");

  // 5d. --version & --help exit 0
  const verRun = spawnSync(process.execPath, ["dist/index.js", "--version"], { cwd, env: cleanEnv(home), encoding: "utf8" });
  assert.equal(verRun.status, 0);
  assert.equal(verRun.stdout.trim(), SERVER_VERSION);

  const helpRun = spawnSync(process.execPath, ["dist/index.js", "--help"], { cwd, env: cleanEnv(home), encoding: "utf8" });
  assert.equal(helpRun.status, 0);
  assert.match(helpRun.stdout, /call <tool>/);
  assert.match(helpRun.stdout, /onboarding/);

  // 5e. Invalid WELLNESS_CGM_PORT fails closed before listen
  for (const badPort of ["", "abc", "-1", "70000", "1.5"]) {
    const portRun = spawnSync(process.execPath, ["dist/index.js", "--http"], {
      cwd,
      env: cleanEnv(home, { WELLNESS_CGM_HOST: "127.0.0.1", WELLNESS_CGM_PORT: badPort }),
      encoding: "utf8",
      timeout: 10000,
    });
    assert.notEqual(portRun.status, 0, `invalid port '${badPort}' must exit non-zero`);
    assert.match(portRun.stderr, /WELLNESS_CGM_PORT must be an integer/);
  }

  // 5f. exchange rejects pre-existing symlink token file before network I/O
  if (process.platform !== "win32") {
    const tokenDir = join(home, ".wellness-cgm-mcp");
    await mkdir(tokenDir, { recursive: true, mode: 0o700 });
    await symlink(join(home, "target.json"), join(tokenDir, "tokens.json"));
    const exRun = spawnSync(process.execPath, ["dist/index.js", "exchange", "synthetic-code"], {
      cwd,
      env: cleanEnv(home),
      encoding: "utf8",
    });
    assert.notEqual(exRun.status, 0);
    assert.match(exRun.stderr, /symbolic link/);
  }

  console.log(JSON.stringify({ ok: true, suite: "hardening", version: SERVER_VERSION }));
} finally {
  await client?.close().catch(() => {});
  await rm(home, { recursive: true, force: true });
}

// Synthetic provider responses only. Never guess which linked person to read.
{
  const seen = [];
  const client = new LibreLinkUpClient({ token: "test-token", region: "eu",
    fetchImpl: async (url, init) => {
      seen.push(String(url));
      assert.equal(init.redirect, "error");
      return jsonRes({ data: [{patientId: "one"}, {patientId: "two"}] });
    }
  });
  await assert.rejects(client.getGraph(), /Multiple LibreLink Up connections/);
  assert.equal(seen.length, 1);
  const malformed = new LibreLinkUpClient({ token: "test-token", region: "eu",
    fetchImpl: async () => new Response('private-fixture-text') });
  await assert.rejects(malformed.getConnections(), error => {
    assert.match(error.message, /invalid response/);
    assert.doesNotMatch(error.message, /private-fixture/);
    return true;
  });
  const dropped = new DexcomClient({ accessToken: "synthetic", fetchImpl: async () => { throw new Error("private-fixture"); } });
  await assert.rejects(dropped.getEgvs("2026-07-16T11:00:00Z", "2026-07-16T12:00:00Z"), error => {
    assert.match(error.message, /request failed/);
    assert.doesNotMatch(error.message, /private-fixture/);
    return true;
  });
}

{
  const fake = { token: "fixture", region: "eu", fetchImpl: async () => jsonRes({ data:
    ["one", "two"].map(patientId => ({ patientId, glucoseMeasurement: {
      Timestamp: "2026-07-16T12:00:00Z", ValueInMgPerDl: 105
    }})) }) };
  const unselected = await new LibreLinkUpClient(fake).getConnections();
  assert.ok(unselected.every(entry => !entry.latest));
  const selected = await new LibreLinkUpClient({ ...fake, patientId: "two" }).getConnections();
  assert.equal(selected[0].latest, undefined);
  assert.equal(selected[1].latest.mgdl, 105);
  const invalid = new LibreLinkUpClient({ ...fake, fetchImpl: async () => jsonRes({ data: [
    { patientId: "one", glucoseMeasurement: {Timestamp: "private-fixture", ValueInMgPerDl: 105} }
  ] }) });
  assert.equal((await invalid.getConnections())[0].latest, undefined);
  const dex = new DexcomClient({accessToken: "fixture", fetchImpl: async () => jsonRes({ records: [
    {systemTime: "2026-07-16T11:50:00Z", value: 102, trend: "private-fixture"},
    {systemTime: "private-fixture", value: 103, trend: "flat"}
  ] })});
  const valid = await dex.getEgvs("2026-07-16T11:00:00Z", "2026-07-16T12:00:00Z");
  assert.equal(valid.length, 1);
  assert.equal(valid[0].trend, undefined);
  assert.doesNotMatch(JSON.stringify(valid), /private-fixture/);
}
