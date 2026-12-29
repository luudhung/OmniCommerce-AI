# OmniCommerce AI

OmniCommerce AI is a Windows workspace for recording or transferring clips from your phone, editing video, preparing posts, and publishing to connected TikTok, Facebook, YouTube, and Shopee channels.

![OmniCommerce AI desktop Overview with phone pairing, incoming clips and publishing workspace](docs/screenshots/workspace-en.jpg)

## Install on Windows

1. Download and extract the repository with **Code → Download ZIP**, or clone it using Git.
2. On Windows 10 or 11 x64, run `setup.cmd` and wait for **Setup complete**. Setup downloads the dependencies and builds the desktop app. See the [installation guide](docs/INSTALL.md) for the .NET and WebView2 requirements.
3. Open `start.cmd`. Select **English** in the desktop language picker and separately on your phone.

## Your first video

1. On the PC, open **Settings → Profiles & channels** and connect the channels you want to use. In **Video Studio**, configure ChatGPT or Claude if you want AI to assemble clips. **Settings → AI** controls post copy separately and includes a template mode.
2. Put the phone and PC on the same Wi-Fi. Open **Overview** on the PC and scan its live QR code. On your phone, open **Send video** and select your footage.
3. Choose **Publish video** and select a source workflow. Combine clips into one edit, edit them separately, or send a finished video for post preparation. **Transfer only** copies originals to Windows Downloads.
4. For a phone-initiated AI edit, open **Preview video and approve post** when the draft is ready. Watch the video, pick a cover, check the title, caption and hashtags, and confirm all three approvals before publishing.

The [illustrated English user guide](docs/USER-GUIDE.md) walks through channel setup, phone uploads, the Studio editor, draft approval, scheduling, inbox, and two-way file transfer. Browse the [screenshot gallery](docs/screenshots/README.md) or read the [Vietnamese guide](docs/USER-GUIDE.vi.md).

## Development and project files

```powershell
.\setup.cmd
.\check.cmd -SmokeTest
.\build-desktop.cmd
```

The repo contains the Windows launcher, main app, phone companion, and integrated Video Studio. Use `start.cmd -Source` for browser-based development. See the [developer guide](docs/DEVELOPMENT.md), [contribution guide](CONTRIBUTING.md), and [security reporting instructions](SECURITY.md).

The app source is available to download and review. The project has yet to choose an application license. Third-party components retain their own notices. [Studio notices](studio/ma-nguon/app/giay-phep)
