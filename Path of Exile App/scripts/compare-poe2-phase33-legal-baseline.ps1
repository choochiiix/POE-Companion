param([string]$Revision = 'HEAD')

$ErrorActionPreference = 'Stop'
$app = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$root = (Resolve-Path (Join-Path $app '..')).Path
$modules = (Resolve-Path (Join-Path $app 'node_modules')).Path
$temporary = Join-Path $modules ('phase33-baseline-' + [guid]::NewGuid().ToString('N'))
$python = Join-Path $modules 'pob2-python/python.exe'
New-Item -ItemType Directory -Path $temporary | Out-Null
try {
  $archive = Join-Path $temporary 'baseline.tar'
  & git -C $root archive --format=tar "--output=$archive" $Revision -- 'Path of Exile App/calculation-engine' 'Path of Exile App/renderer/src' 'Path of Exile App/renderer/public/poe2' 'Path of Exile App/package.json'
  if ($LASTEXITCODE -ne 0) { throw 'Git archive failed' }
  & $python -c "import tarfile,pathlib,sys; p=pathlib.Path(sys.argv[1]).resolve(); t=tarfile.open(p/'baseline.tar'); assert all((p/m.name).resolve().is_relative_to(p) and (m.isfile() or m.isdir()) for m in t); t.extractall(p)" $temporary
  if ($LASTEXITCODE -ne 0) { throw 'Archive extraction failed' }
  $baselineApp = Join-Path $temporary 'Path of Exile App'
  $baselineScripts = Join-Path $baselineApp 'scripts'
  New-Item -ItemType Directory -Path $baselineScripts | Out-Null
  $harness = Join-Path $PSScriptRoot 'report-poe2-phase33-legal-coverage.mjs'
  $baselineHarness = Join-Path $baselineScripts 'report-poe2-phase33-legal-coverage.mjs'
  Copy-Item -LiteralPath $harness -Destination $baselineHarness
  $loader = Join-Path $temporary 'loader.mjs'
  @'
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.ts') && url.includes('/phase33-baseline-')) {
      return { format: 'module', source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8')), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
'@ | Set-Content -LiteralPath $loader -Encoding utf8
  $loaderUrl = ([System.Uri]::new($loader)).AbsoluteUri
  $baselineJson = & node --import $loaderUrl --experimental-strip-types $baselineHarness
  if ($LASTEXITCODE -ne 0) { throw 'Baseline sweep failed' }
  $currentJson = & node --experimental-strip-types $harness
  if ($LASTEXITCODE -ne 0) { throw 'Current sweep failed' }
  $baseline = ($baselineJson | ConvertFrom-Json).sweep
  $current = ($currentJson | ConvertFrom-Json).sweep
  [pscustomobject]@{
    Revision = (& git -C $root rev-parse $Revision)
    HarnessSha256 = (Get-FileHash -LiteralPath $harness).Hash
    Baseline = @{ Sets = $baseline.sets; Rows = $baseline.rows; Hit = $baseline.hit; Dps = $baseline.dps }
    Current = @{ Sets = $current.sets; Rows = $current.rows; Hit = $current.hit; Dps = $current.dps }
  } | ConvertTo-Json -Depth 8
} finally {
  $resolved = (Resolve-Path -LiteralPath $temporary).Path
  if ((Split-Path $resolved -Parent) -ne $modules -or (Split-Path $resolved -Leaf) -notmatch '^phase33-baseline-[0-9a-f]{32}$') {
    throw 'Unexpected temporary cleanup path'
  }
  Remove-Item -LiteralPath $resolved -Recurse -Force
}
