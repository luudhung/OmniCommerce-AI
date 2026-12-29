# OmniCommerce AI user guide

[Install and update](INSTALL.md) · [Tiếng Việt](USER-GUIDE.vi.md)

## 1. Install and open the Windows app

1. Use Windows 10 or 11 x64 with .NET Framework 4.7.2 or later. Install the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if Windows does not already have it.
2. On GitHub, select **Code → Download ZIP**. Extract the entire archive into a folder you can write to, such as `C:\Apps\OmniCommerce-AI`. You can also clone the repository.
3. Open `setup.cmd` with an internet connection. Wait for **Setup complete**. This installs the project dependencies and builds the Windows launcher.
4. Open `start.cmd`. Select **English** in the top bar. The phone companion and Video Studio have language selectors of their own.

The app runs on the PC. Keep it open during transfers, editing, previews, downloads, and local publishing jobs. Minimize it to keep it running. Closing the app stops active work.

![Desktop Overview showing the phone pairing panel, video upload area, and channels](screenshots/workspace-en.jpg)

## 2. Create a shop profile and connect accounts

1. On the PC, open **Settings → Profiles & channels**. Create or select a shop profile. Use one profile per shop or brand so each has its own channel list and defaults.
2. Add the platforms you publish to. Choose **Connect** for each channel and complete the platform's sign-in and authorization in the Windows app or its supported connection flow.
3. Return to the channel list and check the signed-in account or page. Facebook Pages, platform-side scheduling, cover uploads, visibility, and shopping tools depend on the channel and its permissions.
4. Select the profile in the desktop top bar. Check the same profile before each phone upload, especially if you manage multiple shops.

Facebook, Shopee, and TikTok can share a per-channel session between embedded inbox and browser-based publishing. A regular Chrome session is separate. Use the YouTube authorization flow for Google sign-in. Complete any platform verification yourself.

![Profiles and channels settings for a demo shop with disconnected accounts](screenshots/profiles-channels-en.jpg)

## 3. Configure editing AI and post AI

| Task | Where to configure it | What to select |
| --- | --- | --- |
| Arrange source footage and export an MP4 | **Video Studio → Auto-edit provider**, then the Studio's **Settings → AI connections** | Use ChatGPT through a signed-in Codex CLI or an OpenAI API key. Use Claude through a signed-in Claude Code CLI or an Anthropic API key. |
| Draft copy for a post | Main app **Settings → AI** | Select a provider and test the connection. Use template mode for an initial run without a language-model call. You can edit the sample copy by hand. |

Online providers use the account or key you supply and may receive selected video frames, transcripts and notes. Provider limits and charges apply. The main app also supports Ollama for local post assistance when the selected model is installed.

To help Studio pick relevant shots, record a clear wide shot, then close-ups of features you mention. In your edit brief, describe which shot belongs with which line. Studio uses sampled frames and can use speech transcripts when transcription tools are available.

![Video Studio tab with the automatic editing provider and the editor's project controls](screenshots/video-studio-en.jpg)

### Edit on the PC

1. Open **Video Studio → New project**. Import footage in **Media** and add clips to the timeline.
2. Select a clip to adjust it. Position the playhead and use **Split** to make a cut. Preview the timeline before exporting.
3. Select **Export video** and choose the destination and output settings. MP4 with H.264 at 30 fps is a practical starting point. Upload the finished file from **Overview** to prepare a post.

For product videos about bicycles, the Studio's [bicycle handbook](../studio/ma-nguon/app/so-tay/xe-dap-nhan-dien-va-dung.md) explains how it distinguishes features such as the front fork, rear shock, drivetrain and brakes. The Studio can retain editing preferences by shop on the PC.

## 4. Pair your phone and send clips

1. Put the phone and the PC on the same Wi-Fi. In PC **Overview**, use the **Same Wi-Fi** pairing option.
2. Open the phone camera, scan the live QR code, and open the link. Set the phone page to **English**. The guide masks the QR code in its screenshots.
3. Open **Send video** on the phone. Use the video picker, **Record video**, or **Files**. If iOS needs to prepare an iCloud video, wait for the original to download. Keep the page open until the transfer finishes.
4. In the upload dialog, choose **Publish video**, the shop, the source workflow, and any connected channels you want.

| Source workflow | Result |
| --- | --- |
| **Combine into one video with AI** | Studio assembles your source clips into one MP4 and prepares one draft for review. |
| **Edit each video separately with AI** | Studio creates an edit and a review draft for each source clip. |
| **Already edited · prepare post directly** | The app uses your finished video and prepares its cover and post copy. Choose **Wait for my approval** for your first run. |
| **Transfer only** | The PC saves original files to Windows Downloads. This mode accepts photos, videos, and documents up to 2 GB each. |

5. For an AI edit, select **Send for AI editing**. Check **Recent videos** for progress. You can reopen the phone page while the PC continues processing.

![Phone companion showing the source clip workflow and the send-for-editing button](screenshots/mobile-workflow-en.jpg)

## 5. Review the video, cover and caption

1. When the AI edit is ready, open **Preview video and approve post** on its card under **Recent videos**. Play the full MP4. Check the cuts, captions, framing and audio.
2. Choose a cover. Check the title, caption and hashtags for each platform you selected and fix any product claims, prices, or spelling before publishing.
3. Check **I watched the video**, **I approve the selected cover**, and **I approve the title, caption and hashtags for the selected channels**.
4. Select **Approve and publish**. The PC adds the post to the selected channels' publishing queues. Review the result for each channel, and open the post on the platform when the app provides a link.

If the draft changes, reopen the current version and review it again. A phone-initiated AI edit stays in review until you approve it. To prepare a finished video from the desktop, open its **Video library** card to review the copy, cover and channel options.

![Phone approval with the confirmation boxes and the Approve and publish button](screenshots/mobile-approval-en.jpg)

![Desktop Video library with an example draft waiting for review](screenshots/video-library-en.jpg)

## 6. Schedule and check publishing

1. Open **Publishing schedule** to set a preferred posting window and see queued jobs.
2. For a finished-video draft that supports scheduling, select the connected channels and the date or timeslot in its scheduling controls.
3. Keep the PC running while a job is queued locally. A channel may also support scheduling on its own platform after upload. Check the status for that channel before closing the app.
4. If a channel reports an error, open its details. Check the account, permission or upload error and verify the platform before retrying. If Facebook is still processing a Reel, wait and check the account's Reels list before submitting again.

![Publishing schedule showing controls for timeslots and upcoming jobs](screenshots/schedule-en.jpg)

## 7. Transfer original files in either direction

**Phone to PC.** Select photos, clips, or files on the phone. Choose **Transfer only** and send them. Look in the Windows **Downloads** folder. If a filename already exists, the new copy gets a numbered name.

**PC to phone.** In desktop **Settings → Connected phones**, select the phone and choose **Send photos or videos to phone**. Add your files, then open **Received files** on the phone. Use **Save to photos or videos** if the browser offers it. Otherwise use **Download**, open the file from the phone's Downloads or Files app, and use its share or save menu to add it to the gallery.

![Phone Received files screen for originals sent by the PC](screenshots/mobile-received-en.jpg)

## 8. Use Inbox and manage local data

- Open **Inbox** in the Windows app and select a connected platform for live chat. The left navigation remains available. Each platform has its own conversation list.
- Use **Saved notes**, **Contacts**, and **Reply templates** for local records. Send actual replies through the embedded platform page. **Inbox → Settings & data** exports JSON backups and CSV contacts and can import an existing Inbox Local `LocalData/inbox.json` file.
- Use **Scripts** to draft filming ideas and **Channel insights** to review collected metrics and channel suggestions.
- The integrated checkout defaults to project-level `data/` and `videos/`. Studio projects, imported media and exports are under `studio/ma-nguon/app/du-an/`, `media/` and `xuat/`. Back up your data and projects before updating. Keep channel sessions, API keys and backups private.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The Windows app does not start | Run `setup.cmd` and read any errors. Confirm the WebView2 Runtime is installed. |
| The phone cannot open the QR link | Keep the PC app running, scan the current code, and confirm the devices can reach each other. Guest Wi-Fi may isolate devices. |
| The source clip upload appears stalled | Wait for the phone to prepare the original and keep the page open. If prompted after an interruption, select the same file to resume. |
| The draft or preview is missing | Verify all source clips reached the PC, check the Studio connection and free disk space, then use the retry option on the job if offered. |
| A channel fails after approval | Check the per-channel status, current sign-in and publishing permissions. Confirm whether the post already exists before retrying. |
| A file appears in Downloads but not the phone gallery | Open the downloaded file through the phone's Files or Downloads app and use the device's save or share menu. Gallery support varies by format. |
| Live chat is unavailable in a browser | Start the Windows app with `start.cmd` for the native inbox. |

See [installation and updates](INSTALL.md) for setup details, isolated test runs, and restoring the rendering browser.
