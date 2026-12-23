# Development

Use [installation](INSTALL.md) to restore tools. Server code is in `app/server.mjs` and `app/src/`; interfaces are in `app/web/`. The C# Windows host lives in `desktop/`.

Run `check.cmd -SmokeTest` after functional changes, `format.cmd -Check` for app formatting and `build-desktop.cmd` after C# changes. Tests use temporary data and synthetic media, without real accounts or publishing. Build output stays under `desktop/build/`.

Use `LDH_DATA_DIR`, `LDH_VIDEO_DIR` and `LDH_PORT` for isolated development. `start.cmd` prefers an existing installed copy; `start.cmd -Source` runs Node with project data and no native chat host. These data locations are separate; do not copy sessions automatically between them.

## Localization and rendering

Vietnamese source labels map to English in `app/web/locales/en.json`. `i18n.js` applies labels, placeholders, accessible names and dynamic statuses while preserving field values and user content. Mark user-authored containers `data-no-i18n`. Test both languages and use narrow viewports; English labels can require more space.

Use `setMarkup` from `ui-render.js` for periodically refreshed sections. Comparing untranslated source markup against translated `innerHTML` would rebuild unchanged controls and lose focus. The localization test covers dynamic updates, language switching, cross-view storage events, form values and control identity.

The trusted main page sends only the selected language to the native host. `AppLanguage` persists it in local app data for tray menus and native messages. Third-party chat pages do not receive the workspace bridge.

## Embedded chat

`DesktopBrowserHost` uses WebView2 in `MainWindow`. Each `channel-<kid>` profile is shared by chat, channel sign-in and publishing automation, while different channels remain isolated. Node and the host exchange commands over the existing loopback service with a per-process token passed as `LDH_DESKTOP_TOKEN`; there is no separate Inbox service or new chat port.

`inbox-live.js` reports its chat rectangle through same-origin messages to `inbox-host.js`. The native host accepts messages only from the trusted local workspace, clamps chat bounds to its client rectangle and validates targets. Navigation, dialogs and shop switching hide the native chat surface while preserving its session. Third-party pages have web messaging disabled. Capability mismatches request a reload rather than covering the workspace with an old full-screen chat view.

The smoke suite covers bridge authentication, scope, close, timeout and request guards. It does not test compatibility with every third-party page. Review native bounds, shop isolation and session handling when changing this integration.

Never commit personal data, credentials, logs or signed-in browser profiles. `app/config.local.json` provides ignored private configuration overrides. Preserve licenses and notices for third-party assets and tools.
