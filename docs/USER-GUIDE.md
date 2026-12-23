# User guide

Start with [installation](INSTALL.md) and the illustrated [first-video walkthrough](../README.md#your-first-video). A [Vietnamese guide](USER-GUIDE.vi.md) is also available.

## Workspace and language

Open `start.cmd` for the Windows app. Choose English or Tiếng Việt from the top-bar language picker; the selection is saved on that device. The main workspace, phone companion, inbox interface and Windows tray follow this choice. Platform chat pages retain their own language settings.

The sidebar opens Overview, Video library, Publishing schedule, Scripts, Channel insights, Inbox and Settings. Choose a shop in the top bar. Each shop has separate channels, shop details and local inbox data.

## Connect channels

Use Settings → Profiles & channels. Add accounts you own, then sign in or authorize access through the platform. There is no separate application sign-in or paid plan. Verification and account permissions remain the platform's responsibility.

Facebook, Shopee and TikTok use the same embedded profile for chat and browser-based publishing. A previous Chrome login is separate; the first embedded connection may need sign-in again. Google sign-in is restricted in embedded WebView2: use the supported YouTube API authorization connection rather than trying to work around that restriction.

## Receive and review files

Drop videos into Overview or choose them from your computer. For a phone, scan the current QR code and use the same Wi-Fi. Keep the PC and app running, and keep the transfer page open. Choose Files for longer videos, images or documents. Transfer-only mode saves files without publishing or calling AI.

On iOS, selecting a video from Photos may involve downloading the original from iCloud and preparing it for transfer. Select once and wait. Return to the page after an interruption; if asked, select the same source file to resume.

Review content in Video library. Edit the title, hook, description, hashtags, cover, channels and per-video options. Interface translation does not translate your content. Template mode is labeled explicitly and does not call a language model.

## AI and automated browser tasks

Configure AI in Settings. Ollama at a localhost address runs a downloaded model on your PC. ChatGPT through Codex, Claude through an installed client, and API providers use the provider's online models. A local client is not a local model. Provider limits and charges apply separately.

Automated browser task describes code reading pages, entering content or uploading. AI assistance is labeled separately when an AI model helps with a step. Online AI features may send video frames, transcripts, notes or screenshots to the configured provider. Review your configuration and outputs.

Scripts helps prepare filming ideas. Channel insights displays collected metrics and suggestions; estimates are labeled when channel data is insufficient.

## Publish and schedule

For a first run, use Wait for my approval. Choose channels and visibility, review the draft, then publish or schedule. Some platforms support product pins or shopping links, subject to their account requirements.

Set default scheduling rules in Publishing schedule. Keep the PC and app on for local jobs. Platform-side scheduling works only for supported flows after upload completes; it is different from a local queued job. Check the status of each channel rather than assuming the PC can be turned off.

## Inbox and local notes

Select Inbox and a platform. Live chat occupies the content area while the main navigation stays accessible. You can switch to videos or settings and return without opening a separate Inbox application or external chat browser.

Each platform displays its own conversation list. Histories are not merged into a cross-platform feed. Send messages and attachments using the platform's embedded interface.

Saved notes, Contacts and Reply templates are local tools. Saving a note or reply record does not send it to a customer. Use the channel interface for real messages.

Use Inbox → Settings & data to export JSON, export contacts as CSV, or import a backup. To migrate Inbox Local, select its `LocalData/inbox.json`. Merge keeps existing records; replace makes a backup before changing the current data. The integrated storage is `data/inbox/<shop-id>.json`, with a previous-save `.json.bak` and import backups under `data/inbox/backups/`.

Live embedded chat is available only in the Windows host. `start.cmd -Source` starts Node without that host.

## Notifications, storage and exit

Configure your own Telegram bot or email webhook for publishing notifications. Feedback stays local if no delivery destination is configured.

The Windows app normally stores data in `%LOCALAPPDATA%\LuuDinhHungVideo\data` and videos in `%USERPROFILE%\Videos\LuuDinhHungVideo`. Source-only runs use project folders by default. Keep keys, tokens, browser sessions and backups private.

Click Exit app or the window X to quit completely. Active transfers and publishing work stop. Minimize keeps the app running. You do not need Task Manager for normal shutdown.
