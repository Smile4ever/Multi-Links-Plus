# Store listing

The texts for [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/multi-links-plus/) and the Chrome Web Store. The screenshots are in [images/store](../images/store) (1280×800, English, made with the Chrome build).

## Name

Multi Links Plus

## Summary

Both stores (Chrome allows 132 characters, Firefox 250):

> Open, copy, bookmark or download multiple links at once by drawing a box around them.

## Category

- addons.mozilla.org: Tabs
- Chrome Web Store: Productivity → Tools

## Screenshots

The Chrome Web Store shows at most 5 screenshots. addons.mozilla.org gets them with the captions.

| File | Caption |
|---|---|
| [1-select-links.png](../images/store/1-select-links.png) | Hold the right mouse button and draw a box: the links inside it are selected. Release the button to open them in new tabs. |
| [2-operation-menu.png](../images/store/2-operation-menu.png) | Click another mouse button while drawing to choose another action: open in windows, copy, bookmark or download. |
| [3-multiple-selections.png](../images/store/3-multiple-selections.png) | Hold Ctrl to draw more boxes, also after scrolling. Release Ctrl to open all selected links. |
| [4-bookmark-folder.png](../images/store/4-bookmark-folder.png) | Bookmark the links in a new folder, and choose where to put it. |
| [5-options.png](../images/store/5-options.png) | Every mouse button can have its own action, colors and styles. |

## Description for addons.mozilla.org

AMO uses a limited Markdown (bold, italic, `monospace`, links, lists, blockquotes, code blocks); HTML is shown as plain text. See [Styling your listing page on AMO with Markdown](https://blog.mozilla.org/addons/2025/03/03/markdown/).

````markdown
Multi Links Plus opens, copies, bookmarks or downloads multiple links at once: hold the right mouse button, draw a box around the links and release the button. The selected links get a border, and the box shows how many links and websites are selected.

**Features**

- Open the links in new tabs (in the foreground or the background), in new windows or as tabs in a new window.
- Copy them to the clipboard: URLs with titles, URLs only, titles only or as HTML.
- Bookmark them in a new folder named after the page. Choose where to put that folder, or always use the same one.
- Download them, with the right file extension.
- **Choose another action while drawing**: click another mouse button and pick an action from the menu.
- **Multiple selections**: hold Ctrl (Cmd on macOS) while releasing the mouse button, draw more boxes (also after scrolling) and release Ctrl to perform the action. Shift and Alt can be used too.
- **Smart selection**: on Google, Bing, Yahoo and DuckDuckGo only the search results are selected.
- Every mouse button (right, middle, left) can have its own action, colors and styles.
- A maximum number of links with a confirmation, sorting, reversing the order, a delay between links and more.
- Click the toolbar button for options. Right-click it to disable selection on the current domain. The exception syncs with your preferences.

**Privacy**

Multi Links Plus doesn't collect or send any data. It needs access to all websites to draw the box and find the links in a page. With "Sync" enabled in Firefox, your preferences are stored with your Firefox account.

**Requirements**

Firefox 121 or newer. On macOS and Linux the context menu opens when the right mouse button is pressed: use the middle or left mouse button there.

**Bug reports and feature requests**

See the [open issues on GitHub](https://github.com/Smile4ever/Multi-Links-Plus/issues) first, or [open a new issue](https://github.com/Smile4ever/Multi-Links-Plus/issues/new).

**History**

Multi Links Plus 4 is a rewrite of the legacy add-on Multi Links Plus, itself based on Multi Links by Grizzly Ape.
````

## Description for the Chrome Web Store

Plain text only.

```text
Multi Links Plus opens, copies, bookmarks or downloads multiple links at once: hold the right mouse button, draw a box around the links and release the button. The selected links get a border, and the box shows how many links and websites are selected.

FEATURES
• Open the links in new tabs (in the foreground or the background), in new windows or as tabs in a new window.
• Copy them to the clipboard: URLs with titles, URLs only, titles only or as HTML.
• Bookmark them in a new folder named after the page. Choose where to put that folder, or always use the same one.
• Download them, with the right file extension.
• Choose another action while drawing: click another mouse button and pick an action from the menu.
• Multiple selections: hold Ctrl (Cmd on macOS) while releasing the mouse button, draw more boxes (also after scrolling) and release Ctrl to perform the action. Shift and Alt can be used too.
• Smart selection: on Google, Bing, Yahoo and DuckDuckGo only the search results are selected.
• Every mouse button (right, middle, left) can have its own action, colors and styles.
• A maximum number of links with a confirmation, sorting, reversing the order, a delay between links and more.
• Click the toolbar button for options. Right-click it to disable selection on the current domain. The exception syncs with your preferences.

PRIVACY
Multi Links Plus doesn't collect or send any data. It needs access to all websites to draw the box and find the links in a page. With sync enabled, the browser stores your preferences with your Google or Microsoft account.

REQUIREMENTS
Chrome or Edge 121 or newer. Tabs that were open before installing Multi Links Plus need to be reloaded. On macOS and Linux the context menu opens when the right mouse button is pressed: use the middle or left mouse button there.

BUG REPORTS AND FEATURE REQUESTS
See the open issues on GitHub first: https://github.com/Smile4ever/Multi-Links-Plus/issues
Open a new issue: https://github.com/Smile4ever/Multi-Links-Plus/issues/new

HISTORY
Multi Links Plus 4 is a rewrite of the legacy Firefox add-on Multi Links Plus, itself based on Multi Links by Grizzly Ape.
```

## Chrome Web Store: privacy practices

Single purpose:

> Select multiple links in a page by drawing a box around them, and open, copy, bookmark or download those links.

Permission justifications:

| Permission | Justification |
|---|---|
| Host access (`<all_urls>` content script) | Draws the selection box on the page and finds the links inside it. The page content is not stored or sent anywhere. |
| `storage` | Stores the preferences (synced with the browser account when sync is on). |
| `bookmarks` | "Add to bookmarks" creates a folder with the selected links and lists the folders to choose from. |
| `downloads` | "Download links" downloads the selected links. |
| `activeTab` | Reads the current tab's hostname when you choose “Disable on this domain”. |
| `contextMenus` | Adds “Disable on this domain”, options, test page, instructions and donate to the toolbar button's menu. |
| `clipboardWrite` | "Copy to clipboard" copies the selected links. |
| `history` (optional) | Only requested when the user turns on "Only open links that haven't been visited yet": checks which selected links are in the browsing history, so those can be skipped. The history is not stored or sent anywhere. |

Data usage: Multi Links Plus doesn't collect any user data.
