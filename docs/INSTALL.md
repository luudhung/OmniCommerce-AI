# Installation and updates

## First-time setup

1. Download the repository with **Code → Download ZIP** and extract it. Do not run files from inside the ZIP.
2. Use Windows 10 / 11 x64 with .NET Framework 4.7.2 or newer. This setup does not support Windows on ARM or 32-bit Windows.
3. Install [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if missing. The SDK downloaded by setup does not replace the system runtime.
4. Double-click `setup.cmd`, or run it in PowerShell from the project folder. Internet is required. Setup keeps the app tools inside the project and does not change the system PATH. The rendering browser may be cached in your user profile.
5. Wait for **Setup complete**, then open `start.cmd`.
6. Select **English** or **Tiếng Việt** in the top bar. Phone pages have their own picker. App views on the same device and origin share the saved language.

Template mode needs no AI key. Connect your own platform accounts before publishing or chatting. Complete authorization, verification and CAPTCHA steps yourself.

## Downloaded components

Versions and SHA-256 values are pinned in [`scripts/setup.ps1`](../scripts/setup.ps1).

| Component | Version | Distribution | Destination |
| --- | --- | --- | --- |
| Node.js x64, with npm | 24.24.0 | [Node.js](https://nodejs.org/dist/v24.24.0/) | `node/` |
| Roslyn toolset | 4.14.0 | [NuGet](https://www.nuget.org/packages/Microsoft.Net.Compilers.Toolset/4.14.0) | `tooling/roslyn/` |
| WebView2 SDK | 1.0.3537.50 | [NuGet](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3537.50) | `tooling/webview2/` |
| FFmpeg / FFprobe essentials | 9.1 | [Gyan builds](https://www.gyan.dev/ffmpeg/builds/) | `app/tools/ffmpeg/` |
| Prettier | 3.4.2 | npm | `tooling/prettier/package/` |
| App and Studio dependencies | Lock files | npm, using `npm ci` | `app/node_modules/` and `studio/ma-nguon/app/node_modules/` |
| HyperFrames | 0.10.11 | npm | `studio/ma-nguon/tools/node/node_modules/` |
| Studio FFmpeg / FFprobe | Same build as the main app | Copied during setup | `studio/ma-nguon/tools/ffmpeg/bin/` |

Archives are cached in `tooling/downloads/` and verified before extraction. Existing tools are reused; setup does not upgrade tools already present. On a checksum failure, move the named archive aside and rerun setup. Do not bypass verification. npm verifies package integrity from the lock file.

For an offline PC, complete setup on a connected Windows x64 PC and copy the entire prepared folder, including third-party notices. Online services still need Internet. Download Ollama models separately if using local AI.

## Running and updating

| Method | Behavior |
| --- | --- |
| `start.cmd` | Launches the integrated Windows build from this project |
| `start.cmd -NoOpen` | Starts without immediately showing the app |
| `start.cmd -Source` | Starts Node with project data; no native embedded chat |
| `build-desktop.cmd` | Builds the Windows app and the Studio file-picker helper |

Each project folder has its own `data/` and `videos/` directories by default. Integrated Studio projects and learned preferences are also local to the project folder. Keep the entire project tree together and back up these folders before moving or updating. The integrated edition uses port 7899 by default.

For isolated desktop development, use separate paths:

```powershell
$env:LDH_DATA_DIR = Join-Path $PWD 'data-dev'
$env:LDH_VIDEO_DIR = Join-Path $PWD 'videos-dev'
$env:LDH_PORT = '17899'
& .\desktop\build\LuuDinhHungVideo.exe
```

These variables affect the current shell and its child processes. Keep custom data directories out of Git.

## Private configuration

`app/config.json` is public. If operating your own OAuth apps, create `app/config.local.json` with the necessary overrides:

```json
{
  "google": { "client_id": "YOUR_CLIENT_ID", "client_secret": "YOUR_CLIENT_SECRET" },
  "facebook": { "app_id": "YOUR_APP_ID", "app_secret": "YOUR_APP_SECRET" }
}
```

The local file is ignored by Git. Platform permissions and redirect URLs must be approved for your app; adding IDs does not grant permissions. Enter user AI keys in Settings. Never distribute prepared folders containing private credentials, browser profiles or personal data.

## Verification

```powershell
.\check.cmd -SmokeTest
.\format.cmd -Check
```

Tests cover localization, shutdown, the desktop bridge, inbox storage, phone pairing and synthetic media uploads. They use temporary data and do not connect real accounts or publish posts. They do not certify every third-party platform page.

For phone pairing, use the current QR code and the same Wi-Fi. Router port forwarding is not needed for same-network transfer. Work or guest networks may block device-to-device connections.

## Studio renderer and phone transfer

The first HyperFrames render uses Chrome. Use the following command to resolve or install the rendering browser manually if setup could not prepare it.

```powershell
.\node\node.exe .\studio\ma-nguon\tools\node\node_modules\hyperframes\bin\hyperframes.mjs browser ensure
```

Use the QR code to pair the phone, and keep the PC app open while sending, rendering, reviewing or downloading a file. Windows **Downloads** receives originals in phone-to-PC transfer-only mode. PC-to-phone transfer appears in **Received files** and can be downloaded as the original. The OS share or save menu handles gallery import on supported phones.
