# HANDOFF — Codex Reset Index

**For agents:** this doc is the full context to ship or extend the site without re-researching from zero.

## Mission

Ship a public **Codex usage-limit reset index**: a chronological, source-linked ledger of every (or near-every) reset that OpenAI’s Tibo ([@thsottiaux](https://x.com/thsottiaux)) announced on X.

Cultural fact the page encodes: **community members treat Tibo’s X feed as the oracle** — hard resets, banked credits, and “lands in the next hour” warnings almost always appear there before (or as) quota reappears in product UI.

## Status (as of 2026-07-25)

| Item | State |
|------|--------|
| Research pass | Done (X keyword/semantic search + cross-check vs [codex-resets.com](https://codex-resets.com/)) |
| Dataset | `data/resets.json` — **39 events**; `data/signals.json` — **10** tension signals |
| Tension 0–100 | Live meter + sparkline + zero-on-reset (`public/tension.js`) |
| Classifier | `public/classify.js` — hard/soft/image/meta for post/reply/image text |
| UI | Ledger + tension panel + signal lab |
| Build | `npm run build` → `dist/` (validated) |
| Deploy configs | `vercel.json`, `public/_headers` (Cloudflare-style) |
| Deploy | **Not live yet** — publish `dist/` when ready |
| Git | Local `main` initialized; **no remote / no commit required yet** |

## Product intent

**Primary users**

1. Codex power users watching for free weekly quota refresh / banked credits  
2. Agents / scrapers that need structured reset history  
3. Anyone debugging “why did my usage go to 0%?”

**Non-goals (v0)**

- Live X API polling (optional later)  
- Push notifications / Telegram bot (codex-resets.com already has Telegram)  
- Claiming official OpenAI affiliation  
- Predicting the next reset with ML (optional novelty only)

**Differentiation vs codex-resets.com**

- Open, agent-friendly `resets.json` schema with kinds / modes / teaser links  
- Explicit taxonomy (milestone / incident / bugfix / banked / …)  
- Deployable zero-dependency static site Li-yang owns  
- Handoff + validate scripts for multi-agent maintenance  

Do **not** plagiarize their UI; data overlap is expected because the source is public X posts.

## Architecture

```
codex-reset-index/
├── data/resets.json      # confirmed/policy ledger (edit here)
├── data/signals.json     # suggestive posts/replies/images (tension burst)
├── public/               # static site root for dev
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── tension.js        # 0–100 Reset Tension formula (pure)
│   ├── data/*.json       # synced copies
│   └── *.json            # flat fallbacks
├── scripts/
│   ├── build.mjs         # public → dist + data sync
│   └── validate.mjs      # schema + tension zero-check
├── package.json
├── HANDOFF.md            # this file
└── README.md
```

## Reset Tension (0–100)

```
score = clamp(0, 100, time_component + signal_burst)
```

| Piece | Behavior |
|-------|----------|
| **time** | After each confirmed reset, rises asymptotically (~cap 62 + small overdue creep). Uses historical avg interval as τ. |
| **burst** | Sum of decaying contributions from `signals.json` **after** last zero. hard/soft/image/meta weights; replies allowed; “Codex” not required. |
| **zero** | Confirmed reset at `announced_at` forces score → **0** (and wipes older signals). |

Strength guide for new signals:

| strength | When |
|----------|------|
| `hard` | “reset coming”, “lands next hour”, “pressed the button” |
| `soft` | milestone teases, “might reset”, “resets will continue” |
| `image` | media-first / OCR-only |
| `meta` | jokes / anti-signals (“thinking you’ll get a reset? no”) |

Live UI shows meter + 6-week sparkline + active signal feed. Sparkline auto-injects −30m hard blips before each confirmed event for visual burst→zero cycles.


- **No framework** on purpose: drop on Cloudflare Pages / Vercel / any static host.  
- Client `fetch`es JSON and filters client-side.  
- `npm run sync-data` / `build` copies `data/resets.json` into public + dist.

### Data schema (event)

```ts
type Event = {
  id: string;                 // stable slug
  date: string;               // YYYY-MM-DD (UTC calendar day of announce)
  announced_at: string|null;  // ISO if known
  status: "confirmed" | "policy" | "teaser";
  kinds: Array<
    | "milestone" | "incident" | "bugfix" | "launch"
    | "holiday" | "banked" | "vibe" | "policy"
  >;
  audience: string;
  mode:
    | "hard_reset"
    | "banked_reset"
    | "hard_reset_plus_banked"
    | "hard_reset_plus_limit_lift"
    | "policy_change";
  milestone?: string;
  summary: string;            // human one-liner
  quote: string;              // Tibo’s words (trimmed ok)
  post_id: string;
  post_url: string;
  teaser_post_ids?: string[]; // prior “we will reset” posts
  related_post_ids?: string[];
};
```

## Research notes (do not re-derive blindly)

### Who

- **Tibo — @thsottiaux** — “Codex & ChatGPT @OpenAI”, ~332k followers (research date).  
- De-facto public voice for Codex capacity / usage resets.

### Pattern

1. **Milestone track (pledged 2026-04-07):** reset every +1M weekly/active users until 10M.  
   Observed: 3M → 4M → 5M → 7M (banked) → 8M → 9M → **10M (2026-07-21)**.  
2. **Incident / reliability:** outages, latency, GPU melt → compensatory hard reset.  
3. **Bugfix / investigation:** usage draining “too fast”, limit desync, promo 2X not applied → reset while fixing.  
4. **Launch:** plugins, GPT-5.5, GPT-5.6 Sol, ChatGPT Work — often double-resets in 24h.  
5. **Policy evolution (2026-06):** banked resets after complaints that surprise hard resets hurt optimized users. Under Sol launch load they still sometimes auto-apply hard resets “for infra predictability”.  
6. **Voice:** informal (“Hello beautiful people”, “Dearest gentle codexer”, “Oops… I did it again”, “May the tokens flow again”).

### High-signal posts (bookmark)

| Date | Post | Why |
|------|------|-----|
| 2026-04-07 | [2041655710346572085](https://x.com/thsottiaux/status/2041655710346572085) | 3M + every-1M-until-10M policy |
| 2026-06-12 | [2065468501750649006](https://x.com/thsottiaux/status/2065468501750649006) | Banked / choose-when policy |
| 2026-07-10–11 | Sol launch thread | Double resets + product apology |
| 2026-07-21 | [2079609157934886975](https://x.com/thsottiaux/status/2079609157934886975) | **10M** milestone reset |

### Completeness caveats

- Dates with only `post_id` and null `announced_at` are **cross-checked from community tracker IDs** when full X fetch wasn’t re-hydrated in this session — verify before treating as legal/time-critical.  
- Teaser-only posts are mostly linked via `teaser_post_ids`, not always separate rows.  
- Other OpenAI staff sometimes mention resets; **v0 only indexes Tibo** unless user expands scope.  
- Peer site reported **36 resets / ~8.8d avg** at research time; our confirmed count may differ slightly due to banked-vs-hard and multi-post days.

## Deploy playbook (next agent)

### 0. Preflight

```bash
cd /Users/lyc/Projects/codex-reset-index
npm run validate
npm run build
npx --yes serve dist -l 4174
# open http://localhost:4174 — filters, latest ticker, raw JSON link
```

### 1. GitHub

```bash
cd /Users/lyc/Projects/codex-reset-index
git init
git add .
git commit -m "feat: Codex reset index (thsottiaux chronicle) v0"
# create private or public repo under liyoungc, then:
# gh repo create liyoungc/codex-reset-index --public --source=. --remote=origin --push
```

**Ask user** before making the repo public (branding, domain, attribution).

### 2. Hosting (pick one)

**A. Cloudflare Pages (preferred for static)**

- Connect repo, build command: `npm run build`, output: `dist`  
- Or drag-drop `dist/` for first ship  
- Custom domain optional

**B. Vercel**

- Framework preset: Other  
- Build: `npm run build`  
- Output: `dist`  
- Or static: set root to `public` after `npm run sync-data`

**C. Zeabur**

- Static site from `dist` after build

### 3. Post-deploy checks

- [ ] `/` loads without console errors  
- [ ] `/data/resets.json` returns JSON  
- [ ] Kind filters + search work  
- [ ] “View on X” links open real posts  
- [ ] Footer disclaimer remains (unofficial)

### 4. Optional automation (phase 2)

1. Cron (Cloudflare Worker / GitHub Action) every 1–6h:  
   - Pull latest `@thsottiaux` posts (X API or RSS proxy)  
   - Heuristic: body matches `/\breset(s|ting)?\b/i` + usage/limit language  
   - Open PR to append event; human or agent confirms  
2. Telegram / Discord webhook on new confirmed event  
3. RSS feed generated at build time from `resets.json`

## How to add a new reset (maintenance)

1. Confirm post is from `@thsottiaux` and announces a real reset (or banked grant).  
2. Append to **`data/resets.json`** (newest first is optional — UI sorts).  
3. Fill `id`, `date`, `announced_at`, `status`, `kinds`, `mode`, `summary`, `quote`, `post_id`, `post_url`.  
4. Link teasers with `teaser_post_ids` when he 預告’d earlier.  
5. `npm run validate && npm run build`  
6. Commit + deploy.

**Heuristic for kinds**

| Signal | Kind |
|--------|------|
| N M users / milestone | `milestone` |
| outage / latency / GPU | `incident` |
| drain / investigation / incorrect limits | `bugfix` |
| model or product launch | `launch` |
| holiday / anniversary gift | `holiday` |
| bank / apply when you want | `banked` |
| pure vibes / oops | `vibe` |
| process change only | `policy` + `status: policy` |

## Suggested PR / issue backlog

1. **Deploy** Cloudflare Pages + optional custom domain  
2. **Deep hydrate** null `announced_at` rows via X API  
3. **Timeline heatmap** (26-week grid like peer site)  
4. **zh-TW UI toggle** (Li-yang audience)  
5. **Watch worker** + PR-on-detect  
6. **Attribution page** for quotes / fair use note  

## Legal / ethics

- Quotes are short excerpts of public posts for indexing/commentary.  
- Link out to X; do not bulk-mirror full media without need.  
- Clear **unofficial** labeling in UI.  
- No scraping behind auth; respect X ToS if you add automation.

## Verification already done

- Dataset JSON validates (`npm run validate`).  
- Static build produces `dist/` with HTML + JSON.  
- Research cites both live X posts and community tracker cross-check.

## What the user asked for (traceability)

> build a Codex reset index page based on @thsottiaux’s posts; every codex reset was 預告 by him; research and draft and technical handoff so other agents can take the code and start deploying.

Delivered: research-backed JSON, polished static page, validate/build scripts, this handoff. **Deploy + git remote left for follow-up agent / user choice.**
