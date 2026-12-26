param([switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
if (![Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {
    throw 'This setup currently supports Windows x64. See docs/INSTALL.md.'
}
$root = Split-Path $PSScriptRoot -Parent
$cache = Join-Path $root 'tooling\downloads'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Get-Sha256([string]$File) {
    $hash = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($File)
    try { return [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-', '') }
    finally { $stream.Dispose(); $hash.Dispose() }
}
function Get-Archive {
    param([string]$Name, [string]$Url, [string]$Sha256)
    $archive = Join-Path $cache "$Name.zip"
    if (!(Test-Path -LiteralPath $archive)) {
        Write-Host "Downloading $Name..."
        $partial = "$archive.part"
        Invoke-WebRequest -Uri $Url -OutFile $partial -UseBasicParsing
        if ((Get-Sha256 $partial) -ne $Sha256) {
            throw "Checksum mismatch for $Name. The download was not installed."
        }
        Move-Item -LiteralPath $partial -Destination $archive -Force
    }
    if ((Get-Sha256 $archive) -ne $Sha256) {
        throw "Checksum mismatch for $Name. Move $archive aside and retry; do not run its contents."
    }
    $extracted = Join-Path $cache $Name
    if (!(Test-Path -LiteralPath (Join-Path $extracted '.complete'))) {
        $unpack = "$extracted-" + [guid]::NewGuid().ToString('N')
        [IO.Compression.ZipFile]::ExtractToDirectory($archive, $unpack)
        New-Item -ItemType Directory -Path $extracted -Force | Out-Null
        Get-ChildItem -LiteralPath $unpack -Force | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination $extracted -Recurse -Force
        }
        [IO.Directory]::Delete($unpack, $true)
        New-Item -ItemType File -Path (Join-Path $extracted '.complete') -Force | Out-Null
    }
    return $extracted
}
if (!(Test-Path -LiteralPath (Join-Path $root 'node\npm.cmd')) -or !(Test-Path -LiteralPath (Join-Path $root 'node\node.exe'))) {
    $package = Get-Archive 'node-24.24.0' 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip' '97CDE0E6F2BFC44422CDB37EA507CA06F257B8BD70852EE532D44684E46561FC'
    $destination = Join-Path $root 'node'
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    Get-ChildItem -LiteralPath (Join-Path $package 'node-v24.24.0-win-x64') -Force | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $destination -Recurse -Force
    }
}
if (!(Test-Path -LiteralPath (Join-Path $root 'tooling\roslyn\csc.exe'))) {
    $package = Get-Archive 'roslyn-4.14.0' 'https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.14.0/microsoft.net.compilers.toolset.4.14.0.nupkg' '941A9CF3EA618D88D01A3DD6B1A45A06BCF07716A9F81CE4031CAA3EDD24A845'
    $destination = Join-Path $root 'tooling\roslyn'
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    Get-ChildItem -LiteralPath (Join-Path $package 'tasks\net472') -Force | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $destination -Recurse -Force
    }
    Get-ChildItem -LiteralPath $package -File | Where-Object { $_.Name -match 'license|notice' } | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $root 'tooling\roslyn') -Force
    }
}
if (@('WebView2Loader.dll', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll').Where({ !(Test-Path -LiteralPath (Join-Path $root "tooling\webview2\$_")) }).Count) {
    $package = Get-Archive 'webview2-1.0.3537.50' 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg' '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA'
    $destination = Join-Path $root 'tooling\webview2'
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    foreach ($name in @('Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll')) {
        Copy-Item -LiteralPath (Join-Path $package "lib\net462\$name") -Destination $destination -Force
    }
    Copy-Item -LiteralPath (Join-Path $package 'build\native\x64\WebView2Loader.dll') -Destination $destination -Force
    Get-ChildItem -LiteralPath $package -File | Where-Object { $_.Name -match 'license|notice' } | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $destination -Force
    }
}
if (!(Test-Path -LiteralPath (Join-Path $root 'app\tools\ffmpeg\ffmpeg.exe')) -or !(Test-Path -LiteralPath (Join-Path $root 'app\tools\ffmpeg\ffprobe.exe'))) {
    $package = Get-Archive 'ffmpeg-9.1' 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip' 'B9BBBB3ACECE000CBEEC994F856649354E52C773807841E78908374B24D658FD'
    $folder = Join-Path $package 'ffmpeg-9.1-essentials_build'
    $destination = Join-Path $root 'app\tools\ffmpeg'
    New-Item -ItemType Directory -Path $destination -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $folder 'bin\ffmpeg.exe'), (Join-Path $folder 'bin\ffprobe.exe') -Destination $destination -Force
    Get-ChildItem -LiteralPath $folder -File | Where-Object { $_.Name -match 'license|readme' } | ForEach-Object {
        Copy-Item -LiteralPath $_.FullName -Destination $destination -Force
    }
}
$studioTools = Join-Path $root 'studio\ma-nguon\tools'
$studioFFmpeg = Join-Path $studioTools 'ffmpeg\bin'
New-Item -ItemType Directory -Path $studioFFmpeg -Force | Out-Null
foreach ($tool in @('ffmpeg.exe', 'ffprobe.exe')) {
    Copy-Item -LiteralPath (Join-Path $root "app\tools\ffmpeg\$tool") -Destination $studioFFmpeg -Force
}
$previousPath = $env:PATH
try {
    $env:PATH = (Join-Path $root 'node') + ';' + $env:PATH
    $npm = Join-Path $root 'node\npm.cmd'
    & $npm ci --prefix (Join-Path $root 'app') --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed. Check your network and app/package-lock.json.' }
    foreach ($project in @('studio\ma-nguon\app', 'studio\ma-nguon\tools\node')) {
        & $npm ci --prefix (Join-Path $root $project) --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed for $project." }
    }
    $renderer = Join-Path $studioTools 'node\node_modules\hyperframes\bin\hyperframes.mjs'
    & (Join-Path $root 'node\node.exe') $renderer browser ensure
    if ($LASTEXITCODE -ne 0) {
        Write-Warning 'Could not prepare the Studio rendering browser. See docs/INSTALL.md.'
    }
    if (!(Test-Path -LiteralPath (Join-Path $root 'tooling\prettier\package\bin\prettier.cjs'))) {
        $destination = Join-Path $root 'tooling\prettier'
        & $npm install --prefix $destination --no-save --package-lock=false --no-audit --no-fund prettier@3.4.2
        if ($LASTEXITCODE -ne 0) { throw 'Could not install Prettier.' }
        New-Item -ItemType Directory -Path (Join-Path $destination 'package') -Force | Out-Null
        Get-ChildItem -LiteralPath (Join-Path $destination 'node_modules\prettier') -Force | ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $destination 'package') -Recurse -Force
        }
    }
} finally { $env:PATH = $previousPath }
if (!$SkipBuild) {
    # Invoke in a child shell because build.ps1 intentionally uses exit.
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'build.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed. See docs/INSTALL.md.' }
}
Write-Host 'Setup complete. Run start.cmd. For chat, install Microsoft Edge WebView2 Runtime if Windows does not already have it.' -ForegroundColor Green
