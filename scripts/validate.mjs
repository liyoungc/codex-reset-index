#!/usr/bin/env node
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { computeTension } from "../public/tension.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = readFileSync(join(root, "data", "resets.json"), "utf8");
const data = JSON.parse(raw);

const errors = [];
if (!data.meta) errors.push("missing meta");
if (!Array.isArray(data.events) || data.events.length === 0) errors.push("events empty");

const ids = new Set();
const postIds = new Set();
for (const [i, ev] of data.events.entries()) {
  if (!ev.id) errors.push(`event[${i}] missing id`);
  if (ids.has(ev.id)) errors.push(`duplicate id ${ev.id}`);
  ids.add(ev.id);
  if (!ev.date) errors.push(`${ev.id}: missing date`);
  if (!ev.post_url) errors.push(`${ev.id}: missing post_url`);
  if (!ev.quote) errors.push(`${ev.id}: missing quote`);
  if (!Array.isArray(ev.kinds) || !ev.kinds.length) errors.push(`${ev.id}: kinds required`);
  if (ev.post_id) {
    if (postIds.has(ev.post_id)) errors.push(`duplicate post_id ${ev.post_id}`);
    postIds.add(ev.post_id);
  }
}

let signals = [];
const sigPath = join(root, "data", "signals.json");
if (existsSync(sigPath)) {
  const sig = JSON.parse(readFileSync(sigPath, "utf8"));
  signals = sig.signals || [];
  for (const [i, s] of signals.entries()) {
    if (!s.id) errors.push(`signal[${i}] missing id`);
    if (!s.at) errors.push(`signal[${i}] missing at`);
    if (!["hard", "soft", "image", "meta"].includes(s.strength)) {
      errors.push(`signal[${i}] bad strength`);
    }
  }
}

const tension = computeTension({
  events: data.events,
  signals,
  now: new Date(),
});

// Sanity: score in range; right after last reset (if mock now = reset) → 0
const last = data.events
  .filter((e) => e.status === "confirmed" && e.announced_at)
  .sort((a, b) => new Date(b.announced_at) - new Date(a.announced_at))[0];
if (last) {
  const z = computeTension({
    events: data.events,
    signals,
    now: new Date(new Date(last.announced_at).getTime() + 60 * 1000),
  });
  if (z.score !== 0) errors.push(`expected zero 1min after last reset, got ${z.score}`);
}

const confirmed = data.events.filter((e) => e.status === "confirmed");
console.log(
  JSON.stringify(
    {
      ok: errors.length === 0,
      events: data.events.length,
      confirmed: confirmed.length,
      signals: signals.length,
      tension_now: tension.score,
      tension_time: tension.time,
      tension_burst: tension.burst,
      researched: data.meta?.last_researched,
      errors,
    },
    null,
    2
  )
);
if (errors.length) process.exit(1);
