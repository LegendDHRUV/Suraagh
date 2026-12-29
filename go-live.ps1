# Suraagh: one-command go-live. First set your subdomain in the Cloudflare dashboard.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Run($cmd) { Write-Host "`n> $cmd" -ForegroundColor Cyan; cmd /c $cmd; if ($LASTEXITCODE -ne 0) { Write-Host "Stopped. Copy the error above and send it for help." -ForegroundColor Red; exit 1 } }

$sub = (Read-Host "Subdomain you set in Cloudflare (example: suraagh)").Trim().ToLower()
if ($sub -notmatch '^[a-z0-9-]+$') { Write-Host "Type only the middle word, like suraagh" -ForegroundColor Red; exit 1 }
$name = 'suraagh'; if ($sub -eq 'suraagh') { $name = 'app' }
$toml = Join-Path $PSScriptRoot 'wrangler.toml'
$text = [IO.File]::ReadAllText($toml) -replace '(?m)^name = "[^"]*"', "name = `"$name`""
[IO.File]::WriteAllText($toml, $text)
$site = "https://$name.$sub.workers.dev"
Write-Host "Your address will be $site"
if ((Read-Host "Is this correct? (y/n)") -ne 'y') { exit }

Run 'npm install'
Run 'npx wrangler login'
Run 'npm run deploy'
if ((Read-Host "Set the 4 secrets now? Say y on first run (y/n)") -eq 'y') {
  foreach ($s in 'ADMIN_KEY','SALT','MAIL_KEY','TURNSTILE_SECRET') { Run "npx wrangler secret put $s" }
}
Run "node set-site.mjs $site"
Run 'npx wrangler deploy'
Write-Host "`nLive at $site" -ForegroundColor Green
Write-Host "Now add $name.$sub.workers.dev to your Turnstile allowed hostnames."
