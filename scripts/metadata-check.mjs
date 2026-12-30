#!/usr/bin/env node
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const server = JSON.parse(readFileSync("server.json", "utf8"));
const errors = [];
if (server.$schema !== "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json") {
  errors.push(`server.json $schema ${server.$schema} != 2025-12-11 server.schema.json`);
}
if (pkg.mcpName && server.name !== pkg.mcpName) {
  errors.push(`server.json name ${server.name} != package.json mcpName ${pkg.mcpName}`);
}
if (typeof server.description !== "string" || server.description.length === 0 || server.description.length > 100) {
  errors.push(`server.json description must be 1..100 chars (got ${server.description?.length ?? 0})`);
}
if (server.version !== pkg.version) errors.push(`server.json version ${server.version} != package.json ${pkg.version}`);
const npmPkg = server.packages?.[0];
if (!npmPkg) errors.push("server.json missing packages[0]");
else {
  if (npmPkg.identifier !== pkg.name) errors.push(`identifier ${npmPkg.identifier} != ${pkg.name}`);
  if (npmPkg.version !== pkg.version) errors.push(`pkg version ${npmPkg.version} != ${pkg.version}`);
  if (npmPkg.runtimeHint !== "npx") errors.push(`runtimeHint ${npmPkg.runtimeHint} != npx`);
}
if (errors.length > 0) {
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}
console.log(JSON.stringify({ ok: true, package: pkg.name, version: pkg.version }, null, 2));
