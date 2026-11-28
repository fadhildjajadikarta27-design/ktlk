# KOTALOKA

A playable 2D isometric life and work simulator set in Kampung Melati, an original Indonesian neighborhood. This folder is the Phase 1 vertical slice from Kotaloka Master Documentation v1.

## Play locally

Use Node.js 22.12 or newer. Open PowerShell and run:

```powershell
git clone https://github.com/fadhildjajadikarta27-design/ktlk.git
cd ktlk
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:5173. For the static build, run `npm.cmd run build`, then `npm.cmd run preview` and open http://127.0.0.1:4173. The static output is in `dist/`. On macOS or Linux, use `npm` in place of `npm.cmd`.

Use one browser origin and profile to continue your progress. The demo saves automatically. A private window offers a fresh playthrough and may clear its save when it closes.

## First playthrough

1. Leave Kos Melati and talk to Pak Damar. Tap a floor tile to walk there, drag the joystick, or use WASD or the arrow keys.
2. When you reach a gold interaction marker, tap it again, tap the action button, or press **E**. Use **Arahkan** on the current objective to follow a route.
3. Open **Ponsel** or press **P**. Go to Bursa Kerja, inspect the vacancy, and apply for Penjaga Warung Junior.
4. Enter Warung Bu Sari and start work. Visit the six stations in order. The maximum wage is KC 75.000 for a complete, accurate shift.
5. Buy food for KC 15.000. Enter Toko Rona, inspect a product at the display, choose a variant and quantity, and open the demo IDR quote and dummy QRIS.
6. Return to the kos and sleep until dawn. Reload to verify your position, needs, job, and wallet.

The game begins with KC 500.000 in virtual Kota Cash. Product prices at Toko Rona are fictional IDR amounts. The checkout illustration contains no payment data. The demo has no payment submission, reward redemption, withdrawal, address collection, or remote save.

## Development

| Command | Purpose |
| --- | --- |
| `npm run maps` | Regenerate the five Tiled JSON maps and editor terrain sheet from the seeded layout |
| `npm run typecheck` | Check TypeScript |
| `npm run lint` | Run ESLint |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Build the static application |
| `npm run test:e2e` | Run browser tests using Edge on Windows or Playwright Chromium elsewhere |

On platforms without the configured browser, run `npx playwright install chromium` and select an installed browser with `KOTALOKA_BROWSER` when applicable. Set `KOTALOKA_TEST_PREVIEW=1` after building to exercise the static output. Set `KOTALOKA_SCREENSHOTS=1` to save browser screenshots to `docs/evidence`.

The browser demo runs on localhost. [Phase 2 sign-in and server saves](docs/PHASE-2.md) covers local Supabase setup. The [Telegram trial runbook](docs/TELEGRAM-TRIAL.md) covers the dedicated build, HTTPS gateway, and device smoke test.

- [Architecture and decision log](docs/PHASE-1.md)
- [Verification report and screenshots](docs/VERIFICATION.md)
- [Asset provenance](docs/ASSETS.md)

