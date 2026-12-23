param([switch]$NoOpen, [switch]$Source)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$installedRoot = Join-Path $env:LOCALAPPDATA 'Programs\LuuDinhHungVideo'
$installedExe = Join-Path $installedRoot 'LuuDinhHungVideo.exe'
$installedData = Join-Path $env:LOCALAPPDATA 'LuuDinhHungVideo\data'
# Normal use opens the installed app, which owns the user's channel sessions.
# -Source and explicit environment overrides keep the development workflow available.
if (!$Source -and !$env:LDH_DATA_DIR -and !$env:LDH_VIDEO_DIR -and !$env:LDH_PORT -and (Test-Path -LiteralPath $installedExe)) {
    $port = 7799
    $settingsFile = Join-Path $installedData 'cai-dat.json'
    if (Test-Path -LiteralPath $settingsFile) {
        try {
            $settings = Get-Content -LiteralPath $settingsFile -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($settings.cong) { $port = [int]$settings.cong }
        } catch { }
    }
    $running = $null
    try { $running = Invoke-RestMethod "http://127.0.0.1:$port/api/ping" -TimeoutSec 2 } catch { }
    if ($running.ung_dung -eq 'luu-dinh-hung-video') {
        $runtime = $null
        try { $runtime = Invoke-RestMethod "http://127.0.0.1:$port/api/pc/runtime" -TimeoutSec 2 } catch { }
        if (!$runtime -or !$runtime.inbox -or !$runtime.native_chat -or !$runtime.data_dir) {
            Write-Host 'Ứng dụng đang chạy chưa nạp cập nhật Hộp thư.' -ForegroundColor Yellow
            Write-Host 'Nhấp chuột phải biểu tượng LUU DINH HUNG cạnh đồng hồ Windows > Thoát.'
            Write-Host 'Sau đó bấm lại start. Chỉ đóng tab Chrome sẽ không thoát ứng dụng.'
            exit 1
        }
        if ([IO.Path]::GetFullPath($runtime.data_dir).TrimEnd('\') -ne [IO.Path]::GetFullPath($installedData).TrimEnd('\')) {
            Write-Host 'Một phiên chạy từ mã nguồn đang dùng cổng của ứng dụng.' -ForegroundColor Yellow
            Write-Host 'Dừng phiên đó trước rồi mở lại start để dùng đúng hồ sơ đã đăng nhập.'
            exit 1
        }
    }
    $pendingRoot = Join-Path $installedRoot 'pending-update'
    $pendingExe = Join-Path $pendingRoot 'LuuDinhHungVideo.exe'
    if ((Test-Path -LiteralPath $pendingExe) -and ((Get-FileHash -LiteralPath $pendingExe).Hash -ne (Get-FileHash -LiteralPath $installedExe).Hash)) {
        $owner = @(Get-Process -Name 'LuuDinhHungVideo' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $installedExe })
        if ($owner.Count) {
            Write-Host 'Thoát hẳn ứng dụng ở khay hệ thống rồi bấm lại start để nạp chat tích hợp.' -ForegroundColor Yellow
            exit 1
        }
        foreach ($name in @('LuuDinhHungVideo.exe', 'LuuDinhHungVideo.exe.config', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll')) {
            $inputFile = Join-Path $pendingRoot $name
            if (!(Test-Path -LiteralPath $inputFile -PathType Leaf)) { throw "Missing update file: $name" }
        }
        foreach ($name in @('LuuDinhHungVideo.exe', 'LuuDinhHungVideo.exe.config', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll')) {
            Copy-Item -LiteralPath (Join-Path $pendingRoot $name) -Destination (Join-Path $installedRoot $name) -Force
        }
    }
    $windowStyle = if ($NoOpen) { 'Hidden' } else { 'Normal' }
    $launch = @{ FilePath = $installedExe; WorkingDirectory = $installedRoot; WindowStyle = $windowStyle }
    if ($NoOpen) { $launch.ArgumentList = '--no-open' }
    Start-Process @launch
    exit 0
}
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
