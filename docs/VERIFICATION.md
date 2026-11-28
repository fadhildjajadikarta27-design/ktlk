# Phase 1 verification

**28 November 2026 · Windows · Node 24.22.1 · Microsoft Edge 158.0.4370.33**

The walkthrough starts at Kos Melati and ends with saved work, needs, and wallet state. Both Playwright tests passed against the final static Vite build in 1.2 minutes. The handset checks use Edge touch emulation.

| Check | Evidence |
| --- | --- |
| TypeScript and ESLint | `npm run typecheck` and `npm run lint` completed successfully. |
| Domain and map tests | `npm test` passed 11 tests. They cover projection and inversion, routes to every interaction marker, portal destinations, collision and spawn recovery, shift validation and settlement, KC limits, food/rest/rent, versioned saves, failed writes, and IDR quotes. |
| Static bundle | `npm run build` completed successfully. The 11 game files total 1,680,802 bytes raw or 435,677 bytes when gzip-compressed separately. This is below the PRD's 8 MB compressed asset target. The optional license notice is served separately. |
| Desktop walkthrough | Playwright at 1440×900 verified WASD, **E**, **P**, path guidance, the landlord dialogue, job application, six work stations, store catalog, checkout, return to kos, and reload. |
| Economy | The walkthrough started at KC 500.000, credited exactly one KC 75.000 wage, and debited KC 15.000 for food. Reload preserved KC 560.000, the single wage entry, and restored energy. Unit tests cover food restoration when satiety is below 100 and partial shift settlement on expiry. |
| Commerce and pause | Two Hijau Hutan totes at Rp 89.000 each plus Rp 15.000 sample shipping produced exactly Rp 193.000. The dummy QRIS kept the world and clock paused. The walkthrough recorded no external requests or JavaScript page exceptions. |
| Touch and layout | Playwright exercised a floor tap, joystick override of an active route, the portrait phone, portrait-to-landscape canvas resizing, and pause on document visibility change. |

Visual review found a clipped portrait HUD and a distorted canvas frame during rotation. The final portrait screenshot shows the full HUD. The 844×390 landscape check confirmed that the renderer and CSS both use an 844×293 canvas, and the final screenshot shows the correct isometric proportions.

The local preview at [127.0.0.1:4173](http://127.0.0.1:4173/) returned HTTP 200 for the game and the district map.

## Screenshots

- [Kos and playable character](evidence/01-kos-desktop.png)
- [Kampung Melati street](evidence/02-kampung-desktop.png)
- [First shopkeeper task](evidence/03-shift-desktop.png)
- [Non-payable QRIS demonstration](evidence/04-qris-desktop.png)
- [Portrait gameplay](evidence/05-portrait-kos.png)
- [Portrait smartphone](evidence/06-portrait-phone.png)
- [Landscape gameplay](evidence/07-landscape-kos.png)

Actual Telegram Android and iOS device compatibility, median FPS, p95 cold load on a 10 Mbps connection, and open-ended player sessions remain unverified. The [decision log](PHASE-1.md) records remaining art, telemetry, and scope decisions.
