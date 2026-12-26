$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..\..")
if (-not (Test-Path ".env.test")) { throw "Missing server .env.test" }
if ((& node -v) -notmatch '^v24\.') { throw "Select Node.js 24 before continuing." }
$approval = Read-Host "Type TEST to authorize live read-only reports against existing synthetic TEST fixtures (login/logout audit only; NO document numbers or business writes)"
if ($approval -ne "TEST") { throw "Verification not authorized." }
$secure = Read-Host "Enter current integration.test@olive-billing.invalid TEST login password" -AsSecureString
$plain = $null
$encoded = $null
try {
    $plain = [System.Net.NetworkCredential]::new("", $secure).Password
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($plain))
    $plain = $null
    $encoded | & node --env-file=.env.test --import tsx scripts/package04/verify-test.mts
    if ($LASTEXITCODE -ne 0) { throw "Package04 TEST verification failed. Review the reported step." }
} finally {
    $plain = $null
    $encoded = $null
    $secure.Dispose()
}
