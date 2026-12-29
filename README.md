# OmniCommerce AI

OmniCommerce AI is a Windows workspace for recording or transferring clips from your phone, editing video, preparing posts, and publishing to connected TikTok, Facebook, YouTube, and Shopee channels.

[Desktop screenshots](#desktop) · [Mobile screenshots](#mobile)

## Install on Windows

1. Download and extract the repository with **Code → Download ZIP**, or clone it using Git.
2. On Windows 10 or 11 x64, run `setup.cmd` and wait for **Setup complete**. Setup downloads the dependencies and builds the desktop app. See the [installation guide](docs/INSTALL.md) for the .NET and WebView2 requirements.
3. Open `start.cmd`. Select **English** in the desktop language picker and separately on your phone.

## Your first video

1. On the PC, open **Settings → Profiles & channels** and connect the channels you want to use. In **Video Studio**, configure ChatGPT or Claude if you want AI to assemble clips. **Settings → AI** controls post copy separately and includes a template mode.
2. Put the phone and PC on the same Wi-Fi. Open **Overview** on the PC and scan its live QR code. On your phone, open **Send video** and select your footage.
3. Choose **Publish video** and select a source workflow. Combine clips into one edit, edit them separately, or send a finished video for post preparation. **Transfer only** copies originals to Windows Downloads.
4. For a phone-initiated AI edit, open **Preview video and approve post** when the draft is ready. Watch the video, pick a cover, check the title, caption and hashtags, and confirm all three approvals before publishing.

The [illustrated English user guide](docs/USER-GUIDE.md) walks through channel setup, phone uploads, the Studio editor, draft approval, scheduling, inbox, and two-way file transfer. A [Vietnamese guide](docs/USER-GUIDE.vi.md) is also available.

## Screenshots

The screenshots use the Trail Goods demo workspace. Scan the live QR code in your own app to pair a phone.

### Desktop

![Desktop Overview with computer upload and phone pairing controls](docs/screenshots/workspace-en.jpg)

*Overview. Add a video from your PC or pair a phone over Wi-Fi to send footage.*

![Profiles and channels settings for the Trail Goods demo shop](docs/screenshots/profiles-channels-en.jpg)

*Profiles & channels. Create a shop profile and connect the publishing accounts for that shop.*

![Video Studio project screen and automatic editing provider selector](docs/screenshots/video-studio-en.jpg)

*Video Studio. Start a project or select ChatGPT or Claude as your automatic editing provider.*

![Video library with the Trail Bottle demo draft and post copy](docs/screenshots/video-library-en.jpg)

*Video library. Open a draft to review its title, caption, cover, and publishing options.*

![Publishing schedule with posting windows and upcoming jobs](docs/screenshots/schedule-en.jpg)

*Publishing schedule. Set posting windows and check which videos are queued.*

### Mobile

![Send video screen on a paired phone](docs/screenshots/mobile-upload-en.jpg)

*Send video. Pick footage from your phone, record a clip, or browse files.*

![Upload workflow dialog showing the source clip workflow and channel options](docs/screenshots/mobile-workflow-en.jpg)

*Upload workflow. Choose whether to combine source clips, edit them individually, or prepare a post from a finished video.*

![Transfer only option for saving originals to Windows Downloads](docs/screenshots/mobile-transfer-en.jpg)

*Transfer only. Send original photos, videos, or documents to the PC's Downloads folder.*

![Phone draft review with the video preview and post details](docs/screenshots/mobile-review-en.jpg)

*Post review. Play the draft video and check the title and caption before approval.*

![Phone approval screen with video, cover, and caption confirmations](docs/screenshots/mobile-approval-en.jpg)

*Approve and publish. Confirm the video, chosen cover, and post copy before sending the draft to the publishing queue.*

![Received files screen with a demo cover sent by the PC](docs/screenshots/mobile-received-en.jpg)

*Received files. Preview and download original photos or videos sent from your PC.*

## Development and project files

```powershell
.\setup.cmd
.\check.cmd -SmokeTest
.\build-desktop.cmd
```

The repo contains the Windows launcher, main app, phone companion, and integrated Video Studio. Use `start.cmd -Source` for browser-based development. See the [developer guide](docs/DEVELOPMENT.md), [contribution guide](CONTRIBUTING.md), and [security reporting instructions](SECURITY.md).

The app source is available to download and review. The project has yet to choose an application license. Third-party components retain their own notices. [Studio notices](studio/ma-nguon/app/giay-phep)
