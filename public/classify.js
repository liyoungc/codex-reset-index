/**
 * Classify a Tibo (or similar) post/reply/image text into a tension signal.
 * Used by the UI (demo) and offline scripts; no network.
 *
 * Returns null if not worth tracking as a signal.
 */

/** @typedef {'hard'|'soft'|'image'|'meta'} Strength */
/** @typedef {'post'|'reply'|'image'|'quote'} Channel */

const HARD = [
  /\breset(?:s|ting)?\b.{0,40}\b(coming|incoming|pressed|pressing|lands?|propagat|next hour|next \d+\s*min|this afternoon|this evening|tomorrow morning|on the house)\b/i,
  /\b(coming|incoming|lands?|propagat|pressed).{0,40}\breset/i,
  /\benjoy\b.{0,30}\b(usage |rate )?limits?\b.{0,20}\breset/i,
  /\breset\b.{0,30}\b(usage |rate )?limits?\b/i,
  /\b(usage |rate )?limits?\b.{0,20}\b(have been |are |now )?(reset|restored)\b/i,
  /\bhard reset\b/i,
  /\bbanked reset\b/i,
  /\breset button\b/i,
];

const SOFT = [
  /\bshould we reset\b/i,
  /\bmight (hit|reach).{0,20}\d+m\b/i,
  /\bowe you.{0,20}reset\b/i,
  /\bresets? will continue\b/i,
  /\bfeeling codexy\b/i,
  /\banother (one|reset)\b/i,
  /\bcelebrate.{0,40}\breset\b/i,
];

const META = [
  /\bfilter on the word reset\b/i,
  /\bthinking i am about to announce a reset\b/i,
  /\bbut no\b.{0,40}\breset\b/i,
  /\bnot (a |announcing a )?reset\b/i,
];

const ANTI = [
  /\bbut no\b.*\bjust scrolling\b/i,
  /\bnot announcing\b/i,
];

/**
 * @param {{ text?: string, channel?: Channel, hasMedia?: boolean, isReply?: boolean }} input
 * @returns {{ strength: Strength, channel: Channel, confidence: number, reasons: string[] } | null}
 */
export function classifySignal(input = {}) {
  const text = (input.text || "").trim();
  const hasMedia = Boolean(input.hasMedia);
  const isReply = Boolean(input.isReply) || input.channel === "reply";
  const reasons = [];

  if (!text && !hasMedia) return null;

  // Explicit anti-signal still logged as meta so watchers learn
  if (text && ANTI.some((re) => re.test(text))) {
    return {
      strength: "meta",
      channel: isReply ? "reply" : "post",
      confidence: 0.9,
      reasons: ["anti-reset wording"],
    };
  }

  if (text && META.some((re) => re.test(text))) {
    return {
      strength: "meta",
      channel: isReply ? "reply" : "post",
      confidence: 0.85,
      reasons: ["meta/joke about resets"],
    };
  }

  if (text && HARD.some((re) => re.test(text))) {
    reasons.push("hard commit language");
    return {
      strength: "hard",
      channel: isReply ? "reply" : hasMedia ? "image" : "post",
      confidence: 0.92,
      reasons,
    };
  }

  if (text && SOFT.some((re) => re.test(text))) {
    reasons.push("soft teaser language");
    return {
      strength: "soft",
      channel: isReply ? "reply" : "post",
      confidence: 0.7,
      reasons,
    };
  }

  // Loose: mentions reset but no commit → meta noise unless media
  if (text && /\breset/i.test(text)) {
    if (hasMedia) {
      return {
        strength: "image",
        channel: "image",
        confidence: 0.45,
        reasons: ["reset word + media, weak text"],
      };
    }
    return {
      strength: "meta",
      channel: isReply ? "reply" : "post",
      confidence: 0.35,
      reasons: ["reset mentioned without commit"],
    };
  }

  // Image-only with no text — optional low signal (caller decides to keep)
  if (hasMedia && !text) {
    return {
      strength: "image",
      channel: "image",
      confidence: 0.2,
      reasons: ["image-only; needs OCR or human"],
    };
  }

  return null;
}

/**
 * Build a signals.json row from a classified post.
 */
export function toSignalRecord(post, classification, overrides = {}) {
  if (!classification) return null;
  const id =
    overrides.id ||
    (post.post_id ? `auto-${post.post_id}` : `auto-${Date.now()}`);
  return {
    id,
    at: post.at || post.announced_at || new Date().toISOString(),
    channel: classification.channel,
    strength: classification.strength,
    text: post.text || post.quote || "",
    post_id: post.post_id || undefined,
    post_url: post.post_url || undefined,
    note: overrides.note || classification.reasons.join("; "),
    confidence: classification.confidence,
  };
}
