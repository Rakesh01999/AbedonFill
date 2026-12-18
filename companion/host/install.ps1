# AbedonFill Companion installer (Windows)
#
# Registers the Native Messaging host for Google Chrome and copies the
# Companion (host launcher + bundled Node runtime + gateway) to
# %LOCALAPPDATA%\AbedonFill\Companion.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File install.ps1 -ExtensionId <id>
#   powershell -ExecutionPolicy Bypass -File install.ps1            # prompts
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall

param(
    [string]$ExtensionId = '',
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'AbedonFill\Companion'),
    [string]$NodeExe = '',
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$HostName = 'com.abedonfill.companion'
$RegPath = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$HostName"
$SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path

if ($Uninstall) {
    if (Test-Path $RegPath) { Remove-Item $RegPath -Recurse -Force }
    $uninstallCmd = Join-Path (Split-Path $InstallDir -Parent) 'Uninstall Companion.cmd'
    if (Test-Path $uninstallCmd) { Remove-Item $uninstallCmd -Force -ErrorAction SilentlyContinue }
    if (Test-Path $InstallDir) {
        try {
            Remove-Item $InstallDir -Recurse -Force
        } catch {
            Write-Host "Registry entry removed, but some files could not be deleted: $InstallDir" -ForegroundColor Yellow
            Write-Host "Close Chrome and run the uninstaller again." -ForegroundColor Yellow
            exit 0
        }
    }
    Write-Host 'AbedonFill Companion uninstalled.' -ForegroundColor Green
    exit 0
}

if (-not $ExtensionId) {
    $clipboard = ''
    try { $clipboard = (Get-Clipboard -ErrorAction SilentlyContinue) } catch { $clipboard = '' }
    if ($clipboard -and $clipboard.Trim() -match '^[a-p]{32}$') {
        $ExtensionId = $clipboard.Trim()
        Write-Host "Using the extension ID from the clipboard: $ExtensionId" -ForegroundColor Green
    }
}
if (-not $ExtensionId) {
    Write-Host ''
    Write-Host 'AbedonFill Companion setup' -ForegroundColor Green
    Write-Host 'Open AbedonFill -> SMS Sync and copy the extension ID shown there.'
    $ExtensionId = Read-Host 'Paste the extension ID'
}
$ExtensionId = $ExtensionId.Trim()
if ($ExtensionId -notmatch '^[a-p]{32}$') {
    throw 'That does not look like a Chrome extension ID (32 letters from a to p).'
}

$launcher = Join-Path $SourceDir 'bin\abedonfill-host.exe'
if (-not (Test-Path $launcher)) {
    $gcc = Get-Command gcc -ErrorAction SilentlyContinue
    if (-not $gcc) {
        throw 'The Companion launcher is missing. Use the packaged Companion release (it includes abedonfill-host.exe).'
    }
    New-Item -ItemType Directory -Force -Path (Split-Path $launcher -Parent) | Out-Null
    & $gcc.Source -O2 -s -o $launcher (Join-Path $SourceDir 'launcher.c')
    if ($LASTEXITCODE -ne 0) { throw 'Could not build the Companion launcher.' }
}

$runtime = Join-Path $SourceDir 'runtime\node.exe'
if (-not (Test-Path $runtime)) {
    if ($NodeExe -and (Test-Path $NodeExe)) {
        $runtime = $NodeExe
    } else {
        $node = Get-Command node -ErrorAction SilentlyContinue
        if ($node) { $runtime = $node.Source }
    }
}
if (-not $runtime -or -not (Test-Path $runtime)) {
    throw 'The Companion package is missing its Node runtime. Use the packaged release or install Node.js for development.'
}

New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir 'host') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir 'sms-gateway') | Out-Null
$HostDir = Join-Path $InstallDir 'host'

Copy-Item $launcher (Join-Path $HostDir 'abedonfill-host.exe') -Force
Copy-Item $runtime (Join-Path $HostDir 'node.exe') -Force
Copy-Item (Join-Path $SourceDir 'host.mjs') (Join-Path $HostDir 'host.mjs') -Force
Copy-Item (Join-Path $SourceDir 'gateway-runner.mjs') (Join-Path $HostDir 'gateway-runner.mjs') -Force
$GatewayDir = Join-Path (Split-Path $SourceDir -Parent) 'sms-gateway'
Copy-Item (Join-Path $GatewayDir 'gateway.mjs') (Join-Path $InstallDir 'sms-gateway\gateway.mjs') -Force
Copy-Item (Join-Path $GatewayDir 'sms-parser.mjs') (Join-Path $InstallDir 'sms-gateway\sms-parser.mjs') -Force

$manifestPath = Join-Path $InstallDir "$HostName.json"
$manifest = [ordered]@{
    name = $HostName
    description = 'AbedonFill local SMS companion'
    path = (Join-Path $HostDir 'abedonfill-host.exe')
    type = 'stdio'
    allowed_origins = @("chrome-extension://$ExtensionId/")
}
$json = $manifest | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($manifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))

New-Item -Path $RegPath -Force | Out-Null
Set-Item -Path $RegPath -Value $manifestPath

$uninstallCmd = Join-Path (Split-Path $InstallDir -Parent) 'Uninstall Companion.cmd'
$uninstallBody = "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"$SourceDir\install.ps1`" -Uninstall`r`npause`r`n"
[System.IO.File]::WriteAllText($uninstallCmd, $uninstallBody, (New-Object System.Text.UTF8Encoding($false)))

Write-Host ''
Write-Host 'AbedonFill Companion installed.' -ForegroundColor Green
Write-Host "  Host:      $HostDir\abedonfill-host.exe"
Write-Host "  Extension: chrome-extension://$ExtensionId/"
Write-Host 'Return to AbedonFill -> SMS Sync and press Connect Companion.'
Write-Host ''
