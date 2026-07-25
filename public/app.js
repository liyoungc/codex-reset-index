/**
 * Codex Reset Index — client renderer + tension meter
 */

import {
  computeTension,
  tensionSeries,
} from "./tension.js";
import { classifySignal, toSignalRecord } from "./classify.js";

const KINDS = [
  "milestone",
  "incident",
  "bugfix",
  "launch",
  "holiday",
  "banked",
  "vibe",
  "policy",
];

const state = {
  data: null,
  signals: [],
  activeKinds: new Set(),
  status: "confirmed",
  sort: "newest",
  query: "",
  tension: null,
};

const $ = (sel) => document.querySelector(sel);

async function fetchFirst(candidates) {
  let lastErr;
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) return await res.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("fetch failed");
}

async function loadData() {
  return fetchFirst([
    "./data/resets.json",
    "/data/resets.json",
    "./resets.json",
    "../data/resets.json",
  ]);
}

async function loadSignals() {
  try {
    const data = await fetchFirst([
      "./data/signals.json",
      "/data/signals.json",
      "./signals.json",
      "../data/signals.json",
    ]);
    return data.signals || [];
  } catch {
    return [];
  }
}

function parseDate(ev) {
  if (ev.announced_at) return new Date(ev.announced_at);
  if (ev.date) return new Date(`${ev.date}T12:00:00Z`);
  return new Date(0);
}

function daysBetween(a, b) {
  return Math.abs(a - b) / (1000 * 60 * 60 * 24);
}

function formatRelative(date) {
  const now = Date.now();
  const diffMs = now - date.getTime();
  if (diffMs < 0) return "upcoming";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) return "just now";
  if (hours < 48) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 60) return `${days}d ago`;
  const months = Math.floor(days / 30.4);
  return `${months}mo ago`;
}

function formatDayParts(ev) {
  const d = parseDate(ev);
  const day = d.toLocaleDateString("en-US", {
    day: "numeric",
    timeZone: "UTC",
  });
  const mon = d.toLocaleDateString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
  const year = d.toLocaleDateString("en-US", {
    year: "numeric",
    timeZone: "UTC",
  });
  return { day, mon, year };
}

function computeStats(events) {
  const confirmed = events.filter((e) => e.status === "confirmed");
  const sorted = [...confirmed].sort((a, b) => parseDate(b) - parseDate(a));
  const latest = sorted[0] || null;
  let avgInterval = null;
  if (sorted.length >= 2) {
    const chrono = [...sorted].reverse();
    let sum = 0;
    for (let i = 1; i < chrono.length; i++) {
      sum += daysBetween(parseDate(chrono[i]), parseDate(chrono[i - 1]));
    }
    avgInterval = sum / (chrono.length - 1);
  }
  const milestones = confirmed.filter((e) => e.kinds?.includes("milestone")).length;
  return {
    total: confirmed.length,
    allEvents: events.length,
    latest,
    avgInterval,
    milestones,
    sinceDays: latest ? daysBetween(Date.now(), parseDate(latest)) : null,
  };
}

function modeLabel(mode) {
  const map = {
    hard_reset: "hard reset",
    banked_reset: "banked credit",
    hard_reset_plus_banked: "hard + banked",
    hard_reset_plus_limit_lift: "reset + limit lift",
    policy_change: "policy",
  };
  return map[mode] || mode || "reset";
}

function filteredEvents() {
  const events = state.data?.events || [];
  let list = events.filter((ev) => {
    if (state.status !== "all" && ev.status !== state.status) return false;
    if (state.activeKinds.size > 0) {
      const kinds = ev.kinds || [];
      if (![...state.activeKinds].some((k) => kinds.includes(k))) return false;
    }
    if (state.query.trim()) {
      const q = state.query.trim().toLowerCase();
      const hay = [
        ev.summary,
        ev.quote,
        ev.milestone,
        ev.audience,
        ev.id,
        ev.post_id,
        ...(ev.kinds || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  list = [...list].sort((a, b) => {
    const da = parseDate(a).getTime();
    const db = parseDate(b).getTime();
    return state.sort === "newest" ? db - da : da - db;
  });
  return list;
}

function bandFor(score) {
  if (score >= 70) return "high";
  if (score >= 40) return "mid";
  return "low";
}

function renderTension() {
  const reading = computeTension({
    events: state.data?.events || [],
    signals: state.signals,
    now: new Date(),
  });
  state.tension = reading;

  const scoreEl = $("#tension-score");
  const fill = $("#tension-fill");
  const meter = $("#tension-meter");
  const label = $("#tension-label");
  const breakdown = $("#tension-breakdown");

  scoreEl.textContent = String(reading.score);
  fill.style.width = `${reading.score}%`;
  fill.dataset.band = bandFor(reading.score);
  meter.setAttribute("aria-valuenow", String(reading.score));
  meter.setAttribute("aria-valuetext", `${reading.score} — ${reading.label}`);
  label.textContent = reading.label;

  const parts = [
    `<span>time <strong>+${reading.time}</strong></span>`,
    `<span>burst <strong>+${reading.burst}</strong></span>`,
    reading.daysSince != null
      ? `<span>${reading.daysSince}d since last zero</span>`
      : "",
    `<span>avg gap ${reading.avgDays}d</span>`,
  ].filter(Boolean);
  breakdown.innerHTML = parts.join("");

  renderSpark();
  renderSignalFeed(reading);
}

function renderSpark() {
  const svg = $("#tension-spark");
  const series = tensionSeries({
    events: state.data?.events || [],
    signals: state.signals,
    now: new Date(),
    days: 42,
    stepHours: 6,
  });
  if (!series.length) {
    svg.innerHTML = "";
    return;
  }

  const w = 320;
  const h = 72;
  const pad = 4;
  const maxY = 100;
  const n = series.length;

  const xy = series.map((p, i) => {
    const x = pad + (i / Math.max(1, n - 1)) * (w - pad * 2);
    const y = h - pad - (p.score / maxY) * (h - pad * 2);
    return [x, y];
  });

  const line = xy.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area =
    `${line} L${xy[xy.length - 1][0].toFixed(1)},${h - pad} L${xy[0][0].toFixed(1)},${h - pad} Z`;

  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = `
    <line class="spark-zero" x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" />
    <path class="spark-area" d="${area}" />
    <path class="spark-line" d="${line}" />
  `;
}

function renderSignalFeed(reading) {
  const el = $("#signal-feed");
  const active = reading.activeSignals || [];
  if (!active.length) {
    el.innerHTML = `
      <h3>Active signals</h3>
      <p class="signal-empty">No live burst — only the clock is ticking. Add suggestive posts to <code>data/signals.json</code>.</p>
    `;
    return;
  }
  el.innerHTML = `
    <h3>Active signals (after last zero)</h3>
    ${active
      .slice(0, 6)
      .map((s) => {
        const text = (s.text || s.note || s.id || "").slice(0, 110);
        const href = s.post_url
          ? `<a href="${escapeAttr(s.post_url)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`
          : escapeHtml(text);
        return `
          <div class="signal-item">
            <span class="signal-str ${escapeAttr(s.strength || "soft")}">${escapeHtml(s.strength || "soft")}</span>
            <p>${href}<br/><span style="color:var(--ink-faint);font-size:0.75rem">${escapeHtml(s.channel || "post")}</span></p>
            <span class="pts">+${escapeHtml(String(s.contribution))}</span>
          </div>
        `;
      })
      .join("")}
  `;
}

function renderHeaderMeta(stats) {
  const el = $("#header-meta");
  const t = state.tension;
  const parts = [
    t ? `<span>tension <strong>${t.score}/100</strong></span>` : "",
    `<span><strong>${stats.total}</strong> confirmed resets</span>`,
    stats.avgInterval != null
      ? `<span>avg interval <strong>${stats.avgInterval.toFixed(1)}d</strong></span>`
      : "",
    stats.sinceDays != null
      ? `<span>last reset <strong>${stats.sinceDays.toFixed(1)}d</strong> ago</span>`
      : "",
    `<span>source <strong>@thsottiaux</strong></span>`,
  ].filter(Boolean);
  el.innerHTML = parts.join("");
}

function renderTicker(stats) {
  const el = $("#latest-ticker");
  if (!stats.latest) {
    el.textContent = "No confirmed resets in dataset.";
    return;
  }
  const ev = stats.latest;
  const when = formatRelative(parseDate(ev));
  const title = ev.milestone || ev.summary.slice(0, 90);
  el.innerHTML = `
    <span>${escapeHtml(title)}</span>
    <span class="ago">${escapeHtml(when)} · <a href="${ev.post_url}" target="_blank" rel="noopener">view post</a></span>
  `;
}

function renderStats(stats) {
  const el = $("#stats");
  const t = state.tension;
  const cells = [
    { n: t ? String(t.score) : "—", l: "tension now" },
    {
      n: stats.avgInterval != null ? `${stats.avgInterval.toFixed(1)}d` : "—",
      l: "avg miracle interval",
    },
    {
      n: stats.sinceDays != null ? `${Math.floor(stats.sinceDays)}d` : "—",
      l: "since last blessing",
    },
    { n: String(stats.total), l: "confirmed resets" },
  ];
  el.innerHTML = cells
    .map(
      (c) => `<div class="stat"><div class="n">${escapeHtml(c.n)}</div><div class="l">${escapeHtml(c.l)}</div></div>`
    )
    .join("");
}

function renderKindFilters() {
  const el = $("#kind-filters");
  el.innerHTML = KINDS.map(
    (k) =>
      `<button type="button" class="chip kind-${k}" data-kind="${k}" aria-pressed="false">${k}</button>`
  ).join("");
  el.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-kind]");
    if (!btn) return;
    const kind = btn.dataset.kind;
    if (state.activeKinds.has(kind)) state.activeKinds.delete(kind);
    else state.activeKinds.add(kind);
    btn.setAttribute("aria-pressed", state.activeKinds.has(kind) ? "true" : "false");
    renderLedger();
  });
}

function renderLedger() {
  const list = filteredEvents();
  const el = $("#ledger");
  $("#result-count").textContent = `${list.length} shown`;

  if (!list.length) {
    el.innerHTML = `<p class="empty">No events match these filters.</p>`;
    return;
  }

  el.innerHTML = list
    .map((ev) => {
      const parts = formatDayParts(ev);
      const tags = (ev.kinds || [])
        .map((k) => `<span class="tag kind-${k}">${escapeHtml(k)}</span>`)
        .join("");
      const milestone = ev.milestone
        ? `<span class="tag kind-milestone">${escapeHtml(ev.milestone)}</span>`
        : "";
      return `
        <article class="event" id="${escapeAttr(ev.id)}">
          <div class="event-date">
            <span class="day">${escapeHtml(parts.day)}</span>
            ${escapeHtml(parts.mon)} ${escapeHtml(parts.year)}
            ${ev.status !== "confirmed" ? `<br/><span>${escapeHtml(ev.status)}</span>` : ""}
          </div>
          <div class="event-main">
            <h2>${escapeHtml(ev.summary)}</h2>
            <div class="tags">${tags}${milestone}</div>
            <blockquote class="quote">“${escapeHtml(ev.quote)}”</blockquote>
            <div class="event-foot">
              <span class="mode-pill">${escapeHtml(modeLabel(ev.mode))}</span>
              <span>${escapeHtml(ev.audience || "audience n/a")}</span>
              <a href="${escapeAttr(ev.post_url)}" target="_blank" rel="noopener">View on X →</a>
              ${ev.post_id ? `<span>id ${escapeHtml(ev.post_id)}</span>` : ""}
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll("'", "&#39;");
}

function wireControls() {
  $("#search").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderLedger();
  });
  $("#status-filter").addEventListener("change", (e) => {
    state.status = e.target.value;
    renderLedger();
  });
  $("#sort").addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderLedger();
  });
}

function wireLab() {
  const run = () => {
    const text = $("#lab-input")?.value || "";
    const isReply = Boolean($("#lab-reply")?.checked);
    const hasMedia = Boolean($("#lab-media")?.checked);
    const c = classifySignal({ text, isReply, hasMedia });
    const rec = toSignalRecord(
      {
        text,
        at: new Date().toISOString(),
        post_id: "lab",
        post_url: "https://x.com/thsottiaux",
      },
      c
    );
    const out = $("#lab-out");
    if (!out) return;
    if (!c) {
      out.textContent = "null — ignore (no reset signal)";
      return;
    }
    out.textContent = JSON.stringify(
      {
        strength: c.strength,
        channel: c.channel,
        confidence: c.confidence,
        reasons: c.reasons,
        signal_row: rec,
        effect:
          c.strength === "hard"
            ? "large tension burst"
            : c.strength === "soft"
              ? "moderate burst"
              : c.strength === "image"
                ? "small burst (prefer OCR)"
                : "tiny / noise",
      },
      null,
      2
    );
  };
  $("#lab-run")?.addEventListener("click", run);
  $("#lab-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run();
  });
}

async function main() {
  try {
    const [data, signals] = await Promise.all([loadData(), loadSignals()]);
    state.data = data;
    state.signals = signals;

    renderTension();
    const stats = computeStats(state.data.events);
    renderHeaderMeta(stats);
    renderTicker(stats);
    renderStats(stats);
    renderKindFilters();
    wireControls();
    wireLab();
    renderLedger();
    $("#researched-date").textContent = state.data.meta?.last_researched || "—";
    document.title = `Tension ${state.tension?.score ?? "—"} · Codex Reset Index`;

    // Live clock creep (~every 5 min) without reload noise
    setInterval(() => {
      renderTension();
      renderHeaderMeta(stats);
      renderStats(stats);
      document.title = `Tension ${state.tension?.score ?? "—"} · Codex Reset Index`;
    }, 5 * 60 * 1000);
  } catch (err) {
    console.error(err);
    $("#header-meta").textContent = "Failed to load data — check deploy paths.";
    $("#ledger").innerHTML = `<p class="empty">Could not load reset ledger. Open via a local static server, not file://.</p>`;
  }
}

main();
