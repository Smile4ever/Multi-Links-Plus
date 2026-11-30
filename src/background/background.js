/*
 * Background script: toolbar button, action context menu and the browser-level operations
 * (tabs, windows, bookmarks, downloads) requested by the content script.
 */
(function () {
	"use strict";

	const { api, DEFAULTS, HELP_URL, DONATE_URL, msg } = MLP;

	const ICONS_ON = { 16: "/icons/icon-16.png", 32: "/icons/icon-32.png" };
	const ICONS_OFF = { 16: "/icons/icon-off-16.png", 32: "/icons/icon-off-32.png" };

	const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

	// ---------------------------------------------------------------------------------------------
	// Toolbar button: toggles the extension on and off (replaces the legacy status bar icon).
	// ---------------------------------------------------------------------------------------------

	async function updateAction(activated) {
		await api.action.setIcon({ path: activated ? ICONS_ON : ICONS_OFF });
		await api.action.setTitle({ title: msg(activated ? "action_title_on" : "action_title_off") });
	}

	async function refreshAction() {
		const { activated } = await api.storage.sync.get({ activated: DEFAULTS.activated });
		await updateAction(activated);
	}

	api.action.onClicked.addListener(async () => {
		const { activated } = await api.storage.sync.get({ activated: DEFAULTS.activated });
		await api.storage.sync.set({ activated: !activated });
	});

	api.storage.onChanged.addListener((changes, area) => {
		if (area === "sync" && "activated" in changes)
			updateAction(changes.activated.newValue ?? DEFAULTS.activated);
	});

	async function createMenus() {
		await api.contextMenus.removeAll();
		api.contextMenus.create({ id: "instructions", title: msg("pref_icon_instructions"), contexts: ["action"] });
		api.contextMenus.create({ id: "donate", title: msg("pref_donate"), contexts: ["action"] });
	}

	api.contextMenus.onClicked.addListener(info => {
		if (info.menuItemId === "instructions")
			api.tabs.create({ url: HELP_URL });
		else if (info.menuItemId === "donate")
			api.tabs.create({ url: DONATE_URL });
	});

	api.runtime.onInstalled.addListener(() => {
		createMenus();
		refreshAction();
	});

	api.runtime.onStartup.addListener(() => {
		createMenus();
		refreshAction();
	});

	// ---------------------------------------------------------------------------------------------
	// Operations
	// ---------------------------------------------------------------------------------------------

	async function tryCreate(fn, url) {
		try {
			return await fn();
		} catch (err) {
			console.warn("Multi Links Plus: could not open", url, err);
			return null;
		}
	}

	async function openTabs(urls, { active, related, delay }, tab) {
		let index = tab ? tab.index + 1 : undefined;
		for (let i = 0; i < urls.length; i++) {
			if (i > 0 && delay > 0)
				await sleep(delay * 1000);

			const props = { url: urls[i], active: !!active };
			if (tab) {
				props.windowId = tab.windowId;
				if (related) {
					props.index = index;
					props.openerTabId = tab.id;
				}
			}
			if (await tryCreate(() => api.tabs.create(props), urls[i]))
				index++;
		}
	}

	async function openWindows(urls, { active, delay }, tab) {
		for (let i = 0; i < urls.length; i++) {
			if (i > 0 && delay > 0)
				await sleep(delay * 1000);

			await tryCreate(() => api.windows.create({ url: urls[i] }), urls[i]);
			if (!active && tab)
				await api.windows.update(tab.windowId, { focused: true }).catch(() => {});
		}
	}

	async function openTabsInWindow(urls, { delay }) {
		let win = null;
		let i = 0;
		// The first URL that can be opened creates the window; the rest become tabs in it.
		while (!win && i < urls.length) {
			const url = urls[i++];
			win = await tryCreate(() => api.windows.create({ url }), url);
		}
		for (; win && i < urls.length; i++) {
			if (delay > 0)
				await sleep(delay * 1000);
			const url = urls[i];
			await tryCreate(() => api.tabs.create({ windowId: win.id, url, active: true }), url);
		}
	}

	async function addBookmarks(links, folderTitle) {
		const folder = await api.bookmarks.create({ title: folderTitle });
		for (const link of links)
			await api.bookmarks.create({ parentId: folder.id, title: link.title || link.url, url: link.url });
		return { count: links.length, folder: folderTitle };
	}

	async function downloadUrls(urls) {
		let count = 0;
		for (const url of urls) {
			try {
				await api.downloads.download({ url, conflictAction: "uniquify" });
				count++;
			} catch (err) {
				console.warn("Multi Links Plus: could not download", url, err);
			}
		}
		return { count };
	}

	async function handleMessage(message, sender) {
		const tab = sender.tab;
		switch (message?.type) {
			case "open-tabs":
				// Not awaited: with a delay this can take a while and the content script does not need to wait.
				openTabs(message.urls, message, tab);
				return {};
			case "open-windows":
				openWindows(message.urls, message, tab);
				return {};
			case "open-tabs-in-window":
				openTabsInWindow(message.urls, message);
				return {};
			case "bookmark":
				return addBookmarks(message.links, message.folderTitle);
			case "download":
				return downloadUrls(message.urls);
			case "open-options":
				await api.runtime.openOptionsPage();
				return {};
			default:
				throw new Error("Unknown message type: " + message?.type);
		}
	}

	api.runtime.onMessage.addListener((message, sender, sendResponse) => {
		handleMessage(message, sender).then(
			result => sendResponse({ ok: true, ...result }),
			err => sendResponse({ ok: false, error: String(err?.message ?? err) })
		);
		return true;
	});
})();
