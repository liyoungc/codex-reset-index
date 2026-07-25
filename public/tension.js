/**
 * Reset Tension Index (0–100)
 *
 *   score = clamp(0, 100, time_component + signal_burst)
 *
 * - time_component: rises after each confirmed reset (asymptotic toward TIME_CAP)
 * - signal_burst:   spikes on suggestive posts / replies / images after last reset
 * - zero:           confirmed hard reset zeros the meter at announced_at
 *
 * Pure functions — safe to use in browser or Node.
 */

export const TENSION_DEFAULTS = {
  /** Max points from pure waiting (no oracle noise) */
  timeCap: 62,
  /** Max points from stacked suggestive signals */
  burstCap: 48,
  /**
   * Time constant: at avg_interval days since last reset,
   * time_component ≈ timeCap * (1 - e^-1.1) ≈ 67% of timeCap
   */
  tauMultiplier: 0.85,
  /** Fallback avg interval when history is short (days) */
  defaultAvgDays: 8.8,
  /** Half-lives (hours) by signal strength */
  halfLifeHours: {
    hard: 20, // "reset coming this afternoon", "lands next hour"
    soft: 36, // "might hit 9M", "resets will continue"
    image: 16, // media + weak text / image-only OCR
    meta: 48, // jokes about the word reset
  },
  /** Instant burst added at signal time before decay */
  weights: {
    hard: 42,
    soft: 18,
    image: 14,
    meta: 6,
  },
};

/**
 * @typedef {'post'|'reply'|'image'|'quote'} SignalChannel
 * @typedef {'hard'|'soft'|'image'|'meta'} SignalStrength
 * @typedef {{
 *   id: string,
 *   at: string,
 *   channel: SignalChannel,
 *   strength: SignalStrength,
 *   text?: string,
 *   post_id?: string,
 *   post_url?: string,
 *   note?: string
 * }} Signal
 */

export function parseWhen(isoOrDate) {
  if (!isoOrDate) return null;
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function confirmedResets(events = []) {
  return events
    .filter((e) => e.status === "confirmed")
    .map((e) => ({
      ...e,
      _at: parseWhen(e.announced_at) || parseWhen(`${e.date}T12:00:00Z`),
    }))
    .filter((e) => e._at)
    .sort((a, b) => a._at - b._at);
}

export function avgIntervalDays(resets) {
  if (!resets || resets.length < 2) return null;
  let sum = 0;
  for (let i = 1; i < resets.length; i++) {
    sum += (resets[i]._at - resets[i - 1]._at) / 86400000;
  }
  return sum / (resets.length - 1);
}

export function lastResetAt(resets, now = new Date()) {
  const past = resets.filter((r) => r._at <= now);
  return past.length ? past[past.length - 1]._at : null;
}

/**
 * Time rise after last zero. Pure waiting — no signals.
 * Uses 1 - exp(-t/τ) so early days are slow, then climbs.
 */
export function timeComponent(daysSince, avgDays, cfg = TENSION_DEFAULTS) {
  if (daysSince == null || daysSince < 0) return 0;
  const avg = avgDays && avgDays > 0 ? avgDays : cfg.defaultAvgDays;
  const tau = Math.max(0.5, avg * cfg.tauMultiplier);
  const raw = cfg.timeCap * (1 - Math.exp(-daysSince / tau));
  // Extra creep past 1.5× average interval (overdue pressure)
  let overdue = 0;
  if (daysSince > avg) {
    overdue = Math.min(12, ((daysSince - avg) / avg) * 12);
  }
  return Math.min(cfg.timeCap + 8, raw + overdue);
}

/**
 * Exponential decay of a signal burst contribution at `now`.
 */
export function signalContribution(signal, now, lastZero, cfg = TENSION_DEFAULTS) {
  const at = parseWhen(signal.at);
  if (!at || at > now) return 0;
  if (lastZero && at <= lastZero) return 0; // wiped by later/earlier reset boundary

  const strength = signal.strength || "soft";
  const base = cfg.weights[strength] ?? cfg.weights.soft;
  // Image channel with non-image strength still gets a small channel bonus
  let w = base;
  if (signal.channel === "image" && strength !== "image") w += 4;
  if (signal.channel === "reply" && strength === "hard") w += 3;

  const half = cfg.halfLifeHours[strength] ?? cfg.halfLifeHours.soft;
  const hours = (now - at) / 3600000;
  const decayed = w * Math.pow(0.5, hours / half);
  return decayed < 0.15 ? 0 : decayed;
}

export function burstComponent(signals, now, lastZero, cfg = TENSION_DEFAULTS) {
  if (!signals?.length) return { burst: 0, active: [] };
  const active = [];
  let sum = 0;
  for (const s of signals) {
    const c = signalContribution(s, now, lastZero, cfg);
    if (c > 0) {
      sum += c;
      active.push({ ...s, contribution: Math.round(c * 10) / 10 });
    }
  }
  active.sort((a, b) => b.contribution - a.contribution);
  return {
    burst: Math.min(cfg.burstCap, sum),
    active,
  };
}

/**
 * Full tension reading at a moment in time.
 * If `now` lands exactly on a confirmed reset, score is 0 (post-press).
 */
export function computeTension({
  events = [],
  signals = [],
  now = new Date(),
  cfg = TENSION_DEFAULTS,
} = {}) {
  const tNow = parseWhen(now) || new Date();
  const resets = confirmedResets(events);
  const avgDays = avgIntervalDays(resets) ?? cfg.defaultAvgDays;

  // If a reset is happening "now" (within 5 min after announce), force zero
  const justReset = resets.find(
    (r) => tNow >= r._at && tNow - r._at < 5 * 60 * 1000
  );

  const lastZero = lastResetAt(resets, tNow);
  const daysSince =
    lastZero != null ? (tNow - lastZero) / 86400000 : avgDays; // no history → mid baseline

  const time = justReset ? 0 : timeComponent(daysSince, avgDays, cfg);
  const { burst, active } = justReset
    ? { burst: 0, active: [] }
    : burstComponent(signals, tNow, lastZero, cfg);

  const raw = time + burst;
  const score = justReset ? 0 : Math.max(0, Math.min(100, Math.round(raw)));

  return {
    score,
    time: Math.round(time * 10) / 10,
    burst: Math.round(burst * 10) / 10,
    daysSince: lastZero != null ? Math.round(daysSince * 100) / 100 : null,
    avgDays: Math.round(avgDays * 100) / 100,
    lastResetAt: lastZero ? lastZero.toISOString() : null,
    activeSignals: active,
    label: tensionLabel(score),
    zeroed: Boolean(justReset),
  };
}

export function tensionLabel(score) {
  if (score <= 8) return "Quiet — just reset";
  if (score <= 25) return "Cooling";
  if (score <= 45) return "Warming";
  if (score <= 65) return "Charged";
  if (score <= 82) return "High tension";
  return "Imminent? Watch the feed";
}

/**
 * Sample tension history for sparkline.
 * Resets force a dip to 0 at sample points after each confirmed event.
 * Confirmed reset posts also inject a brief hard signal 1h before for visual burst.
 */
export function tensionSeries({
  events = [],
  signals = [],
  now = new Date(),
  days = 42,
  stepHours = 6,
  cfg = TENSION_DEFAULTS,
} = {}) {
  const tNow = parseWhen(now) || new Date();
  const start = new Date(tNow.getTime() - days * 86400000);
  const points = [];
  const synthetic = [...signals];

  // Auto-inject hard signals from confirmed events (announce = hard commit)
  for (const r of confirmedResets(events)) {
    synthetic.push({
      id: `auto-confirm-${r.id}`,
      at: new Date(r._at.getTime() - 30 * 60 * 1000).toISOString(),
      channel: "post",
      strength: "hard",
      text: r.quote || r.summary,
      post_id: r.post_id,
      post_url: r.post_url,
      note: "auto from confirmed event (−30m)",
    });
  }

  for (let t = start.getTime(); t <= tNow.getTime(); t += stepHours * 3600000) {
    const reading = computeTension({
      events,
      signals: synthetic,
      now: new Date(t),
      cfg,
    });
    points.push({
      t: new Date(t).toISOString(),
      score: reading.score,
      time: reading.time,
      burst: reading.burst,
    });
  }
  return points;
}
