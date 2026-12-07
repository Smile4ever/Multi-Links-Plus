(function () {
	"use strict";

	const { api, BUTTONS, OP, DEFAULTS, HELP_URL, DONATE_URL, TEST_PAGE, msg } = MLP;
	const BUTTON_NAMES = { R: "right", M: "middle", L: "left" };
	const isWindows = /Win/i.test(navigator.platform);
	const IS_FIREFOX = api.runtime.getURL("").startsWith("moz-extension:");

	const HISTORY = { permissions: ["history"] };

	let settings = { ...DEFAULTS };
	let statusTimer = null;
	// skipVisitedLinks is synced between devices, the optional history permission is not.
	let hasHistory = false;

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
		const domains = document.getElementById("disabled-domain");
		const selected = domains.value;
		domains.replaceChildren(...settings.disabledDomains.map(domain => new Option(domain, domain)));
		if (settings.disabledDomains.includes(selected))
			domains.value = selected;
		document.getElementById("domain-exceptions").hidden = !domains.length;
		for (const el of document.querySelectorAll("[data-setting]")) {
			const key = el.dataset.setting;
			// Without the permission the option has no effect, so show it as off.
			writeControl(el, key === "skipVisitedLinks" ? settings[key] && hasHistory : settings[key]);
		}
		updateDependents();
	}

	function updateDependents() {
		document.getElementById("disabled-warning").hidden = settings.activated;
		for (const el of document.querySelectorAll("[data-enabled-by]"))
			el.disabled = !settings[el.dataset.enabledBy];
		for (const el of document.querySelectorAll("[data-disabled-by]"))
			el.disabled = !!settings[el.dataset.disabledBy];
		document.getElementById("shift-hint").hidden = !(IS_FIREFOX && settings.multiKeyShift);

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
		if (key === "activated" && !value && !window.confirm(msg("pref_confirm_disable"))) {
			writeControl(el, settings.activated);
			return;
		}
		if (key === "skipVisitedLinks") {
			if (value) {
				// Must be requested while handling the user's click, so before any other await.
				hasHistory = await api.permissions.request(HISTORY).catch(() => false);
				if (!hasHistory) {
					el.checked = false;
					return;
				}
			} else {
				await api.permissions.remove(HISTORY).catch(() => {});
				hasHistory = false;
			}
		}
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
		hasHistory = await api.permissions.contains(HISTORY);
		await loadBookmarkFolders();
		render();

		// The permission can also be granted or revoked in the browser's add-on manager.
		const onPermissions = async () => {
			hasHistory = await api.permissions.contains(HISTORY);
			render();
		};
		api.permissions.onAdded.addListener(onPermissions);
		api.permissions.onRemoved.addListener(onPermissions);

		document.querySelector("main").addEventListener("change", onChange);

		document.getElementById("enable-domain").addEventListener("click", async () => {
			const domain = document.getElementById("disabled-domain").value;
			const { disabledDomains } = await api.storage.sync.get({ disabledDomains: [] });
			await MLP.saveSettings({ disabledDomains: disabledDomains.filter(d => d !== domain) });
			showStatus(msg("pref_saved"));
		});

		document.getElementById("reset").addEventListener("click", async () => {
			await MLP.resetSettings();
			await api.permissions.remove(HISTORY).catch(() => {});
			hasHistory = false;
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
