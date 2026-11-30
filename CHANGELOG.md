4.0.0
=====
* Manifest V3 rewrite of the legacy Firefox add-on (3.9.3, Firefox 52 and older). The same code base runs in Chrome, Edge and Firefox.
* Requirements: Firefox 121 or newer, or Chrome 121 or newer
* The status bar icon is replaced by the toolbar button: click it to enable or disable Multi Links Plus, right-click it for the instructions
* Settings are stored in the browser's sync storage and are not migrated from the legacy preferences
* The selection box lives in a closed shadow root, so page styles cannot break it
* Smart selection: updated for the current result pages of Google, Bing, Yahoo and DuckDuckGo
* New option to turn the "maximum number of links" confirmation on or off
* Links in same-origin frames can be selected; links in cross-origin frames can't
* Downloads are saved to the browser's default download folder
* On macOS and Linux the context menu opens when the right mouse button is pressed, so use the middle or left mouse button there
