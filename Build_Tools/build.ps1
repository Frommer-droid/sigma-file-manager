$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed with exit code $LASTEXITCODE" }

    npm run tauri:build
    if ($LASTEXITCODE -ne 0) { throw "tauri build failed with exit code $LASTEXITCODE" }

    npm run tauri:build:portable
    if ($LASTEXITCODE -ne 0) { throw "portable build failed with exit code $LASTEXITCODE" }

    $version = (Get-Content -Raw (Join-Path $projectRoot 'VERSION')).Trim()
    $stage = Join-Path $projectRoot 'Sigma File Manager'
    New-Item -ItemType Directory -Force -Path $stage | Out-Null
    Copy-Item -LiteralPath (Join-Path $projectRoot 'src-tauri\target\release\sigma-file-manager.exe') `
        -Destination (Join-Path $stage 'Sigma File Manager.exe') -Force
    Copy-Item -LiteralPath (Join-Path $projectRoot 'VERSION') `
        -Destination (Join-Path $stage 'VERSION') -Force

    $installerPath = Join-Path ([Environment]::GetFolderPath('Desktop')) "Sigma File Manager_${version}_x64-setup.exe"

    Write-Output "Built Sigma File Manager $version"
    Write-Output "Portable app: $(Join-Path $stage 'Sigma File Manager.exe')"
    Write-Output "Installer: $installerPath"
}
finally {
    Pop-Location
}
