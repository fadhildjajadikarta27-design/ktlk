[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^@?[A-Za-z0-9_]{5,32}$')]
    [string]$TestBotUsername
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$config = Join-Path $project 'supabase/functions/.env.local'
if (!(Test-Path -LiteralPath $config)) {
    throw 'Konfigurasi Supabase lokal belum tersedia.'
}

$settings = @{}
foreach ($line in Get-Content -LiteralPath $config) {
    if ($line -match '^\s*(KOTALOKA_BOT_TOKEN|KOTALOKA_ORIGIN)\s*=\s*(.*?)\s*$') {
        $settings[$Matches[1]] = $Matches[2].Trim('"').Trim("'")
    }
}

$token = $settings['KOTALOKA_BOT_TOKEN']
if ($token -notmatch '^\d+:[A-Za-z0-9_-]{25,}$') {
    throw 'Isi KOTALOKA_BOT_TOKEN dengan token bot uji di konfigurasi lokal.'
}

$origin = $null
if (![Uri]::TryCreate($settings['KOTALOKA_ORIGIN'], [UriKind]::Absolute, [ref]$origin) -or
    $origin.Scheme -ne 'https' -or $origin.IsLoopback -or
    $origin.UserInfo -or $origin.Query -or $origin.Fragment -or $origin.AbsolutePath -ne '/') {
    throw 'Isi KOTALOKA_ORIGIN dengan origin HTTPS staging yang dapat dibuka dari Telegram.'
}

$index = Get-Content -Raw -LiteralPath (Join-Path $project 'dist-telegram/index.html')
$page = Invoke-WebRequest -Uri $origin -MaximumRedirection 0 -TimeoutSec 15
if ($page.Content.TrimEnd() -cne $index.TrimEnd()) {
    throw 'Halaman HTTPS tidak menyajikan build Telegram dari workspace ini.'
}

$stateUrl = [Uri]::new($origin, '/api/kotaloka/state')
$state = Invoke-WebRequest -Uri $stateUrl -MaximumRedirection 0 -TimeoutSec 15 -SkipHttpErrorCheck
if ([int]$state.StatusCode -ne 401 -or $state.Headers['Cache-Control'] -notcontains 'no-store') {
    throw 'API game staging belum siap menerima sesi Telegram.'
}

function Invoke-TestBotApi([string]$Method, [hashtable]$Body = @{}) {
    $call = @{
        Uri = 'https://api.telegram.org/bot' + $token + '/' + $Method
        Method = 'Post'
        TimeoutSec = 15
        MaximumRedirection = 0
        ContentType = 'application/json'
        Body = ConvertTo-Json -InputObject $Body -Depth 5 -Compress
    }
    try {
        $response = Invoke-RestMethod @call
    } catch {
        throw "Telegram Bot API gagal pada $Method. Periksa token dan koneksi."
    }
    if (!$response.ok) { throw "Telegram Bot API menolak $Method." }
    return $response.result
}

$expectedUsername = $TestBotUsername.TrimStart('@')
$bot = Invoke-TestBotApi 'getMe'
if (!$bot.is_bot -or $bot.username -ine $expectedUsername) {
    throw 'Token tidak cocok dengan username bot uji yang dipilih.'
}

$menu = @{ type = 'web_app'; text = 'Main KOTALOKA'; web_app = @{ url = $origin.AbsoluteUri } }
$null = Invoke-TestBotApi 'setChatMenuButton' @{ menu_button = $menu }
$saved = Invoke-TestBotApi 'getChatMenuButton'
if ($saved.type -ne $menu.type -or $saved.text -cne $menu.text -or $saved.web_app.url -cne $menu.web_app.url) {
    throw 'Konfigurasi menu bot tidak dapat dikonfirmasi.'
}

Write-Output ('https://t.me/' + $bot.username)
