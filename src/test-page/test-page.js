(function () {
	"use strict";

	const { api, BUTTONS, msg } = MLP;
	const BUTTON_NAMES = { R: "right", M: "middle", L: "left" };
	const OPERATIONS = ["pref_noaction", "pref_open_in_tabs", "pref_open_in_windows", "pref_open_as_tabs_in_window",
		"pref_copy_to_clipboard", "pref_add_to_bookmarks", "pref_download_links"];

	function render(settings) {
		document.getElementById("disabled").hidden = settings.activated;

		// Explain drawing with the first mouse button that has an action.
		const first = BUTTONS.find(b => Number(settings["operation" + b]) > 0) ?? "R";
		document.getElementById("step-draw").textContent =
			msg("test_page_step_draw", msg("pref_subtab_" + BUTTON_NAMES[first]).toLowerCase());
		document.getElementById("step-multi").textContent = msg("test_page_step_multi", msg("pref_key_" + settings.multiKey));

		const list = document.getElementById("actions");
		list.textContent = "";
		for (const b of BUTTONS) {
			const li = document.createElement("li");
			li.textContent = msg("pref_subtab_" + BUTTON_NAMES[b]) + ": " +
				msg(OPERATIONS[Number(settings["operation" + b])] ?? "pref_noaction");
			list.appendChild(li);
		}
	}

	document.documentElement.lang = api.i18n.getUILanguage();
	document.title = msg("test_page_title");
	for (const el of document.querySelectorAll("[data-i18n]"))
		el.textContent = msg(el.dataset.i18n);
	document.querySelector(".platform-note").hidden = /Win/i.test(navigator.platform);

	MLP.loadSettings().then(settings => {
		render(settings);
		api.storage.onChanged.addListener((changes, area) => {
			if (area === "sync")
				render(MLP.applyChanges(settings, changes));
		});
	});
})();
