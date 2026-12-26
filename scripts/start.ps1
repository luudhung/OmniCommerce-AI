param([switch]$NoOpen, [switch]$Source)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
# This checkout always launches its own integrated build.
if (!$Source -and !$env:LDH_DATA_DIR -and !$env:LDH_VIDEO_DIR -and !$env:LDH_PORT) {
    if (!(Test-Path -LiteralPath (Join-Path $root 'tooling\roslyn\csc.exe'))) { throw 'First run: double-click setup.cmd. See docs/INSTALL.md.' }
    $sourceExe = Join-Path $root 'desktop\build\LuuDinhHungVideo.exe'
    if (!(Test-Path -LiteralPath $sourceExe)) {
        & (Join-Path $PSScriptRoot 'build.ps1')
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    $launch = @{ FilePath = $sourceExe; WorkingDirectory = $root; WindowStyle = 'Normal' }
    if ($NoOpen) { $launch.ArgumentList = '--no-open'; $launch.WindowStyle = 'Hidden' }
    Start-Process @launch
    exit 0
}
$node = Join-Path $root 'node\node.exe'
$app = Join-Path $root 'app'
if (!(Test-Path -LiteralPath $node)) { throw 'Missing node/node.exe. Run setup.cmd first; see docs/INSTALL.md.' }
if (!(Test-Path -LiteralPath (Join-Path $app 'node_modules\qrcode'))) { throw 'Run npm ci inside app to restore dependencies.' }
$data = if ($env:LDH_DATA_DIR) { $env:LDH_DATA_DIR } else { Join-Path $root 'data' }
$videos = if ($env:LDH_VIDEO_DIR) { $env:LDH_VIDEO_DIR } else { Join-Path $root 'videos' }
New-Item -ItemType Directory -Path $data -Force | Out-Null
$previousData = $env:LDH_DATA_DIR
$previousVideos = $env:LDH_VIDEO_DIR
try {
    $env:LDH_DATA_DIR = $data
    $env:LDH_VIDEO_DIR = $videos
    Push-Location -LiteralPath $app
    try {
        $nodeArgs = @('server.mjs')
        if ($NoOpen) { $nodeArgs += '--no-open' }
        & $node @nodeArgs
        $result = $LASTEXITCODE
    } finally { Pop-Location }
} finally {
    $env:LDH_DATA_DIR = $previousData
    $env:LDH_VIDEO_DIR = $previousVideos
}
exit $result
