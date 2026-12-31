param(
    [string]$SourceProfile = (Join-Path $env:APPDATA 'com.sigma-file-manager.app'),
    [string]$PortableData = (Join-Path (Split-Path -Parent $PSScriptRoot) 'Sigma File Manager\sigma-file-manager-data')
)

$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$portableAppRoot = Join-Path $projectRoot 'Sigma File Manager'
$running = Get-CimInstance Win32_Process | Where-Object {
    $_.ExecutablePath -and $_.ExecutablePath.StartsWith($portableAppRoot, [System.StringComparison]::OrdinalIgnoreCase)
}

if ($running) {
    throw 'Close the portable Sigma File Manager app before syncing its profile.'
}

if (-not (Test-Path -LiteralPath $SourceProfile)) {
    throw "Development profile not found: $SourceProfile"
}

if (-not (Test-Path -LiteralPath $PortableData)) {
    throw "Portable data folder not found: $PortableData"
}

function Test-NeedsCopy {
    param([string]$SourcePath, [string]$DestinationPath)

    if (-not (Test-Path -LiteralPath $DestinationPath)) {
        return $true
    }

    return (Get-Item -LiteralPath $SourcePath).LastWriteTimeUtc -gt (Get-Item -LiteralPath $DestinationPath).LastWriteTimeUtc
}

function Copy-VerifiedFile {
    param([string]$SourcePath, [string]$DestinationPath, [string]$Label)

    $parent = Split-Path -Parent $DestinationPath
    if ($parent) {
        New-Item -ItemType Directory -Force -Path $parent | Out-Null
    }

    Copy-Item -LiteralPath $SourcePath -Destination $DestinationPath -Force

    $sourceHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $SourcePath).Hash
    $destinationHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $DestinationPath).Hash
    $sourceLength = (Get-Item -LiteralPath $SourcePath).Length
    $destinationLength = (Get-Item -LiteralPath $DestinationPath).Length

    if ($sourceHash -ne $destinationHash -or $sourceLength -ne $destinationLength) {
        throw "Verification failed for $Label`: $DestinationPath"
    }
}

$copiedFiles = 0
$skippedFiles = 0

$sourceUserData = Join-Path $SourceProfile 'user-data'
$targetUserData = Join-Path $PortableData 'user-data'

if (Test-Path -LiteralPath $sourceUserData) {
    New-Item -ItemType Directory -Force -Path $targetUserData | Out-Null

    Get-ChildItem -LiteralPath $sourceUserData -File -Force | ForEach-Object {
        $destination = Join-Path $targetUserData $_.Name

        if (Test-NeedsCopy -SourcePath $_.FullName -DestinationPath $destination) {
            Copy-VerifiedFile -SourcePath $_.FullName -DestinationPath $destination -Label "user-data/$($_.Name)"
            $copiedFiles++
        }
        else {
            $skippedFiles++
        }
    }
}

$syncedExtensionDirectories = 0

foreach ($subdirectory in @('extensions', 'extensions-storage')) {
    $sourceDirectory = Join-Path $SourceProfile $subdirectory

    if (-not (Test-Path -LiteralPath $sourceDirectory)) {
        continue
    }

    $targetDirectory = Join-Path $PortableData $subdirectory
    New-Item -ItemType Directory -Force -Path $targetDirectory | Out-Null

    Get-ChildItem -LiteralPath $sourceDirectory -Directory -Force | Where-Object { -not $_.Name.StartsWith('.') } | ForEach-Object {
        $extensionName = $_.Name
        $extensionSourceRoot = $_.FullName
        $extensionTargetRoot = Join-Path $targetDirectory $extensionName
        $extensionSynced = $false

        Get-ChildItem -LiteralPath $extensionSourceRoot -Recurse -File -Force | ForEach-Object {
            $relativePath = $_.FullName.Substring($extensionSourceRoot.Length).TrimStart('\', '/')
            $destination = Join-Path $extensionTargetRoot $relativePath

            if (Test-NeedsCopy -SourcePath $_.FullName -DestinationPath $destination) {
                Copy-VerifiedFile -SourcePath $_.FullName -DestinationPath $destination -Label "$subdirectory/$extensionName/$relativePath"
                $copiedFiles++
                $extensionSynced = $true
            }
            else {
                $skippedFiles++
            }
        }

        if ($extensionSynced) {
            $syncedExtensionDirectories++
        }
    }
}

Write-Output "Profile sync complete: copied=$copiedFiles skipped=$skippedFiles extensionDirsUpdated=$syncedExtensionDirectories"
Write-Output "Source: $SourceProfile"
Write-Output "Target: $PortableData"
