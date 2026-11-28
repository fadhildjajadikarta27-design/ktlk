# Phase 2 · Telegram sign-in and saves

This milestone implements PRD AUTH-01, SAVE-01, and the persistent part of ECO-01. The official local Supabase run passed. A native Telegram launch with the development bot is pending. The rest of PRD P1 has not started.

## Run with local Supabase

Use the Supabase CLI and a running Docker or Podman engine on Windows. From the `kotaloka` directory, run:

```powershell
npm.cmd ci
npm.cmd exec --package supabase@3.4.0 -- supabase start
Copy-Item supabase/functions/.env.example supabase/functions/.env.local
```

On a stack started before this migration was added, apply pending migrations with `npm.cmd exec --package supabase@3.4.0 -- supabase migration up`. The command targets the local project. The project has no hosted link.

Set `KOTALOKA_BOT_TOKEN` in `supabase/functions/.env.local` to the token for the development bot. Leave `KOTALOKA_ORIGIN` at `http://127.0.0.1:5173` for loopback use. For a Telegram device test, use the exact HTTPS origin from an authorized development endpoint that forwards both the app and `/api/kotaloka`. The server sets `Secure` on the session cookie for HTTPS. [Telegram Mini Apps](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app), [Supabase local runtimes](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes)

Start the Edge Function in one terminal and Vite in another:

```powershell
npm.cmd exec --package supabase@3.4.0 -- supabase functions serve --env-file supabase/functions/.env.local
```

```powershell
$env:VITE_GAME_MODE='persistent'
$env:VITE_TELEGRAM_BRIDGE='true'
npm.cmd run dev -- --strictPort
```

The game expects a Telegram launch. The persistent build gives a plain sign-in message when opened directly without Telegram. The Phase 1 loopback demo is available with `VITE_GAME_MODE=demo` and keeps a separate browser save.

## Save behavior

The browser sends raw Telegram `initData` through the same-origin Vite proxy. The Edge Function verifies its HMAC and five-minute age, then consumes the signed hash once. Postgres maps the verified Telegram ID to an internal UUID. The browser receives a 30-minute HttpOnly, SameSite session cookie. The current launch is bound to its session on every command. A fresh launch rotates the current browser's session.

The Edge Function runs the same game rules as the demo and validates movement, interaction range, task order, and the server clock. It persists an accepted command and any wallet or ledger changes in one transaction. Anonymous and authenticated Data API roles receive no grants to the private schema or save RPCs. The RPCs are invoker-rights functions called with the local service role. [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)

Committed state is returned on reload, reconnect, and version conflict. Interactions have request IDs and replay acknowledgements. Movement and clock checkpoints use the expected version and resume from the server after an interruption. Gameplay input and the clock pause while the browser is offline. The local demo never uploads its save.

### Decisions for this milestone

| Specification detail | Implementation |
| --- | --- |
| Player state shape | The version and server clock checkpoints are columns. The rest of the existing player state uses a JSONB snapshot. Wallet balances and KC ledger entries are separate rows. |
| Player access | Opaque sessions protect the Edge Function. The private schema denies direct player access. This avoids a custom Supabase JWT integration for Telegram identity. |
| Replay storage | The save retains command acknowledgements for one day, cleaned on a fresh sign-in. The ledger remains durable. Step and clock requests use version checks. |
| Rate limits | Auth has a shared limit for the local stack. Server timing bounds steps and clock updates. Production abuse controls and retention policies are outside this local milestone. |
| Existing checkout | The fictional product catalog and dummy QRIS remain in demo mode. |

## Verification

| Check | Result on 28 November 2026 |
| --- | --- |
| TypeScript, ESLint, Deno 2.5.6 check, Vite build | Passed |
| Vitest | 15 passed, including 4 embedded PostgreSQL integration tests |
| Persistent browser walkthrough | 2 passed in Edge with signed Telegram fixtures and embedded PostgreSQL |
| Static Phase 1 regression | 2 passed in Edge, including the full job and checkout loop and the touch walkthrough |
| Official local Supabase | 4 passed in Edge over loopback HTTPS with the official Telegram SDK and signed synthetic launches |
| Native Telegram client | Pending development bot setup |

`npm test` runs the domain tests and applies the migration to a real embedded PostgreSQL engine. The database tests cover tampering, expiry, replay, role permissions, account isolation, stale versions, a duplicate KC debit, server time bounds, and reopening the database.

`npm run test:persistent` runs the two browser tests using the same HTTP handler, REST RPC client, and SQL migration. The default harness uses embedded PostgreSQL and a local HTTP shim in place of Supabase's gateway, Edge Runtime, and PostgREST. It uses signed synthetic Telegram launches.

The browser walkthrough checks that a signed launch creates a session, gameplay saves survive reload and a fresh browser session, and movement attempted while offline is discarded. The offline check found a deferred movement bug. The final run passed after input and unfinished movement were canceled at disconnect.

For the official local-stack run, serve the function with `KOTALOKA_BOT_TOKEN=kotaloka-local-test-fixture` and `KOTALOKA_ORIGIN=http://127.0.0.1:5184`. Set `KOTALOKA_REAL_SUPABASE=1` and run `npm run test:persistent`. Use the fixture token only for this isolated local test. A real Telegram client launch is a separate check with the development bot.

Docker Engine Linux 29.9.3 ran the local stack on Windows through WSL. Supabase CLI 3.4.0 applied migration `20261128065037`. The HTTPS walkthrough exercised Caddy, Supabase Gateway, Edge Runtime, PostgREST, and PostgreSQL. It verified sign-in and save recovery, the staging route allowlist, one KC 75,000 wage for a full shift, and the simulated checkout. PostgreSQL contained two player-state rows after the run. [Telegram trial evidence](TELEGRAM-TRIAL.md#hasil-lokal--28-november-2026)

## Anti-slop review

The auth screen uses Kotaloka's existing colors and mark, with energy, rhythm, and motion set to 1. It displays connecting, Telegram-required, session-expired, and disconnected states.

| Check | Evidence |
| --- | --- |
| Content and behavior | The only added control reloads after a retryable error. Sign-in is handled by the Telegram launch. |
| Hierarchy and language | One heading and one status line communicate what happened. The in-game label tells players where their progress is saved. |
| Touch and keyboard | The portrait browser check verifies that the save label fits. The retry control uses the existing native button and focus style. |
| Claims | The verification separates the embedded database run, the official Supabase stack, and a real Telegram launch. |

Screenshots from Microsoft Edge show the [Telegram launch requirement](evidence/phase-2-telegram-required.png) and the [portrait game after sign-in](evidence/phase-2-server-save.png).
