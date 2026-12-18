# Builds the Windows Companion release folder and zip.
#
# The output bundles node.exe so ordinary users do not install Node.js.
# Usage: powershell -ExecutionPolicy Bypass -File package.ps1 [-OutDir <path>]

param(
    [string]$OutDir = (Join-Path $env:TEMP 'AbedonFill-Companion-Release')
)

$ErrorActionPreference = 'Stop'
$SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ParentDir = Split-Path $SourceDir -Parent
$Stage = Join-Path $OutDir 'AbedonFill-Companion-Windows'

if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $Stage 'host\bin') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Stage 'host\runtime') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Stage 'sms-gateway') | Out-Null

$launcher = Join-Path $SourceDir 'bin\abedonfill-host.exe'
if (-not (Test-Path $launcher)) {
    $gcc = Get-Command gcc -ErrorAction SilentlyContinue
    if (-not $gcc) { throw 'gcc is required to build the Companion launcher.' }
    New-Item -ItemType Directory -Force -Path (Split-Path $launcher -Parent) | Out-Null
    & $gcc.Source -O2 -s -o $launcher (Join-Path $SourceDir 'launcher.c')
    if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed.' }
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw 'node.exe is required to package the bundled runtime.' }

Copy-Item $launcher (Join-Path $Stage 'host\bin\abedonfill-host.exe') -Force
Copy-Item (Join-Path $SourceDir 'host.mjs') (Join-Path $Stage 'host\host.mjs') -Force
Copy-Item (Join-Path $SourceDir 'gateway-runner.mjs') (Join-Path $Stage 'host\gateway-runner.mjs') -Force
Copy-Item (Join-Path $SourceDir 'install.ps1') (Join-Path $Stage 'host\install.ps1') -Force
Copy-Item (Join-Path $SourceDir 'launcher.c') (Join-Path $Stage 'host\launcher.c') -Force
Copy-Item (Join-Path $SourceDir 'README.md') (Join-Path $Stage 'host\README.md') -Force
Copy-Item $node.Source (Join-Path $Stage 'host\runtime\node.exe') -Force
Copy-Item (Join-Path $ParentDir 'sms-gateway\gateway.mjs') (Join-Path $Stage 'sms-gateway\gateway.mjs') -Force
Copy-Item (Join-Path $ParentDir 'sms-gateway\sms-parser.mjs') (Join-Path $Stage 'sms-gateway\sms-parser.mjs') -Force

$setup = @"
@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0host\install.ps1"
if errorlevel 1 pause
"@
[System.IO.File]::WriteAllText((Join-Path $Stage 'Setup.cmd'), $setup, (New-Object System.Text.UTF8Encoding($false)))

$zip = Join-Path $OutDir 'AbedonFill-Companion-Windows.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $Stage '*') -DestinationPath $zip -Force
Write-Host "Companion package: $zip" -ForegroundColor Green
