# Percobaan deploy KOTALOKA di Telegram

Build ini mencakup game Phase 1, login Telegram, dan penyimpanan progres ke Supabase lokal. Gunakan bot pengembangan, akun penguji, dan basis data uji yang terpisah. Katalog dan QRIS tetap simulasi.

## Build dan gateway

Jalankan perintah dari folder `kotaloka`. Build Telegram selalu mengaktifkan login dan simpan server. Hasilnya ada di `dist-telegram/`. Build demo tetap menggunakan `npm run build` dan folder `dist/`.

Perintah di bawah mengasumsikan Caddy tersedia di PATH. Salinan portabel yang dipakai untuk verifikasi di workspace ini ada di `.trial-tools/caddy.exe`. [Rilis resmi Caddy 2.11.9](https://github.com/caddyserver/caddy/releases/tag/v2.11.9)

```powershell
npm.cmd ci
npm.cmd run build:telegram
caddy validate --config Caddyfile --adapter caddyfile
caddy run --config Caddyfile --adapter caddyfile
```

Caddy melayani build di `127.0.0.1:4174`. Hanya rute login, baca progres, dan perintah permainan yang diteruskan ke Supabase. Arahkan endpoint HTTPS staging yang sudah diotorisasi ke port ini. Endpoint tersebut harus meneruskan header `Origin` browser ke gateway. Halaman Mini App dan API harus memakai origin HTTPS yang sama. [Konfigurasi reverse proxy Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy), [Persyaratan URL Telegram Mini App](https://core.telegram.org/bots/api#webappinfo)

## Supabase dan bot uji

1. Jalankan stack Supabase lokal dengan Docker atau Podman. Ikuti [setup Phase 2](PHASE-2.md#run-with-local-supabase) untuk migrasi dan Edge Function.
2. Set `KOTALOKA_ORIGIN` di `supabase/functions/.env.local` ke origin HTTPS staging, misalnya `https://uji.example.com`. Isi `KOTALOKA_BOT_TOKEN` dengan token bot pengembangan. Simpan token di file server itu.
3. Di BotFather untuk bot pengembangan, buka **Bot Settings → Menu Button** atau gunakan `/setmenubutton`. Masukkan URL HTTPS staging yang sama. [Panduan menu button Telegram](https://core.telegram.org/bots/webapps#launching-mini-apps-from-the-menu-button)
4. Buka Mini App dari aplikasi Telegram Android atau iOS. Verifikasi status **SIMPAN SERVER**, pindah ubin, buka ponsel dalam game, lalu tutup dan buka kembali Mini App dengan akun yang sama. Posisi dan progres terakhir harus kembali. Coba akun kedua dan pastikan progresnya terpisah.
5. Jalani satu shift dan buka QRIS demo. Pastikan upah tercatat sekali dan QRIS menampilkan **SIMULASI · TIDAK DAPAT DIBAYAR**. Saat menutup percobaan, nonaktifkan rute staging dan hentikan gateway.

Percobaan pertama ditujukan untuk aplikasi native Telegram. Telegram Web dalam browser memiliki konteks cookie lintas situs dan belum diverifikasi.

Setelah BotFather membuat bot uji, menu juga bisa dikonfigurasi dari PowerShell 7 dengan `./scripts/connect-test-bot.ps1 -TestBotUsername @username_bot_uji`. Skrip membaca token dari konfigurasi lokal, memeriksa build dan API staging, lalu memverifikasi bahwa token cocok dengan username yang dipilih sebelum mengubah menu.

## Uji pra-deploy

Dengan Caddy di PATH dan build Telegram sudah dibuat, jalankan:

```powershell
$env:KOTALOKA_TELEGRAM_TRIAL='1'
npm.cmd run test:persistent
```

Secara default, tes menjalankan gateway HTTPS loopback dengan embedded PostgreSQL dan data Telegram sintetis. Untuk memakai file SDK resmi dalam tes, arahkan `KOTALOKA_TEST_TELEGRAM_SDK` ke salinan lokal [SDK Telegram Mini Apps](https://telegram.org/js/telegram-web-app.js). Runtime Telegram pada build tetap memuat SDK dari Telegram.

Untuk menguji stack resmi, jalankan Edge Function dengan `KOTALOKA_ORIGIN=https://127.0.0.1:5184` dan token fixture `kotaloka-local-test-fixture`, lalu set `KOTALOKA_REAL_SUPABASE=1` sebelum menjalankan tes yang sama. Gunakan token fixture hanya pada stack loopback uji. Setelah itu, uji peluncuran dengan bot pengembangan dan endpoint HTTPS staging.

## Hasil lokal · 28 November 2026

Caddy 2.11.9 memvalidasi konfigurasi dan menjalankan build statis lewat HTTPS loopback. Keempat tes browser lulus dengan SDK Telegram resmi, data peluncuran bertanda tangan sintetis, dan embedded PostgreSQL. Cookie sesi memakai atribut `Secure`. Rute di luar API game, termasuk file konfigurasi, mengembalikan HTTP 404.

TypeScript, ESLint, build Telegram, build demo, 15 tes Vitest, dan dua tes regresi browser Phase 1 juga lulus.

Walkthrough mencakup satu shift penuh, satu kredit KC 75.000, pembelian makanan virtual, QRIS simulasi, dan pemulihan saldo KC 560.000 setelah reload. Rute yang diubah saat sebuah langkah masih menunggu respons server sekarang dimulai dari tujuan langkah tersebut. Ini mencegah langkah yang sama dikirim dua kali saat pemain menekan **Arahkan** lagi.

Keempat tes browser juga lulus dalam 1,2 menit lewat stack Supabase lokal resmi. Supabase CLI 3.4.0 menerapkan migrasi `20261128065037`. PostgreSQL lokal mencatat dua profil dan dua simpanan dari sesi uji. Pengujian ini memakai SDK Telegram resmi dengan data peluncuran sintetis. Uji dari aplikasi Telegram masih menunggu bot pengembangan.

## Penyiapan host Windows

WSL 3.0.5 dan Docker Desktop aktif setelah Windows dimulai ulang. Docker Engine Linux 29.9.3 menjalankan proyek `kotaloka-local`. Jika host dimulai ulang lagi, buka Docker Desktop dan pastikan `docker version` menampilkan server Linux sebelum menjalankan Supabase. [Instalasi Docker Desktop di Windows](https://docs.docker.com/desktop/setup/install/windows-install/)

Caddy menyajikan build di `127.0.0.1:4174`. Cloudflare Quick Tunnel yang diotorisasi untuk data uji meneruskan port itu. Uji dari URL publik mengembalikan HTTP 200 untuk build Telegram dan HTTP 404 untuk rute Supabase langsung serta file konfigurasi. URL aktif tercatat di `.trial-tools/staging-processes.json` dan berubah saat Quick Tunnel dibuat ulang. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

Runtime Edge dengan token sintetis dihentikan sebelum tunnel dibuka. API game mengembalikan HTTP 503 sampai Edge Function dijalankan dengan token bot uji. Origin Quick Tunnel sudah disalin ke `supabase/functions/.env.local`, yang diabaikan Git. Sesudah token bot pengembangan tersedia, hidupkan Edge Function dengan file tersebut, pastikan `/api/kotaloka/state` mengembalikan HTTP 401 tanpa sesi, lalu jalankan skrip menu dengan username bot uji. Skrip menu telah lulus uji dengan respons Telegram tiruan.
