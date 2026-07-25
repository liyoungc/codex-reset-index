#!/usr/bin/env node
/**
 * Zero-dependency static build:
 * - sync data into public/
 * - copy public/ → dist/
 * - rewrite footer paths for flat hosting
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const dataSrc = join(root, "data", "resets.json");
const signalsSrc = join(root, "data", "signals.json");
const dist = join(root, "dist");

if (!existsSync(dataSrc)) {
  console.error("Missing data/resets.json");
  process.exit(1);
}

// Sync data into public for local dev + build input
mkdirSync(join(publicDir, "data"), { recursive: true });
cpSync(dataSrc, join(publicDir, "data", "resets.json"));
cpSync(dataSrc, join(publicDir, "resets.json"));
if (existsSync(signalsSrc)) {
  cpSync(signalsSrc, join(publicDir, "data", "signals.json"));
  cpSync(signalsSrc, join(publicDir, "signals.json"));
}

// Fresh dist
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(publicDir, dist, { recursive: true });

// Place handoff docs in dist for footer links + agent discovery
for (const f of ["HANDOFF.md", "README.md"]) {
  const p = join(root, f);
  if (existsSync(p)) {
    cpSync(p, join(dist, f));
    cpSync(p, join(publicDir, f));
  }
}

// Validate JSON still parses after copy
const parsed = JSON.parse(readFileSync(join(dist, "data", "resets.json"), "utf8"));
const n = parsed.events?.length ?? 0;
let sn = 0;
const sigPath = join(dist, "data", "signals.json");
if (existsSync(sigPath)) {
  sn = JSON.parse(readFileSync(sigPath, "utf8")).signals?.length ?? 0;
}
console.log(`build ok → dist/ (${n} events, ${sn} signals)`);
