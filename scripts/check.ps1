param([switch]$SmokeTest)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$scripts = @()
$scripts += @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.ps1' -File | ForEach-Object { $_.FullName })
foreach ($file in $scripts) {
    $tokens = $null
    $errors = $null
    [System.Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$errors) | Out-Null
    if ($errors.Count) { throw "PowerShell syntax error in ${file}: $errors" }
}
& "$root\node\node.exe" "$root\app\scripts\check-source.mjs"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if ($SmokeTest) {
    & "$root\node\node.exe" "$root\app\scripts\i18n-test.mjs"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & "$root\node\node.exe" "$root\app\scripts\shutdown-test.mjs"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & "$root\node\node.exe" "$root\app\scripts\desktop-browser-test.mjs"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & "$root\node\node.exe" "$root\app\scripts\inbox-test.mjs"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & "$root\node\node.exe" "$root\app\scripts\smoke-test.mjs"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Write-Output 'Source checks OK'
exit 0
