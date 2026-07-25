# Codex Reset Index

Unofficial chronicle of **OpenAI Codex usage-limit resets** announced by [@thsottiaux](https://x.com/thsottiaux) (Tibo, Codex & ChatGPT @ OpenAI).

Community pattern: when the reset button is about to land, Tibo’s feed is usually the first public signal (預告 → blessing).

## Quick start

```bash
cd codex-reset-index
npm run validate   # schema check
npm run dev        # http://localhost:4173  (serves public/)
# or
npm run build && npm run preview  # dist/ on :4174
```

Requires Node ≥ 18. No install of production dependencies (uses `npx serve` for local preview only).

## Project layout

| Path | Role |
|------|------|
| `data/resets.json` | **Source of truth** — edit here |
| `public/` | Static site (HTML/CSS/JS) |
| `scripts/build.mjs` | Sync data + copy to `dist/` |
| `scripts/validate.mjs` | Fail CI if dataset is broken |
| `HANDOFF.md` | Full agent handoff (research + deploy) |

## Deploy

1. `npm run build`  
2. Publish the **`dist/`** folder to Cloudflare Pages, Vercel, Zeabur, Netlify, or any static host.  
3. Confirm `https://<host>/data/resets.json` is reachable (the UI fetches it).

Build settings if connecting a git host:

- **Build command:** `npm run build`  
- **Output directory:** `dist`  
- **Node:** 18+

## Reset Tension (0–100)

```
score = clamp(0, 100, time_rise + signal_burst)
```

- **Time** rises after each confirmed reset (zeros at the blessing).  
- **Burst** from suggestive posts/replies/images in `data/signals.json` (hard/soft/image/meta).  
- Confirmed reset → **0**, then climbs again.

## Adding a reset

1. Append an event object to `data/resets.json` (see schema in `HANDOFF.md`).  
2. Prefer full ISO `announced_at` from the X post.  
3. Optional: log pre-reset teasers in `data/signals.json`.  
4. `npm run validate && npm run build`.

## Disclaimer

Not affiliated with OpenAI. Always trust in-product usage UI over this index. Peer community tracker: [codex-resets.com](https://codex-resets.com/).

## License

Dataset quotes are short excerpts of public posts for indexing/commentary. Code: use freely for personal/community projects unless a LICENSE file is added later.
