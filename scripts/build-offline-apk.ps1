$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$artifactsRoot = Join-Path $projectRoot "artifacts"
$androidRoot = Join-Path $projectRoot "android"
$gradleFile = Join-Path $androidRoot "app\build.gradle"
$sourceApk = Join-Path $androidRoot "app\build\outputs\apk\debug\app-debug.apk"

function Write-Step {
  param([string] $Message)
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Yellow
}

Set-Location $projectRoot

$gradleText = Get-Content -LiteralPath $gradleFile -Raw
$versionName = [regex]::Match($gradleText, 'versionName\s+"([^"]+)"').Groups[1].Value
$versionCode = [regex]::Match($gradleText, 'versionCode\s+(\d+)').Groups[1].Value

if (!$versionName -or !$versionCode) {
  throw "Could not read Android versionName/versionCode from android/app/build.gradle."
}

Write-Step "Building offline web bundle"
$env:GOFIT_OFFLINE_EXPORT = "1"
try {
  npm.cmd run build
} finally {
  Remove-Item Env:\GOFIT_OFFLINE_EXPORT -ErrorAction SilentlyContinue
}

Write-Step "Syncing Capacitor Android project"
npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) {
  throw "Capacitor Android sync failed."
}

Write-Step "Building Android debug APK"
if (Test-Path $sourceApk) {
  Remove-Item -LiteralPath $sourceApk -Force
}

if (!$env:JAVA_HOME) {
  $bundledJava = Get-ChildItem -Path (Join-Path $projectRoot ".codex-jdk-temp") -Recurse -Filter java.exe -ErrorAction SilentlyContinue |
    Select-Object -First 1

  if ($bundledJava) {
    $env:JAVA_HOME = Split-Path (Split-Path $bundledJava.FullName -Parent) -Parent
  }
}

if (!$env:ANDROID_HOME) {
  $bundledAndroidSdk = Join-Path $projectRoot ".codex-android-sdk-temp"

  if (Test-Path (Join-Path $bundledAndroidSdk "platforms")) {
    $env:ANDROID_HOME = $bundledAndroidSdk
    $env:ANDROID_SDK_ROOT = $bundledAndroidSdk
  }
}

Push-Location $androidRoot
try {
  .\gradlew.bat assembleDebug --stacktrace
  if ($LASTEXITCODE -ne 0) {
    throw "Gradle Android debug build failed."
  }
} finally {
  Pop-Location
}

Write-Step "Copying APK artifact"
New-Item -ItemType Directory -Path $artifactsRoot -Force | Out-Null

$targetApk = Join-Path $artifactsRoot "gofit-sprint-v$versionName-code$versionCode-offline-debug.apk"

if (!(Test-Path $sourceApk)) {
  throw "APK output was not found: $sourceApk"
}

Copy-Item -LiteralPath $sourceApk -Destination $targetApk -Force

Write-Host ""
Write-Host "Offline APK created:" -ForegroundColor Green
Write-Host $targetApk
