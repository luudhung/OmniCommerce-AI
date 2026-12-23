# Contributing

Start with [installation](docs/INSTALL.md) and [development notes](docs/DEVELOPMENT.md). An application license has not been selected yet; this repository does not currently grant an open-source license.

## Report an issue

Include your Windows version, the screen involved, reproduction steps, expected behavior and actual result. Remove customer names, messages, pairing links, cookies and API keys from screenshots. See [security reporting](SECURITY.md) for sensitive issues.

## Prepare a change

1. Create a branch and keep the change focused.
2. Use isolated `LDH_DATA_DIR`, `LDH_VIDEO_DIR` and `LDH_PORT` values. Never use customer messages or live publishing accounts in automated tests.
3. Run `format.cmd`, `format.cmd -Check` and `check.cmd -SmokeTest`. Rebuild when changing C#.
4. Check English and Vietnamese, keyboard focus, narrow layouts and phone upload for UI changes. Preserve input values, user content and platform identifiers when translating labels.
5. Explain the resulting behavior and validation in your pull request. Add screenshots for layout changes.

## Conventions

- Interface translations live in `app/web/locales/en.json`. `i18n.js` updates labels without replacing controls. Use `data-no-i18n` for user-authored output containers.
- Do not add vendor-account, payment or activation dependencies to the workflow.
- Do not commit personal data, browser profiles, logs, downloaded tools, EXEs or DLLs. Keep credentials in private configuration.
- README screenshots should use the English interface, isolated demo profiles and synthetic data.
- Preserve third-party licenses and notices.
