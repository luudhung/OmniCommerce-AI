param([switch]$Check)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$mode = '--write'
if ($Check) { $mode = '--check' }
Push-Location -LiteralPath (Join-Path $root 'app')
try {
    & "$root\node\node.exe" "$root\tooling\prettier\package\bin\prettier.cjs" $mode .
    $result = $LASTEXITCODE
} finally { Pop-Location }
exit $result
