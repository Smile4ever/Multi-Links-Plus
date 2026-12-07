/*
 * Shared constants and settings helpers.
 * Loaded by the background script, the content script and the options page.
 */
(function (global) {
	"use strict";

	const api = global.browser ?? global.chrome;

	// Mouse buttons, keyed by MouseEvent.button. R/M/L match the suffixes used by the legacy add-on.
	const BUTTON_KEYS = Object.freeze({ 0: "L", 1: "M", 2: "R" });
	const BUTTONS = Object.freeze(["R", "M", "L"]);

	const OP = Object.freeze({
		NONE: 0,
		TABS: 1,
		WINDOWS: 2,
		TABS_IN_WINDOW: 3,
		COPY: 4,
		BOOKMARKS: 5,
		DOWNLOAD: 6,
		// Shows the operation menu when the selection is done.
		ASK: 7
	});

	const COPY = Object.freeze({
		URLS_TITLES: 0,
		URLS: 1,
		TITLES: 2,
		HTML: 3
	});

	const DEFAULTS = {
		activated: true,
		disabledDomains: [],

		// General
		smartSelection: true,
		openAsRelatedTabs: true,
		alphanumericSorting: false,
		minimumTextLength: false,
		minimumTextLengthValue: 5,
		// Not Shift: Firefox always shows its own context menu for Shift + right-click.
		multiKeyCtrl: true,
		multiKeyShift: false,
		multiKeyAlt: false,
		selectOnlyWithMultiKey: false,
		maxLinks: 40,
		maxConfirm: true,
		maxAction: false,
		scrollSpeed: 10,

		// Advanced
		alwaysCopy: false,
		alwaysCopyFormat: COPY.URLS_TITLES,
		blockSameLinks: true,
		// Needs the optional "history" permission, which the options page requests when this is turned on.
		skipVisitedLinks: false,
		reverseOrder: false,
		delay: 0,

		// Bookmarks: parent folder id ("" = browser default) and whether to ask for a folder every time.
		bookmarkFolder: "",
		bookmarkAskFolder: true
	};

	// Actions and appearance are configured per mouse button.
	for (const b of BUTTONS) {
		Object.assign(DEFAULTS, {
			["operation" + b]: b === "R" ? OP.TABS : OP.NONE,
			["activateNewTab" + b]: true,
			["activateNewWindow" + b]: false,
			["copyFormat" + b]: COPY.URLS_TITLES,
			["selectionColor" + b]: "#33ff33",
			["linksColor" + b]: "#ff0000",
			["selectionWidth" + b]: 2,
			["linksWidth" + b]: 2,
			["selectionStyle" + b]: "dotted",
			["linksStyle" + b]: "solid"
		});
	}
	Object.freeze(DEFAULTS);

	function loadSettings() {
		return api.storage.sync.get(DEFAULTS);
	}

	function saveSettings(values) {
		return api.storage.sync.set(values);
	}

	function resetSettings() {
		return api.storage.sync.clear();
	}

	// Applies a storage.onChanged change set to a settings object, falling back to defaults for removed keys.
	function applyChanges(settings, changes) {
		for (const [key, change] of Object.entries(changes)) {
			if (key in DEFAULTS)
				settings[key] = change.newValue === undefined ? DEFAULTS[key] : change.newValue;
		}
		return settings;
	}

	function msg(name, substitutions) {
		return api.i18n.getMessage(name, substitutions) || name;
	}

	global.MLP = Object.freeze({
		api,
		BUTTON_KEYS,
		BUTTONS,
		OP,
		COPY,
		DEFAULTS,
		HELP_URL: "https://github.com/Smile4ever/Multi-Links-Plus#readme",
		DONATE_URL: "https://www.paypal.me/Smile4ever/10",
		TEST_PAGE: "/src/test-page/test-page.html",
		loadSettings,
		saveSettings,
		resetSettings,
		applyChanges,
		msg
	});
})(globalThis);
