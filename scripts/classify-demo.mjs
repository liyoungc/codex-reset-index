#!/usr/bin/env node
/**
 * Offline classifier smoke tests for tension signals.
 * Usage: node scripts/classify-demo.mjs
 *        node scripts/classify-demo.mjs "Reset will be coming this afternoon"
 */
import { classifySignal, toSignalRecord } from "../public/classify.js";

const samples = [
  { text: "No need to call me babe. Reset will be coming this afternoon", isReply: true },
  { text: "10M! New day, new usage reset for paid users. Lands in the next hour." },
  { text: "Oops... I did it again. Enjoy reset usage limits for all paid users." },
  { text: "Don’t really mind it! The resets will continue", isReply: true },
  { text: "I have a filter on the word reset, worry not", isReply: true },
  { text: "Thinking I am about to announce a reset. But no. I’m just scrolling twitter." },
  { text: "Tomorrow is feeling codexy" },
  { text: "Show me your pet" },
  { text: "", hasMedia: true },
  { text: "reset vibes only", hasMedia: true },
];

const arg = process.argv.slice(2).join(" ").trim();
const list = arg ? [{ text: arg, isReply: false }] : samples;

for (const s of list) {
  const c = classifySignal(s);
  const rec = toSignalRecord(
    { text: s.text, at: new Date().toISOString(), post_id: "demo" },
    c
  );
  console.log("—");
  console.log("IN:", JSON.stringify(s));
  console.log("OUT:", c ? `${c.strength}/${c.channel} conf=${c.confidence}` : "null (ignore)");
  if (rec) console.log("ROW:", JSON.stringify(rec, null, 0).slice(0, 200));
}
