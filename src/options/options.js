(function () {
	"use strict";

	const { api, BUTTONS, OP, DEFAULTS, HELP_URL, DONATE_URL, TEST_PAGE, msg } = MLP;
	const BUTTON_NAMES = { R: "right", M: "middle", L: "left" };
	const isWindows = /Win/i.test(navigator.platform);
	const IS_FIREFOX = api.runtime.getURL("").startsWith("moz-extension:");

	let settings = { ...DEFAULTS };
	let statusTimer = null;

	function buildButtonSections(templateId, containerId) {
		const template = document.getElementById(templateId);
		const container = document.getElementById(containerId);
		for (const b of BUTTONS) {
			const fragment = template.content.cloneNode(true);
			const fieldset = fragment.querySelector("fieldset");
			fieldset.dataset.button = b;
			fieldset.querySelector("legend").dataset.i18n = "pref_subtab_" + BUTTON_NAMES[b];
			for (const el of fragment.querySelectorAll("[data-key]")) {
				el.dataset.setting = el.dataset.key + b;
				el.id = el.dataset.key + b;
			}
			for (const label of fragment.querySelectorAll("label[data-for]"))
				label.htmlFor = label.dataset.for + b;
			const note = fragment.querySelector(".platform-note");
			if (note)
				note.hidden = b !== "R" || isWindows;
			container.appendChild(fragment);
		}
	}

	function localize() {
		document.documentElement.lang = api.i18n.getUILanguage();
		document.title = msg("pref_preferences_title");
		for (const el of document.querySelectorAll("[data-i18n]"))
			el.textContent = msg(el.dataset.i18n);
		for (const el of document.querySelectorAll("[data-i18n-label]"))
			el.setAttribute("aria-label", msg(el.dataset.i18nLabel));
	}

	function readControl(el) {
		const key = el.dataset.setting;
		if (el.type === "checkbox")
			return el.checked;
		if (el.type === "number") {
			let value = Number(el.value);
			if (!Number.isFinite(value))
				value = DEFAULTS[key];
			if (el.min !== "")
				value = Math.max(Number(el.min), value);
			if (el.max !== "")
				value = Math.min(Number(el.max), value);
			return value;
		}
		if (el.dataset.type === "number")
			return Number(el.value);
		return el.value;
	}

	function writeControl(el, value) {
		if (el.type === "checkbox") {
			el.checked = !!value;
		} else {
			el.value = String(value);
			// E.g. a bookmark folder that has been deleted.
			if (el.tagName === "SELECT" && el.selectedIndex === -1)
				el.selectedIndex = 0;
		}
	}

	async function loadBookmarkFolders() {
		const select = document.getElementById("bookmarkFolder");
		try {
			const res = await api.runtime.sendMessage({ type: "bookmark-folders" });
			for (const f of res?.folders ?? []) {
				const option = document.createElement("option");
				option.value = f.id;
				option.textContent = "\u00a0\u00a0".repeat(f.depth + 1) + (f.title || "\u2026");
				select.appendChild(option);
			}
		} catch (err) {
			console.warn("Multi Links Plus: could not list bookmark folders", err);
		}
	}

	function render() {
		for (const el of document.querySelectorAll("[data-setting]"))
			writeControl(el, settings[el.dataset.setting]);
		updateDependents();
	}

	function updateDependents() {
		for (const el of document.querySelectorAll("[data-enabled-by]"))
			el.disabled = !settings[el.dataset.enabledBy];
		for (const el of document.querySelectorAll("[data-disabled-by]"))
			el.disabled = !!settings[el.dataset.disabledBy];
		document.getElementById("shift-hint").hidden = !(IS_FIREFOX && settings.multiKey === "shift");

		for (const fieldset of document.querySelectorAll("#actions fieldset")) {
			const op = Number(settings["operation" + fieldset.dataset.button]);
			for (const el of fieldset.querySelectorAll("[data-show-op]"))
				el.hidden = Number(el.dataset.showOp) !== op;
		}

		for (const fieldset of document.querySelectorAll("#appearance fieldset")) {
			const b = fieldset.dataset.button;
			fieldset.querySelector(".preview-box").style.outline =
				`${settings["selectionWidth" + b]}px ${settings["selectionStyle" + b]} ${settings["selectionColor" + b]}`;
			for (const link of fieldset.querySelectorAll(".preview-link"))
				link.style.outline = `${settings["linksWidth" + b]}px ${settings["linksStyle" + b]} ${settings["linksColor" + b]}`;
			// Appearance only matters for buttons that start a selection.
			fieldset.classList.toggle("inactive", Number(settings["operation" + b]) === OP.NONE);
		}
	}

	function showStatus(text) {
		const status = document.getElementById("status");
		status.textContent = text;
		clearTimeout(statusTimer);
		statusTimer = setTimeout(() => { status.textContent = ""; }, 1500);
	}

	async function onChange(e) {
		const el = e.target.closest("[data-setting]");
		if (!el)
			return;
		const key = el.dataset.setting;
		const value = readControl(el);
		writeControl(el, value);
		settings[key] = value;
		updateDependents();
		await MLP.saveSettings({ [key]: value });
		showStatus(msg("pref_saved"));
	}

	async function init() {
		buildButtonSections("action-template", "actions");
		buildButtonSections("appearance-template", "appearance");
		localize();

		document.getElementById("test-page").href = TEST_PAGE;
		document.getElementById("instructions").href = HELP_URL;
		document.getElementById("donate").href = DONATE_URL;

		settings = await MLP.loadSettings();
		await loadBookmarkFolders();
		render();

		document.querySelector("main").addEventListener("change", onChange);

		document.getElementById("reset").addEventListener("click", async () => {
			await MLP.resetSettings();
			settings = { ...DEFAULTS };
			render();
			showStatus(msg("pref_saved"));
		});

		// Keep the page in sync with changes made elsewhere (e.g. "don't show again" in the confirm dialog).
		api.storage.onChanged.addListener((changes, area) => {
			if (area !== "sync")
				return;
			MLP.applyChanges(settings, changes);
			render();
		});
	}

	init();
})();
