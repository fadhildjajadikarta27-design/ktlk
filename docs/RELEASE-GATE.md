# KOTALOKA release gate

- Release candidate: development, merge only after green typecheck, unit tests, Telegram build, local and persistent browser E2E, and gateway regression tests.
- The persistent browser CI uses a local embedded test database and signed fixtures, not the production database. Verify persistent session and reload against a non-production test account, using the actual Telegram Mini App and HTTPS gateway; verify unsigned and tampered launches reject.
- Confirm deployed Edge Function uses the same shared game/world/career rules as frontend. Do not touch unrelated projects.
- Verify the 64 reserved merchant plots are empty and non-interactive; no real payment or prize claims in the demo.
- Audit remaining limitations: tasks use client-visible answers; server-side proximity, ordinal, cooldown and rolling wage cap mitigate manipulation but do not stop automated play. Active-time shifts intentionally pause without client ticks; do not market anti-bot protection as complete. No cash redemption or real rewards until economic abuse controls are independently reviewed.
- Verify performance and input on actual Android/iOS Telegram WebViews; CI chromium is not a substitute.
- Public launch still requires the visual and operational scope agreed with the owner. Never label a release as verified when only a build has passed.
