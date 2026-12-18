$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..\..")
if (-not (Test-Path ".env.test")) { throw "Missing server .env.test" }
$secure = Read-Host "Enter current integration.test@olive-billing.invalid TEST login password" -AsSecureString
$plain = $null
$encoded = $null
try {
    $plain = [System.Net.NetworkCredential]::new("", $secure).Password
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($plain))
    $plain = $null
    $encoded | & node --env-file=.env.test --import tsx scripts/p04/verify-test.mts
    if ($LASTEXITCODE -ne 0) { throw "P04 live verification failed. Review the reported step." }
} finally {
    $plain = $null
    $encoded = $null
    $secure.Dispose()
}
