# Multi Links Plus

Open, copy, bookmark or download multiple links at once by drawing a box around them.
Works in Firefox, Chrome and Edge.

![Drawing a box around links selects them](docs/screenshots/selection.png)

## Install

- **Firefox**: [Multi Links Plus on addons.mozilla.org](https://addons.mozilla.org/firefox/addon/multi-links-plus/)
- **Chrome**: Chrome Web Store (coming soon)
- **Edge**: Microsoft Edge Add-ons (coming soon)

<!-- Once published, replace "(coming soon)" with the store links:
     Chrome: [Multi Links Plus in the Chrome Web Store](https://chromewebstore.google.com/detail/multi-links-plus/<extension id>)
     Edge:   [Multi Links Plus on Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/multi-links-plus/<product id>) -->

## How it works

1. Hold the **right mouse button** and drag a box over the links you want.
   The selected links get a border and the box shows how many links (and sites) are selected.
2. Release the button to perform the action of that mouse button: by default the links open in new tabs.
   For special links such as `moz-extension://`, `chrome-extension://` or `mailto:`, opening clicks the
   original link instead. The page and browser handle it as they would a normal click.

Want to try it first? Right-click the Multi Links Plus button in the toolbar and choose **Test page**.

### More

- **Choose another action**: while drawing, click another mouse button. A menu lets you open the links in tabs,
  in windows or as tabs in a new window, copy them (4 formats), bookmark them, download them or
  cancel.

  ![The operation menu](docs/screenshots/operation-menu.png)

- **Ask what to do**: choose this action for a mouse button in the options to always get the menu when you
  release the button, so you never open a lot of links by accident.
- **Multiple selections**: hold <kbd>Ctrl</kbd> (<kbd>Cmd</kbd> on macOS) while releasing the mouse button, then
  draw more boxes. Drawing over links that are already selected deselects them. Release <kbd>Ctrl</kbd> to perform
  the action. In the options you can also use <kbd>Shift</kbd> and/or <kbd>Alt</kbd>, instead of or together with <kbd>Ctrl</kbd>.
- **Bookmarks**: the links are saved in a new folder named after the page. You choose where to put that folder,
  and can make that choice the default.
- <kbd>Esc</kbd> cancels the selection.
- The page scrolls automatically when you drag near the edge of the window.
- **Checkboxes and radio buttons**: a box over checkboxes or radio buttons (forms, surveys) checks them instead of
  opening links. Each control in the box is counted and outlined while you drag. The form updates immediately:
  if all selected checkboxes were already checked, they are unchecked instead. Every radio button counts, but
  only the first one in each group is checked. Shrinking the box or pressing Escape restores the previous answers
  for controls removed from the selection.
  Selection also recognizes survey grids that draw the checkbox or radio icon in a separate label next to the input,
  ARIA checkboxes and radios, and survey answers that draw their box without any input.
- **Smart selection**: on Google, Bing, Yahoo and DuckDuckGo only the search results are selected.
- **Toolbar button**: click it to open the options. On a website, right-click the button and choose
  **Disable on this domain** to stop selections on that exact hostname (`example.com` and `www.example.com`
  are separate). The change applies to open tabs without reloading and syncs when browser sync is enabled.
  To undo it, open **Options → General**, select the hostname under **Disabled domains** and click **Re-enable**.
  Turning off **Enable Multi Links Plus** in the options affects all websites and asks for confirmation first.
  A warning above that setting stays visible until you turn it back on.

## Options

Every mouse button (left, middle, right) has its own action and its own colors and styles.
By default only the right mouse button is used. Turn off *Activate new opened tab* to open new tabs in the
background.

By default, the same URL is opened only once per selection. You can turn this off in the advanced options.

Other options: the key for multiple selections, a maximum number of links (with a confirmation), sorting,
reversing the order, a delay between links, only opening links that haven't been visited yet, always copying
to the clipboard and more.

![The options page](docs/screenshots/options.png)

## Installation

Download the latest version from the [releases](https://github.com/Smile4ever/Multi-Links-Plus/releases).
There is a zip for Chrome and Edge and a zip for Firefox.

## Changes compared to Multi Links Plus 3

Multi Links Plus 4 is a rewrite of the legacy Firefox add-on
[Multi Links Plus](https://github.com/Smile4ever/firefoxaddons/tree/master/Multi%20Links%20Plus)
(itself based on Multi Links by Grizzly Ape) for current versions of Firefox, Chrome and Edge.

- The status bar icon is replaced by the toolbar button.
- The default key for multiple selections is <kbd>Ctrl</kbd> instead of <kbd>Shift</kbd> (see the known
  limitations), and the option "Force context menu cancellation" is removed.
- New tabs open in the foreground by default.
- Settings are not taken over from the legacy add-on.

## Known limitations

- **Right mouse button on macOS and Linux**: the context menu opens when the button is pressed, so selecting
  with the right mouse button isn't possible there. Use the middle or left mouse button instead.
- **Shift + right mouse button in Firefox** always shows the browser's context menu; websites and extensions
  can't prevent that. Use <kbd>Ctrl</kbd> or <kbd>Alt</kbd> for multiple selections.
- Links in frames of other websites can't be selected.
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

Copyright (C) Geoffrey De Belie and contributors.

Multi Links Plus is free software: you can redistribute it and/or modify it under the terms of the
[GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
