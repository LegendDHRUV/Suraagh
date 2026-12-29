$ErrorActionPreference = "Stop"
function Run($c) { Invoke-Expression $c; if ($LASTEXITCODE -ne 0) { throw "Failed: $c" } }
$site = Read-Host "Your live address (https://...)"
Run "node set-site.mjs $site"
Run "npx wrangler login"
Run "npx wrangler d1 migrations apply safekit-db --remote"
Run "npx wrangler deploy"
