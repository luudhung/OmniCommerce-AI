param()
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path $PSScriptRoot -Parent
$source = Join-Path $root 'desktop'
$csc = Join-Path $root 'tooling\roslyn\csc.exe'
$icon = Join-Path $source 'resources\app.ico'
$webview = Join-Path $root 'tooling\webview2'
$config = Join-Path $source 'launcher\app.config'
$required = @($csc, $icon, "$webview\Microsoft.Web.WebView2.Core.dll", "$webview\Microsoft.Web.WebView2.WinForms.dll", $config)
foreach ($file in $required) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing build input: $file" }
}
$output = Join-Path $source 'build'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$common = @('/nologo', '/target:winexe', '/langversion:latest', '/nowarn:0649', '/utf8output', '/deterministic+', '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.IO.Compression.dll', '/reference:System.IO.Compression.FileSystem.dll', '/reference:System.Net.Http.dll', '/reference:System.Web.Extensions.dll')
$shared = @(Get-ChildItem -LiteralPath (Join-Path $source 'common') -Filter '*.cs' -File | Sort-Object Name | ForEach-Object { $_.FullName })
function Build-Project {
    param([string]$Name, [string]$Exe, [string[]]$Extra = @())
    $files = @(Get-ChildItem -LiteralPath (Join-Path $source $Name) -Filter '*.cs' -File | Sort-Object Name | ForEach-Object { $_.FullName })
    if ($files.Count -eq 0 -or $shared.Count -eq 0) { throw "Missing source for $Name" }
    & $csc @common @Extra "/out:$output\$Exe" @shared @files
    if ($LASTEXITCODE -ne 0) { throw "Build failed: $Name (exit $LASTEXITCODE)" }
}
Build-Project -Name 'launcher' -Exe 'LuuDinhHungVideo.exe' -Extra @("/reference:$webview\Microsoft.Web.WebView2.Core.dll", "/reference:$webview\Microsoft.Web.WebView2.WinForms.dll", "/resource:$icon,app.ico", "/win32icon:$icon")
Build-Project -Name 'uninstaller' -Exe 'Uninstall.exe'
Copy-Item -LiteralPath $config -Destination "$output\LuuDinhHungVideo.exe.config" -Force
Copy-Item -LiteralPath "$webview\Microsoft.Web.WebView2.Core.dll", "$webview\Microsoft.Web.WebView2.WinForms.dll", "$webview\WebView2Loader.dll" -Destination $output -Force
$studioSource = Join-Path $root 'studio\ma-csharp\LDH-he-thong'
$studioBin = Join-Path $root 'studio\ma-nguon\app\bin'
New-Item -ItemType Directory -Path $studioBin -Force | Out-Null
$studioFiles = @(Get-ChildItem -LiteralPath $studioSource -Filter '*.cs' -File)
$studioFiles += @(Get-ChildItem -LiteralPath (Join-Path $studioSource 'Properties') -Filter '*.cs' -File)
$studioPaths = @($studioFiles | ForEach-Object { $_.FullName })
& $csc @common '/unsafe+' '/reference:Microsoft.CSharp.dll' "/win32icon:$studioSource\app.ico" "/out:$studioBin\LDH-he-thong.exe" @studioPaths
if ($LASTEXITCODE -ne 0) { throw "Build failed: Studio Windows helper (exit $LASTEXITCODE)" }
Write-Output "Build OK: $output"
exit 0
