# Cloud deployment (staging preparation)

- Cloudflare Pages: build `npm run build:telegram`, output `dist-telegram`, Node >=22.12.
- Cloudflare Pages Functions proxy only the three /api/kotaloka endpoints to the dedicated KOTALOKA Supabase project.
- Supabase project: yfkebfmmnduwjnpqzsxr. Apply the existing Telegram sessions migration once; do not reapply to a populated database.
- In Supabase Edge Function secrets, configure KOTALOKA_ORIGIN=https://ktlk-b61.pages.dev and KOTALOKA_BOT_TOKEN with the actual development bot token. Never commit this token or service role key. Supabase injects SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
- Deploy kotaloka with JWT verification disabled as in supabase/config.toml: it validates signed Telegram initData and server sessions itself.
- Keep preview deployment disabled while developing, and do not merge until release approval. The production origin deliberately rejects POST requests from preview domains.
- Verify direct unauthenticated state returns 401, cross-origin POST returns 403, Telegram login returns Secure HttpOnly SameSite session cookie, and reconnect/save works in native Telegram. Confirm account isolation and replay rejection before enabling real users.
