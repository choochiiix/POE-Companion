param([switch] $Check, [string] $DependencyDirectory)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$dependency = if ($DependencyDirectory) { $DependencyDirectory } else { Join-Path $root 'node_modules' }
New-Item -ItemType Directory -Path $dependency -Force | Out-Null
$archive = Join-Path $dependency 'pob2.zip'
$pythonArchive = Join-Path $dependency 'pob2-python.zip'
$pythonFolder = Join-Path $dependency 'pob2-python'
$pobHash = '7C4A867FFB747EF972EFE83C98F7DAA610C6EDA8B85836D92D1B54623A02E1D8'
$pythonHash = '4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3'

function Get-PinnedArchive($url, $file, $hash) {
    if (-not (Test-Path -LiteralPath $file)) {
        if ($Check) { throw "Missing dependency: $file" }
        Invoke-WebRequest -Uri $url -OutFile $file
    }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $hash) {
        throw "Dependency SHA-256 mismatch: $file"
    }
    Write-Host "Verified $file"
}

Get-PinnedArchive 'https://codeload.github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/zip/3d6df1a6600976d50131baa5698e606f31e51db5' $archive $pobHash
Get-PinnedArchive 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' $pythonArchive $pythonHash
if (-not $Check) { Expand-Archive -LiteralPath $pythonArchive -DestinationPath $pythonFolder -Force }
& (Join-Path $pythonFolder 'python.exe') --version
if ($LASTEXITCODE -ne 0) { throw 'Unable to start the local Python runtime.' }
