$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..\..")
if (-not (Test-Path ".env.test")) { throw "Missing server .env.test" }
$approval = Read-Host "Type TEST to authorize synthetic TEST invoice creation, issuance and cancellation (consumes one TEST sequence number)"
if ($approval -ne "TEST") { throw "Verification not authorized." }
$recipient = Read-Host "Optional authorized TEST mailbox for a real PDF email (leave blank to skip SMTP)"
$env:PACKAGE01_TEST_RECIPIENT = $recipient
$secure = Read-Host "Enter current integration.test@olive-billing.invalid TEST login password" -AsSecureString
$plain = $null
$encoded = $null
try {
    $plain = [System.Net.NetworkCredential]::new("", $secure).Password
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($plain))
    $plain = $null
    $encoded | & node --env-file=.env.test --import tsx scripts/package01/verify-test.mts
    if ($LASTEXITCODE -ne 0) { throw "Package01 live verification failed. Review the reported step." }
} finally {
    $plain = $null
    $encoded = $null
    $secure.Dispose()
    Remove-Item Env:PACKAGE01_TEST_RECIPIENT -ErrorAction SilentlyContinue
}
