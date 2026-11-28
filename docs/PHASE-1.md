# Phase 1 architecture and decisions

This implementation covers PRD P0. The user's attached archive supplied the project specifications and AGENTS handoff. The current request authorized implementation and local verification. When the specifications overlap, the PRD determines scope, the GED determines prices and timing, the TDD determines architecture and security, and the BRD determines merchant behavior.

## Runtime

| Layer | Phase 1 implementation |
| --- | --- |
| World | Phaser 3.90, a fixed 2:1 camera, 64×32 logical tiles, interpolated four-direction steps, feet-based depth ordering, A* routing, and collision on the tile grid |
| Maps | Five Tiled isometric JSON maps in `public/maps`. Open the `.tmj` files in Tiled beside `terrain.png`. Layers contain terrain, decals, obstacles, décor, interactions, portals, spawn, and foreground. The map script is the source for the committed seed exports. Phaser uses a custom renderer for taller illustrated objects and cutaway interiors. |
| Interface | React, TypeScript and Vite. The world stays mounted while accessible dialogs overlay it. Keyboard and touch controls share the world interaction rules. |
| Logic | The TypeScript reducer validates tile steps, interaction range, shift order, eligibility and settlement, needs, rent, and currency changes. Shop tasks use a deterministic order seed. There is one active shift and every successful wage is tied to its shift ID. |
| Local data | A versioned browser snapshot holds the player, integer KC ledger, and applied command IDs. One storage write commits state and its ledger together. Web Locks serialize writes across tabs where the browser supports them. The fallback is intended for a single tab. |
| Commerce | A fictional merchant, three fixed products, selectable variants, sample stock and policies, and a one-item demo quote in integer IDR. The QRIS illustration is decorative. The library stores no order and has no payment endpoint. |

## Supabase boundary

`GameBackend` separates runtime state from storage. `GameSession` submits commands with a request ID and expected version and consumes the returned canonical state. The local adapter owns validation and quote computation for this build. Browser-local state is editable and is only suitable for the demo.

The P1 boundary can hydrate its initial client cache asynchronously and use authenticated Supabase Edge Functions for commands and catalog/quote operations. The TDD calls for server-side Telegram session exchange, server-owned time and job rules, and atomic Postgres transactions around wallets, the ledger and request IDs. Authorization and row-level restrictions belong on the server. Phase 1 has no hosted database, migrations, service credentials, or auth endpoints. [Supabase Edge Functions](https://supabase.com/docs/guides/functions), [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), [Telegram Mini Apps](https://core.telegram.org/bots/webapps)

## Decisions and remaining gaps

| ID | Decision or unresolved requirement |
| --- | --- |
| P0-01 | The existing repository contains unrelated projects. The vertical slice lives in its own package with a separate npm lockfile. District and interior dimensions use the GDD's 48×48 and 12×12 baseline. Café, depot and expansion locations are scenery with lock messages. |
| P0-02 | The prototype uses original runtime raster textures rather than a production sprite atlas. Four-direction walking has four frames per direction. Interactions use markers, dialogue and sound. A separate interaction animation, full ambient track and final art review remain open. Doors fade between exterior and roofless interior maps. |
| P0-03 | The NPC accepts eligible applications immediately. The local save records acceptance without a separate pending or review queue. The GED's four-minute shift is an active-play deadline. Finishing all six tasks can settle it early. A wrong choice permits retry with a quality reduction, and expiry pays for verified progress. Dialogs for answering shift tasks continue the timer. |
| P0-04 | Food can be purchased at full satiety so the first-day walkthrough can finish within five minutes. Food restoration caps at 100. If rent remains unpaid after the two-day grace period, the player keeps access to the kos, food assistance when insolvent, and regular shifts for recovery. Dedicated rent recovery tasks remain open. |
| P0-05 | The catalog samples a fixed Bandung shipping fee and demo quote expiry. It collects no customer data and does not reserve stock. Real ordering, Telegram identity, cloud save, and merchant tooling are P1 or later in the PRD. |
| P0-06 | Local progression fields and the KC ledger provide walkthrough evidence. A formal product analytics pipeline, invited-player playtests and retention measurement are still open. |
| P0-07 | The optional Telegram bridge was designed for a safe-area-aware WebView. Actual Telegram Android and iOS performance and cold-load gates still require device testing. |
