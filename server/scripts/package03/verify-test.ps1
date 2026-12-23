$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..\..")
if (-not (Test-Path ".env.test")) { throw "Missing server .env.test" }
$approval = Read-Host "Type TEST to authorize synthetic TEST invoice, receipts and credit/debit notes (permanently consumes three TEST document numbers; no email)"
if ($approval -ne "TEST") { throw "Verification not authorized." }
$secure = Read-Host "Enter current integration.test@olive-billing.invalid TEST login password" -AsSecureString
$plain = $null
$encoded = $null
try {
    $plain = [System.Net.NetworkCredential]::new("", $secure).Password
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($plain))
    $plain = $null
    $encoded | & node --env-file=.env.test --import tsx scripts/package03/verify-test.mts
    if ($LASTEXITCODE -ne 0) { throw "Package03 TEST verification failed. Review the reported step." }
} finally {
    $plain = $null
    $encoded = $null
    $secure.Dispose()
}
