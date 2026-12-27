4.2.2 (2026-12-27)
==================
* The boxes for the mouse buttons on the options page no longer overlap when an option in a list is long, such as in Dutch

4.2.1 (2026-12-09)
==================
* Drag selection now recognizes checkboxes and radio buttons in survey grids that draw the visible icon in a separate label next to the input
* Drag selection now recognizes checkboxes and radio buttons built without an input: ARIA checkboxes and radios, and survey answers whose box is a styled element (e.g. `MultiResponseCheckboxButton`). A "none of these" radio in a list of checkboxes is only checked when the box holds no checkbox from that list
* The test page has examples of these controls: ARIA checkboxes and radios, survey answers with a "None of these" option, and a grid that draws its icons in labels next to the inputs

4.2.0 (2026-12-07)
==================
* Duplicate URLs now open only once per selection by default. An explicitly saved preference is preserved
* The options page invites you to read the Instructions for selecting links and using shortcuts
* Clicking the toolbar button opens the options. Right-click it and choose “Disable on this domain” to turn off selection on the current hostname. Disabled domains sync with your preferences and can be re-enabled in the options
* Checkboxes and radio buttons now update while you drag. Shrink the box to restore answers that leave the selection, or press Escape to restore them all. Every selected radio button is counted, but only the first in each group is checked
* Hidden checkboxes and radio buttons can now be activated through their visible labels
* Opening a selection clicks special links such as `moz-extension://`, `chrome-extension://` and `mailto:` on the page. Ordinary web links in the same selection still open in the requested tabs or windows

4.1.0 (2026-12-01)
==================
* New action "Ask what to do": when you release the mouse button (or the key for multiple selections), the menu asks what to do with the selected links, so you can't open many links by accident
* Checkboxes and radio buttons can be selected: a box over them checks them (or unchecks checkboxes that are all checked). Also works when the page hides the real inputs and draws its own, as in Materialize or survey tools
* New option "Only open links that haven't been visited yet": opening links in tabs or windows skips the links in your browsing history. If all selected links have been visited, all of them are opened. The browser asks for permission to read the history when you turn it on
* Sorting alphanumerically by URL compares every number as a number, so vol-1-20 now comes before vol-2-1 and vol-10-2
* The test page has a list of links to try sorting
* Chinese (Simplified): translated everything that was added in Multi Links Plus 4 (until now shown in English) and corrected translations that no longer matched the English text

4.0.0 (2026-12-01)
==================
* Manifest V3 rewrite of the legacy Firefox add-on (3.9.3, Firefox 52 and older). The same code base runs in Chrome, Edge and Firefox.
* Requirements: Firefox 121 or newer, or Chrome 121 or newer
* The status bar icon is replaced by the toolbar button: click it to enable or disable Multi Links Plus, right-click it for the options (Firefox), the test page, the instructions or to donate
* Settings are stored in the browser's sync storage and are not migrated from the legacy preferences
* New tabs open in the foreground by default (the first one is activated, the rest open next to it). Turn off "Activate new opened tab" to open them in the background
* Ctrl, Shift and Alt can each be turned on as key for multiple selections. Ctrl (Cmd on macOS) is the default instead of Shift, because Firefox always shows its own context menu for Shift + right-click. The options show a hint when Shift is used in Firefox
* While the key for multiple selections is held during a selection, the mouse wheel scrolls the page instead of zooming
* Multiple selections: links that are added to the page between two boxes (e.g. search results loaded while scrolling) can be selected
* Add to bookmarks: choose the folder in which the bookmarks folder is created, and optionally use it as the default. The default folder can be changed in the options
* Removed the option "Force context menu cancellation"
* Removed "Move selection" from the menu
* New test page to try Multi Links Plus, available from the options page and the context menu of the toolbar button
* The selection box lives in a closed shadow root, so page styles cannot break it
* A link that wraps over several lines is outlined per line instead of with one big box
* A link that is alone in its block (e.g. a list item or table cell) is selected when the box touches that block, even if the link is shorter than its neighbours
* Links whose content sticks out of the link itself (such as the titles of Google search results) are selected and highlighted correctly
* Smart selection: updated for the current result pages of Google, Bing, Yahoo and DuckDuckGo
* New option to turn the "maximum number of links" confirmation on or off
* Links in same-origin frames can be selected; links in cross-origin frames can't
* Downloads are saved to the browser's default download folder, with a file extension that matches the content (e.g. .html for web pages)
* On macOS and Linux the context menu opens when the right mouse button is pressed, so use the middle or left mouse button there
