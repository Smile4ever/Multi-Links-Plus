(function () {
	"use strict";

	const { api, BUTTONS, msg } = MLP;
	const BUTTON_NAMES = { R: "right", M: "middle", L: "left" };
	const OPERATIONS = ["pref_noaction", "pref_open_in_tabs", "pref_open_in_windows", "pref_open_as_tabs_in_window",
		"pref_copy_to_clipboard", "pref_add_to_bookmarks", "pref_download_links", "pref_ask_action"];

	function multiKeys(settings) {
		const keys = ["ctrl", "shift", "alt"].filter(k => settings["multiKey" + k[0].toUpperCase() + k.slice(1)]);
		return keys.map(k => msg("pref_key_" + k)).join(" / ");
	}

	function render(settings) {
		document.getElementById("disabled").hidden = settings.activated;

		// Explain drawing with the first mouse button that has an action.
		const first = BUTTONS.find(b => Number(settings["operation" + b]) > 0) ?? "R";
		document.getElementById("step-draw").textContent =
			msg("test_page_step_draw", msg("pref_subtab_" + BUTTON_NAMES[first]).toLowerCase());
		const keys = multiKeys(settings);
		document.getElementById("step-multi").hidden = !keys;
		document.getElementById("step-multi").textContent = msg("test_page_step_multi", keys);

		const list = document.getElementById("actions");
		list.textContent = "";
		for (const b of BUTTONS) {
			const li = document.createElement("li");
			li.textContent = msg("pref_subtab_" + BUTTON_NAMES[b]) + ": " +
				msg(OPERATIONS[Number(settings["operation" + b])] ?? "pref_noaction");
			list.appendChild(li);
		}
	}

	// Controls without an input keep their own state, the way the pages that use them do.
	function toggleAria(el) {
		if (el.getAttribute("role") === "radio") {
			for (const peer of el.closest("[role=radiogroup]").querySelectorAll("[role=radio]"))
				peer.setAttribute("aria-checked", String(peer === el));
		} else {
			el.setAttribute("aria-checked", String(el.getAttribute("aria-checked") !== "true"));
		}
	}

	function toggleAnswer(answer) {
		const box = answer.lastElementChild;
		const on = !box.classList.contains("active");
		// "None of these" clears the other answers, and any answer clears "None of these".
		for (const other of answer.parentElement.children) {
			if (other !== answer && (answer.classList.contains("none") || other.classList.contains("none")))
				other.lastElementChild.classList.remove("active");
		}
		box.classList.toggle("active", on);
	}

	document.addEventListener("click", e => {
		const aria = e.target.closest("[role=checkbox], [role=radio]");
		const answer = e.target.closest(".survey .answer");
		const label = e.target.closest(".beside label");
		if (aria)
			toggleAria(aria);
		else if (answer)
			toggleAnswer(answer);
		else if (label)
			label.previousElementSibling.click();
	});
	document.addEventListener("keydown", e => {
		const aria = e.target.closest?.("[role=checkbox], [role=radio]");
		if (aria && e.key === " ") {
			e.preventDefault();
			toggleAria(aria);
		}
	});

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
