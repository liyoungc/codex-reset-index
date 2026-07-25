# STATE — Codex Reset Index

**Updated:** 2026-07-25

## Where we are

- Static **Codex Reset Index** at `/Users/lyc/Projects/codex-reset-index`
- **39** ledger events + **10** tension signals
- **Reset Tension 0–100** live (time rise + signal burst → zero on confirmed reset)
- Classifier for post/reply/image text: `public/classify.js`
- Build/validate green; `dist/` ready to publish
- **GitHub:** https://github.com/liyoungc/codex-reset-index (`main` pushed)
- **Not deployed** to a public URL yet

## What’s next (pick one)

1. **Deploy** — Cloudflare Pages or Vercel → `npm run build`, output `dist` (or root `public` + sync-data)
2. **Watcher** — cron that pulls `@thsottiaux`, runs `classifySignal`, PR-appends to `signals.json` / `resets.json`
3. **Hydrate** — fill null `announced_at` on older community-tracker rows via X API

## Commands

```bash
cd /Users/lyc/Projects/codex-reset-index
npm run validate
npm run build && npm run preview   # :4174
node scripts/classify-demo.mjs
```

## Live tension (last validate)

~31/100 Warming — ~3.6d since 10M reset; soft burst from “feeling codexy”.
