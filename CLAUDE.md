# Checks
- `node scripts/check.mjs`: takes a second, needs no install. CI runs it on every PR.
- The check doesn't open the apps. For a change people will see, follow the `verify` skill once.

# Deploys
- Anything that lands on `main` is published to the public site within minutes, for both apps, and there is no staging. Open a PR and leave the merge to the owner.
- The published site holds the only copy of the price history. Each deploy downloads `history.json` and `detox-history.json` from it, adds today and publishes them again, so a deploy that starts without them erases months of data. Keep this in mind in `deploy.yml` and when changing the history format.

# Decisions
- The project stays free to run: no server, no paid or AI APIs, no build step. Libraries go in `vendor/`.
- Stores that block bots (Silpo, Rozetka, Fozzy and others in `detox/README.md`) are left out on purpose. Don't work around their protection.

# Gotchas
- The apps show only an error until `data/` exists. It's gitignored; the collectors in `scripts/` create it.
- The service worker registers only over https, so offline mode is never exercised on localhost unless you register it by hand.
- Both apps are served from one origin, so they share Cache Storage and localStorage. Give keys an app-specific name, and only delete your own.
