# Developer-only source staging. The application never runs this script.
$ErrorActionPreference = 'Stop'
$revision = '5fd57bd592f1d08a9768e3283aa14ba7fbc71511'
$expected = '978838924C7281C3F21A6F06C5241F044D55DE7F0BF6E0DB346EC12C7E988788'
$cache = Join-Path (Split-Path -Parent $PSScriptRoot) '.validation'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$archive = Join-Path $cache 'poe2-pinned.zip'
$target = Join-Path $cache 'poe2-pinned'
if (!(Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest -Uri "https://codeload.github.com/repoe-fork/poe2/zip/$revision" -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $expected) {
    throw 'RePoE archive digest mismatch. Check the revision and archive before extracting.'
}
if (!(Test-Path -LiteralPath $target)) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($archive, $target)
}
$source = Join-Path $target "poe2-$revision"
if ((Get-Content -LiteralPath (Join-Path $source 'version.txt') -Raw).Trim() -ne '1.0.0.2.8') {
    throw 'Unexpected RePoE game version.'
}
Write-Output (Join-Path $source 'data')
