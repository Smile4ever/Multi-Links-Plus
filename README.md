# Multi Links Plus

Open, copy, bookmark or download multiple links at once by drawing a box around them.
Works in Firefox, Chrome and Edge.

![Drawing a box around links selects them](docs/screenshots/selection.png)

## How it works

1. Hold the **right mouse button** and drag a box over the links you want.
   The selected links get a border and the box shows how many links (and sites) are selected.
2. Release the button to perform the action of that mouse button: by default the links open in new tabs.

Want to try it first? Right-click the Multi Links Plus button in the toolbar and choose **Test page**.

### More

- **Choose another action**: while drawing, click another mouse button. A menu lets you open the links in tabs,
  in windows or as tabs in a new window, copy them (4 formats), bookmark them, download them, move the
  selection or cancel.

  ![The operation menu](docs/screenshots/operation-menu.png)

- **Multiple selections**: hold <kbd>Ctrl</kbd> (<kbd>Cmd</kbd> on macOS) while releasing the mouse button, then
  draw more boxes. Drawing over links that are already selected deselects them. Release <kbd>Ctrl</kbd> to perform
  the action. The key can be changed to <kbd>Shift</kbd> or <kbd>Alt</kbd> in the options.
- **Bookmarks**: the links are saved in a new folder named after the page. You choose where to put that folder,
  and can make that choice the default.
- **Move selection**: choose *Move selection* in the menu, drag the box with the left mouse button and release
  to perform the action.
- <kbd>Esc</kbd> cancels the selection.
- The page scrolls automatically when you drag near the edge of the window.
- **Smart selection**: on Google, Bing, Yahoo and DuckDuckGo only the search results are selected.
- **Toolbar button**: click it to enable or disable Multi Links Plus. Right-click it for the options, the test
  page, the instructions or to donate.

## Options

Every mouse button (left, middle, right) has its own action and its own colors and styles.
By default only the right mouse button is used, and new tabs open in the foreground: turn off
*Activate new opened tab* to open them in the background.

Other options: the key for multiple selections, a maximum number of links (with a confirmation), sorting,
reversing the order, a delay between links, always copying to the clipboard and more.

![The options page](docs/screenshots/options.png)

## Installation

Download the latest version from the [releases](https://github.com/Smile4ever/Multi-Links-Plus/releases).
There is a zip for Chrome and Edge and a zip for Firefox.

## Changes compared to Multi Links Plus 3

Multi Links Plus 4 is a rewrite of the legacy Firefox add-on
[Multi Links Plus](https://github.com/Smile4ever/firefoxaddons/tree/master/Multi%20Links%20Plus)
(itself based on Multi Links by Grizzly Ape) for current versions of Firefox, Chrome and Edge.

- The status bar icon is replaced by the toolbar button.
- The default key for multiple selections is <kbd>Ctrl</kbd> instead of <kbd>Shift</kbd>.
- You can choose the bookmark folder.
- The option "Force context menu cancellation" is removed.
- Settings are not taken over from the legacy add-on.
- New tabs open in the foreground by default.
- The search engines for smart selection were updated for their current result pages.
- New option to turn the "maximum number of links" confirmation on or off.
- Links in frames of the same website can be selected; links in frames of other websites can't.

## Known limitations

- **Right mouse button on macOS and Linux**: the context menu opens when the button is pressed, so selecting
  with the right mouse button isn't possible there. Use the middle or left mouse button instead.
- **Shift + right mouse button in Firefox** always shows the browser's context menu; websites and extensions
  can't prevent that. Use <kbd>Ctrl</kbd> or <kbd>Alt</kbd> as the key for multiple selections.
- **Downloads** are saved to the browser's default download folder.
- **Browser pages** (settings, extension stores, the PDF viewer, `view-source:`, …) don't allow extensions,
  so selecting links isn't possible there.
- In Chrome and Edge, tabs that were open before installing or updating Multi Links Plus need to be reloaded.
- In Firefox before version 127, access to websites isn't granted at install time: allow it in the
  Extensions menu.
- **Long delays** between opening links: Chrome may stop the extension's background worker after about
  30 seconds without activity, which can interrupt a long sequence.
- Smart selection depends on the layout of the search engines and may need updates when they change it.

## Donate

Do you like Multi Links Plus? [Donate via PayPal](https://www.paypal.me/Smile4ever/10).

## Development

See [docs/development.md](docs/development.md).

## License

No license has been chosen yet.
