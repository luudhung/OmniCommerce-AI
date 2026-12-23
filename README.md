# OmniCommerce AI

**One video. Every channel. One workspace.**

LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO is a Windows workspace for receiving videos from your phone, preparing content with AI, scheduling posts and working with customer chats alongside your videos.

No application account, activation, subscription tier or app-imposed video quota. Bring your own platform accounts and AI provider. The interface supports **English and Vietnamese**.

![English desktop workspace](docs/screenshots/workspace-en.jpg)

*Actual screenshots captured in English with an isolated Demo Studio profile and synthetic videos. No customer messages, account sessions or API keys are included. QR codes and example network addresses are illustrative.*

[Get started](#get-started) · [Walkthrough](#your-first-video) · [AI explained](#is-the-ai-local) · [Chat](#chat-in-your-workspace) · [Troubleshooting](#troubleshooting) · [Contributing](CONTRIBUTING.md)

## What you can do

| Area | Features |
| --- | --- |
| Receive | Desktop drag and drop; phone QR pairing; videos, photos and documents |
| Prepare | Titles, hooks, descriptions, hashtags, cover templates and filming scripts |
| Publish | TikTok, Facebook, YouTube and Shopee workflows; channel options and supported product links |
| Schedule | Review first, publish now, or queue posts with spacing and suggested times |
| Manage shops | Separate profiles, channels, shop details and local inbox data |
| Chat | Embedded Facebook, Zalo, Shopee and TikTok web interfaces inside the main Windows workspace |
| Keep notes | Local contacts, conversation notes, labels, reply templates, JSON backup and import |
| Choose AI | Template-only mode, local Ollama, or configured online providers |

Platform features depend on account permissions, regional availability and the platform's current interface. A free application does not remove third-party limits or AI service costs.

## Get started

### Requirements

- Windows 10 or 11, **x64**, with .NET Framework 4.7.2 or newer.
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) for the desktop workspace and chat. Many Windows PCs already have it.
- Internet for initial setup and online services; disk space for tools, FFmpeg and videos. Ollama models need additional space and memory.

### Download, set up, open

Use **Code → Download ZIP** and extract it, or run:

```powershell
git clone https://github.com/luudhung/OmniCommerce-AI.git
cd OmniCommerce-AI
```

1. Double-click **`setup.cmd`** once. It downloads tools, checks archive SHA-256 values, installs dependencies and builds the Windows launcher.
2. Wait for **Setup complete**, then double-click **`start.cmd`**.
3. Choose **English** or **Tiếng Việt** in the top bar. Your choice is remembered on that device.

The GitHub download contains source and assets. Node.js, FFmpeg and build tools are downloaded by setup, not bundled in Git. Keep the prepared project folder together.

If an installed Windows copy exists, `start.cmd` opens that copy to preserve its profiles and signed-in sessions. See [installation and update options](docs/INSTALL.md#running-and-updating) for running the downloaded source in the full desktop host.

**To quit:** click **Exit app** or the window's **X**. Both exit completely and stop background processes. Minimize keeps the app running. Finish or pause active work before exiting.

## Your first video

### 1. Create a shop profile

Choose **New profile**, enter your shop name, then open **Settings → Profiles & channels**. Add channels you own and complete their sign-in or authorization flow. Each profile has separate channels and shop details.

API-based connections, including YouTube, require approved OAuth application credentials in private configuration; no shared developer credentials are included in this public repository. See [private configuration](docs/INSTALL.md#private-configuration).

Provide accurate product details, prices and a tone of voice. AI should use your supplied information; review its output before publishing.

![English shop profiles and channel connections](docs/screenshots/profiles-channels-en.jpg)

### 2. Configure content preparation

In **Settings → AI writing**, choose a provider and save/test it. Choose **No AI (template content)** to try the workflow without credentials, **Ollama** for a model on your PC, or a configured online provider.

For your first run, set **After AI finishes writing → Wait for my approval**.

### 3. Add a video

Drop a video into Overview or choose **Choose from computer**. On your phone:

1. Connect your phone and PC to the same Wi-Fi.
2. Scan the QR code in Overview with your phone camera.
3. Open the link, choose a video and keep the page open until transfer completes.

Use **Choose from Files** for longer videos or documents. iOS may need time to prepare a video from Photos: select once and wait. If switching apps interrupts a transfer, return to resume; the original file must remain available.

<img src="docs/screenshots/mobile-upload-en.jpg" alt="English phone upload page" width="390">

The PC must stay on with the app running. Same-Wi-Fi transfers do not need router port forwarding. Remote transfer is a separate optional mode. Treat pairing links as temporary access links and rotate them when no longer needed.

### 4. Review the draft

Open **Video library**. Expand a video to review its title, description, hashtags, cover, selected channels and publishing options. Edit manually or rewrite individual fields with AI.

Content insights distinguish template content from actual AI analysis. Changing interface language does not translate or overwrite your posts, customer messages or notes.

![English video library with neutral content insights cards](docs/screenshots/video-library-en.jpg)

### 5. Publish or schedule

Choose channels, review visibility and product links, then **Publish now** or **Schedule**. Configure **Publishing schedule** and the action after content preparation to apply rules to future uploads.

Keep the PC and app running for local scheduled jobs. Upload-ahead scheduling works only where the platform and account support it; do not assume every queued post runs while the PC is off. Suggested times are estimates, not a guarantee of reach.

![English publishing schedule](docs/screenshots/schedule-en.jpg)

## Chat in your workspace

Choose **Inbox**, then Zalo, Facebook, Shopee or TikTok. The selected service appears inside the main content area; Video library, Publishing schedule and Settings remain accessible beside it. Returning to Inbox preserves the current chat session.

Facebook, Shopee and TikTok share the embedded channel profile used for browser-based video publishing. Sign in once in that profile. Sessions are isolated by channel and shop; an old Chrome session may need a one-time sign-in in the embedded profile. Zalo has its own shop session.

**This is an embedded multi-channel workspace, not a merged cross-platform message feed.** Each service displays its own conversations. The app does not download all platforms' chat histories into one list. Local conversation notes are not sent to customers automatically. Platform pages control their own language and sign-in requirements.

Export contacts, notes and templates in **Inbox → Settings & data**. To migrate from Inbox Local, import its `LocalData/inbox.json`. Choose merge or replace; a backup is created before import.

Native embedded chat requires the Windows launcher. Node-only browser mode has no native chat host.

## Is the AI local?

| Mode | Processing location | Notes |
| --- | --- | --- |
| Template content | Your PC | No language model is called; no AI credentials needed |
| Ollama at localhost | Your PC | Install Ollama and download a suitable model first; capabilities depend on model and hardware |
| ChatGPT via Codex / Claude via a desktop app | Provider's online service | A locally installed client still uses cloud models and requires provider connectivity / an account |
| Gemini, Claude API, Groq, OpenRouter and other configured APIs | Provider's online service | Your API keys, supported inputs, provider limits and charges apply |

**Automated browser task** means code is reading a page, filling fields or uploading a file. It does not mean local AI is running. AI assistance is a separate processing step.

Video frames, transcripts, notes or screenshots may be sent to your configured online provider when a feature uses them. Choose local processing if that does not suit your workflow. Provider free tiers and model availability may change; subscriptions and credits are not included.

## Data and accounts

| Run mode | App data | Videos |
| --- | --- | --- |
| Windows launcher | `%LOCALAPPDATA%\LuuDinhHungVideo\data` | `%USERPROFILE%\Videos\LuuDinhHungVideo` by default |
| `start.cmd -Source` | Project `data/` | Project `videos/` by default |

Change storage in Settings. `LDH_DATA_DIR`, `LDH_VIDEO_DIR` and `LDH_PORT` provide development overrides. Browser profiles contain signed-in sessions: keep them private. Back up data before replacing an installation.

- User AI keys and channel tokens are stored locally. Connected services receive the requests needed for the features you use.
- Put private OAuth app credentials in **`app/config.local.json`**, which overrides the public template and is ignored by Git. Keep secrets out of `app/config.json`.
- Feedback stays local unless a delivery destination is configured. Email webhooks and Telegram notifications use your own configuration.
- The former vendor's account, activation and payment services are not required.

## Troubleshooting

| Problem | Action |
| --- | --- |
| Missing Node, compiler, FFmpeg or modules | Run `setup.cmd`, wait for completion, then open `start.cmd` |
| Missing WebView2 | Install the official runtime linked above, then reopen the app |
| Source edits do not appear | `start.cmd` may open an installed copy; follow [update options](docs/INSTALL.md#running-and-updating) |
| Phone cannot connect | Use the same network and a fresh QR code. Keep the app open. Guest Wi-Fi / client isolation may block connections |
| Content is only a template | Configure/test AI; template mode does not analyze videos with a model |
| Platform asks for verification | Complete its sign-in or authorization manually in that channel profile |
| Inbox unavailable in a browser | Open the Windows launcher; Node-only mode has no native chat host |
| Scheduled post did not run | Check whether it needed this PC to stay on, then review its status and scheduling rules |
| Need to stop completely | Use **Exit app** or **X**, rather than only closing a browser tab |

## Development

```powershell
.\setup.cmd                 # Restore tools and dependencies; build the launcher
.\start.cmd                 # Windows app with native chat
.\start.cmd -Source         # Node with project data; no native chat host
.\check.cmd                 # Syntax, JSON and package consistency
.\check.cmd -SmokeTest      # Localization, shutdown, desktop bridge, inbox and media/HTTP tests
.\format.cmd -Check         # App source formatting
.\build-desktop.cmd         # Build into desktop/build/
```

Tests use temporary data and synthetic media. They do not publish posts or send messages.

```text
app/
  src/          Server features, AI, media and publishing
  web/          Desktop, phone and inbox UI, fonts and language resources
  scripts/      Source checks and isolated tests
desktop/        C# Windows launcher and WebView2 host
scripts/        Setup, start, build, check and format
docs/           Guides and screenshots
```

Runtime tools, archives, EXEs, personal data and videos are excluded from Git. See [installation](docs/INSTALL.md), [user guide](docs/USER-GUIDE.md), [development](docs/DEVELOPMENT.md) and [design](docs/DESIGN.md).

## Project status and licensing

This is a source-available project being prepared for open-source distribution. **An application license has not been selected yet; there is no application LICENSE file.** Public availability alone does not grant an open-source license.

Third-party packages, fonts and tools keep their own licenses. The interface uses locally supplied FZ Poppins fonts; the owner needs to confirm redistribution rights. Setup retains downloaded tool license/notice files where available. No rights to third-party platform brands or services are claimed.

[Open an issue](https://github.com/luudhung/OmniCommerce-AI/issues) with reproduction steps and a screenshot with private details removed. See [contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md).
