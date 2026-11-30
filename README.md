# Multi Links Plus

Open, copy, bookmark or download multiple links at once by drawing a box around them.

Multi Links Plus 4 is a Manifest V3 rewrite of the legacy Firefox add-on
[Multi Links Plus](https://github.com/Smile4ever/firefoxaddons/tree/master/Multi%20Links%20Plus)
(itself based on Multi Links by Grizzly Ape). The same code base runs in Chrome, Edge and Firefox.

## Usage

1. Hold the **right mouse button** and drag a box over the links you want.
   The links inside the box are highlighted and the box shows how many links (and sites) are selected.
2. Release the button to perform the action configured for that button (default: open in new tabs).

More:

- **Operation menu**: while drawing, click another mouse button to choose an action for this selection:
  open in tabs, open in windows, open as tabs in a new window, copy (4 formats), bookmark, download,
  move the selection or cancel.
- **Multiple selections**: hold <kbd>Shift</kbd> (configurable) while releasing the mouse button, then draw
  more boxes. Drawing over links that are already selected deselects them. Release <kbd>Shift</kbd> to
  perform the action.
- **Move selection**: choose *Move selection* in the operation menu, drag the box with the left mouse button
  and release to perform the default action.
- <kbd>Esc</kbd> (or any key except scrolling keys) cancels the selection.
- The page scrolls automatically when you drag near the edge of the window.
- **Smart selection**: on Google, Bing, Yahoo and DuckDuckGo only the search results are selected when the box
  contains at least one search result.
- The toolbar button enables or disables the extension. Right-click it for the instructions.

Every mouse button (left, middle, right) has its own action and appearance in the options.
By default only the right mouse button is enabled.

## Installation for development

### Chrome / Edge

1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Reload tabs that were already open, content scripts are only injected into new page loads.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `manifest.json`.

### Scripts

```sh
npm install
npm run build           # build dist/chrome and dist/firefox, zipped in web-ext-artifacts/
npm run lint:firefox    # build for Firefox and run web-ext lint on it
npm run start:firefox   # run in a temporary Firefox profile
npm run start:chromium  # run in a temporary Chromium profile
```

## Building

`manifest.json` in the repository works in both browsers, so the repository can be loaded without a build.
`npm run build` (or `node scripts/build.js [firefox] [chrome]`) creates a separate package per browser that
only contains the files and manifest keys that browser needs:

| Target | Folder | Zip | Differences |
| --- | --- | --- | --- |
| Chrome / Edge | `dist/chrome` | `web-ext-artifacts/multi_links_plus-<version>.chrome.zip` | `background.service_worker`, no `browser_specific_settings` |
| Firefox | `dist/firefox` | `web-ext-artifacts/multi_links_plus-<version>.firefox.zip` | `background.scripts`, no `minimum_chrome_version` |

Upload the Chrome zip to the Chrome Web Store / Edge Add-ons and the Firefox zip to addons.mozilla.org.

## Releases

GitHub Actions (`.github/workflows/ci.yml`) lints the Firefox build and builds both zips on every push and
pull request to `main`. On a push to `main` with a version in `manifest.json` that has no tag yet, it creates
that tag and a GitHub release with both zips. The release notes come from the section of that version in
`CHANGELOG.md` (`node scripts/changelog.js <version>`), so add that section before raising the version.

## Project structure

| Path | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest for both browsers. Chrome uses `background.service_worker`, Firefox uses `background.scripts`. |
| `scripts/build.js` | Builds the Chrome and Firefox packages. |
| `scripts/changelog.js` | Prints the release notes of a version from `CHANGELOG.md`. |
| `src/shared/settings.js` | Defaults, constants and storage helpers shared by all parts. |
| `src/background/` | Toolbar button, action context menu, opening tabs/windows, bookmarks and downloads. |
| `src/content/content.js` | Selection box, link highlighting, operation menu, clipboard and the confirmation dialog. |
| `src/options/` | Options page (settings are saved automatically). |
| `_locales/` | Translations (English, Dutch, Simplified Chinese), converted from the legacy `.properties` files. |

## Changes compared to the legacy add-on

- The status bar icon is replaced by the toolbar button (click to enable or disable).
- Settings are stored in `storage.sync` and are not migrated from the legacy preferences.
- The selection overlay lives in a closed shadow root, so page styles cannot break it.
- The search engine selectors for smart selection were updated for current result pages.
- New option to turn the "maximum number of links" confirmation on or off.
- Links in same-origin frames are selectable; links in cross-origin frames are not.

## Known limitations

- **Right mouse button on macOS and Linux**: the context menu opens when the button is pressed, so a selection
  with the right mouse button is cancelled there and the normal context menu is shown. Use the middle or
  left mouse button instead.
- **Downloads** are saved to the browser's default download folder; there is no folder picker.
- **Long delays** between opening links: Chrome stops idle service workers after about 30 seconds. Every
  opened tab keeps the worker alive, but very long delays may interrupt the sequence.
- **Restricted pages** (browser settings pages, extension stores, PDF viewer, `view-source:`, …) do not allow
  content scripts, so selecting is not possible there.
- In Chrome, tabs that were open before installing or updating the extension need to be reloaded.
- In Firefox before version 127, site access ("Access your data for all websites") is not granted at install
  time and has to be allowed in the Extensions menu.
- `web-ext lint` on the repository folder warns that `background.service_worker` is unsupported; Firefox ignores
  it and uses `background.scripts` instead, Chrome does the opposite. The Firefox build (`npm run lint:firefox`)
  does not have this warning.
- Smart selection depends on the markup of the search engines and may need updates when they change it.

## License

No license has been chosen yet.
