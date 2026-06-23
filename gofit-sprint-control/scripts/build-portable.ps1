$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$distRoot = Join-Path $projectRoot "dist"
$packageJson = Get-Content -LiteralPath (Join-Path $projectRoot "package.json") -Raw | ConvertFrom-Json
$appVersion = $packageJson.version
$buildStamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
$packageName = "gofit-sprint-control-v$appVersion"
$packageRoot = Join-Path $distRoot $packageName
$appRoot = Join-Path $packageRoot "app"
$nodeRoot = Join-Path $packageRoot "node"
$zipPath = Join-Path $distRoot "$packageName.zip"

function Write-Step {
  param([string] $Message)
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Yellow
}

Set-Location $projectRoot

Write-Step "Building GOFIT SPRINT Control"
npm.cmd run build

Write-Step "Preparing portable package"
if (Test-Path $packageRoot) {
  Remove-Item -LiteralPath $packageRoot -Recurse -Force
}

if (Test-Path $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

New-Item -ItemType Directory -Path $appRoot -Force | Out-Null
New-Item -ItemType Directory -Path $nodeRoot -Force | Out-Null

$standaloneRoot = Join-Path $projectRoot ".next\standalone"
$staticRoot = Join-Path $projectRoot ".next\static"
$publicRoot = Join-Path $projectRoot "public"

if (!(Test-Path $standaloneRoot)) {
  throw "Standalone build output was not found. Check next.config.ts output setting."
}

Copy-Item -Path (Join-Path $standaloneRoot "*") -Destination $appRoot -Recurse -Force

if (Test-Path $staticRoot) {
  $standaloneStaticRoot = Join-Path $appRoot ".next\static"
  New-Item -ItemType Directory -Path $standaloneStaticRoot -Force | Out-Null
  Copy-Item -Path (Join-Path $staticRoot "*") -Destination $standaloneStaticRoot -Recurse -Force
}

if (Test-Path $publicRoot) {
  $standalonePublicRoot = Join-Path $appRoot "public"
  New-Item -ItemType Directory -Path $standalonePublicRoot -Force | Out-Null
  Copy-Item -Path (Join-Path $publicRoot "*") -Destination $standalonePublicRoot -Recurse -Force
}

$nodePath = (Get-Command node.exe).Source
Copy-Item -LiteralPath $nodePath -Destination (Join-Path $nodeRoot "node.exe") -Force

$launcher = @"
@echo off
setlocal
title GOFIT SPRINT Control v$appVersion
set "ROOT=%~dp0"
set "APP_DIR=%ROOT%app"
set "NODE_EXE=%ROOT%node\node.exe"
set "HOSTNAME=0.0.0.0"
set "PORT=3001"

cd /d "%APP_DIR%"

echo.
echo GOFIT SPRINT Control v$appVersion
echo ==========================
echo Admin:   http://localhost:%PORT%/admin
echo Display: http://localhost:%PORT%/display
echo.
echo For another display device on the same router, open:
echo http://THIS-PC-IP:%PORT%/display
echo.
echo Close this window to stop the control server.
echo.

start "" "http://localhost:%PORT%/admin"
"%NODE_EXE%" server.js
pause
"@

Set-Content -LiteralPath (Join-Path $packageRoot "GOFIT-SPRINT-Control.bat") -Value $launcher -Encoding ASCII

$displayLauncher = @'
@echo off
setlocal
set "PORT=3001"
start "" "http://localhost:%PORT%/display"
'@

Set-Content -LiteralPath (Join-Path $packageRoot "OPEN-DISPLAY.bat") -Value $displayLauncher -Encoding ASCII

$versionFile = @"
GOFIT SPRINT Control
Version: v$appVersion
Build: $buildStamp
"@

Set-Content -LiteralPath (Join-Path $packageRoot "VERSION.txt") -Value $versionFile -Encoding ASCII

$readme = @"
GOFIT SPRINT Control portable package
Version: v$appVersion
Build: $buildStamp

How to run
1. Extract this folder to the event control PC.
   Recommended path: C:\GOFIT-SPRINT-Control
2. Run GOFIT-SPRINT-Control.bat.
3. The admin screen opens at http://localhost:3001/admin.
4. The display screen is http://localhost:3001/display.

Notes
- No Node.js or npm installation is required. This package includes node.exe and the built server files.
- Chrome or Edge is required for Web Bluetooth sensor registration.
- Keep the command window open while operating the event.
- Bluetooth RUNN sensor connection must be done on the same PC/browser running the admin screen.
- Web Bluetooth works on Chrome or Edge through localhost.
- For a display device on the same router, use the control PC IP address:
  http://CONTROL-PC-IP:3001/display
- Event data is local to this PC/browser, so records do not mix with other event PCs.
- Use the in-app reset functions before a new event.
- If the server does not start from a folder with non-English characters, move it to:
  C:\GOFIT-SPRINT-Control
"@

Set-Content -LiteralPath (Join-Path $packageRoot "README.txt") -Value $readme -Encoding ASCII

Write-Step "Creating ZIP archive"
Compress-Archive -LiteralPath $packageRoot -DestinationPath $zipPath -Force

Write-Host ""
Write-Host "Portable package created:" -ForegroundColor Green
Write-Host $packageRoot
Write-Host $zipPath
