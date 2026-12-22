---
name: verify
description: Run Pivomer and Detox Monitor in a real browser to confirm a change works, with screenshots. Use after changing anything people see in either app, or what the price collectors write.
---
`scripts/check.mjs` doesn't open the apps. This does.

## Data

Skip this if `data/` already has `beers.json` and `detox.json` and you didn't change a collector. They fetch live prices and take 1 to 3 minutes, so run them together:

```bash
node scripts/fetch-prices.mjs & node scripts/fetch-detox.mjs & wait
```

They need `stores-api.zakaz.ua` and `www.atbmarket.com`. If the network blocks those, say so instead of inventing data.

## Run

```bash
node .claude/skills/verify/smoke.cjs <folder for screenshots, outside the repo>
```

It serves the repo, opens both apps at phone size, and goes through search, a beer card, an unknown barcode, the language switch and the Detox table. It exits with 1 if a step fails. It needs Playwright, which cloud sessions already have.

Then go through the part you changed, including something that should fail, in the same way: extend `smoke.cjs` if the step is worth keeping, otherwise use a throwaway script. Look at the screenshots yourself, and show the output and the relevant one.

## What this can't show

- Camera scanning, which needs a real phone.
- Product photos, when the network blocks `img*.zakaz.ua`. Blank tiles or a 🍺 are expected then.
- Offline mode, because the service worker registers only over https. For a change to `sw.js`, call `navigator.serviceWorker.register("sw.js")` from the page, reload twice, go offline with `context.setOffline(true)` and reload again: prices should still show.
