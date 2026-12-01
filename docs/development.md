# Development

## Loading the extension

The repository can be loaded without a build: `manifest.json` works in both browsers.

### Chrome / Edge

1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select the repository folder.
3. Reload tabs that were already open, content scripts are only injected into new page loads.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `manifest.json`.

## Scripts

```sh
npm install
npm run build           # build dist/chrome and dist/firefox, zipped in web-ext-artifacts/
npm run lint:firefox    # build for Firefox and run web-ext lint on it
npm run start:firefox   # run in a temporary Firefox profile
npm run start:chromium  # run in a temporary Chromium profile
```

## Building

`npm run build` (or `node scripts/build.js [firefox] [chrome]`) creates a separate package per browser that
only contains the files and manifest keys that browser needs:

| Target | Folder | Zip | Differences |
| --- | --- | --- | --- |
| Chrome / Edge | `dist/chrome` | `web-ext-artifacts/multi_links_plus-<version>.chrome.zip` | `background.service_worker`, no `browser_specific_settings` |
| Firefox | `dist/firefox` | `web-ext-artifacts/multi_links_plus-<version>.firefox.zip` | `background.scripts`, no `minimum_chrome_version` |

Upload the Chrome zip to the Chrome Web Store / Edge Add-ons and the Firefox zip to addons.mozilla.org.

`web-ext lint` on the repository folder warns that `background.service_worker` is unsupported; Firefox ignores
it and uses `background.scripts` instead, Chrome does the opposite. The Firefox build (`npm run lint:firefox`)
does not have this warning.

## Releases

GitHub Actions (`.github/workflows/ci.yml`) lints the Firefox build and builds both zips on every push and
pull request to `main`. On a push to `main` with a version in `manifest.json` that has no tag yet, it creates
that tag and a GitHub release with both zips. The release notes come from the section of that version in
`CHANGELOG.md` (`node scripts/changelog.js <version>`), so add that section before raising the version.

The texts and screenshots for addons.mozilla.org and the Chrome Web Store are in [store-listing.md](store-listing.md).

## Project structure

| Path | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest for both browsers. Chrome uses `background.service_worker`, Firefox uses `background.scripts`. |
| `scripts/build.js` | Builds the Chrome and Firefox packages. |
| `scripts/changelog.js` | Prints the release notes of a version from `CHANGELOG.md`. |
| `src/shared/settings.js` | Defaults, constants and storage helpers shared by all parts. |
| `src/background/` | Toolbar button, its context menu, opening tabs/windows, bookmarks and downloads. |
| `src/content/content.js` | Selection box, link highlighting, operation menu, clipboard and the confirmation dialog. |
| `src/options/` | Options page (settings are saved automatically). |
| `src/test-page/` | Test page that explains how it works. Content scripts don't run on extension pages, so it loads `content.js` itself. |
| `_locales/` | Translations (English, Dutch, Simplified Chinese), converted from the legacy `.properties` files. |
| `docs/screenshots/` | Screenshots used in the README. |
