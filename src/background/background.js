/*
 * Background script: toolbar button, action context menu and the browser-level operations
 * (tabs, windows, bookmarks, downloads) requested by the content script.
 */
(function () {
	"use strict";

	const { api, DEFAULTS, HELP_URL, DONATE_URL, TEST_PAGE, msg } = MLP;
	// Chrome and Edge already show "Options" in the context menu of the toolbar button, Firefox does not.
	const IS_FIREFOX = api.runtime.getURL("").startsWith("moz-extension:");

	const ICONS_ON = { 16: "/icons/icon-16.png", 32: "/icons/icon-32.png" };
	const ICONS_OFF = { 16: "/icons/icon-off-16.png", 32: "/icons/icon-off-32.png" };

	const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

	// ---------------------------------------------------------------------------------------------
	// Toolbar button and its context menu.
	// ---------------------------------------------------------------------------------------------

	async function updateAction(activated) {
		await api.action.setIcon({ path: activated ? ICONS_ON : ICONS_OFF });
		await api.action.setTitle({ title: msg(activated ? "action_title_on" : "action_title_off") });
	}

	async function refreshAction() {
		const { activated } = await api.storage.sync.get({ activated: DEFAULTS.activated });
		await updateAction(activated);
	}

	api.action.onClicked.addListener(() => api.runtime.openOptionsPage());

	api.storage.onChanged.addListener((changes, area) => {
		if (area === "sync" && "activated" in changes)
			updateAction(changes.activated.newValue ?? DEFAULTS.activated);
	});

	async function createMenus() {
		await api.contextMenus.removeAll();
		api.contextMenus.create({
			id: "disable-domain", title: msg("menu_disable_domain"), contexts: ["action"],
			documentUrlPatterns: ["http://*/*", "https://*/*"]
		});
		if (IS_FIREFOX)
			api.contextMenus.create({ id: "options", title: msg("menu_options"), contexts: ["action"] });
		api.contextMenus.create({ id: "test-page", title: msg("menu_test_page"), contexts: ["action"] });
		api.contextMenus.create({ id: "instructions", title: msg("pref_icon_instructions"), contexts: ["action"] });
		api.contextMenus.create({ id: "donate", title: msg("pref_donate"), contexts: ["action"] });
	}

	api.contextMenus.onClicked.addListener(async (info, tab) => {
		if (info.menuItemId === "disable-domain") {
			const url = tab?.url || info.pageUrl;
			if (!url || !/^https?:\/\//i.test(url))
				return;
			const domain = new URL(url).hostname;
			const { disabledDomains } = await api.storage.sync.get({ disabledDomains: [] });
			if (!disabledDomains.includes(domain))
				await MLP.saveSettings({ disabledDomains: [...disabledDomains, domain].sort() });
		} else if (info.menuItemId === "options")
			api.runtime.openOptionsPage();
		else if (info.menuItemId === "test-page")
			api.tabs.create({ url: api.runtime.getURL(TEST_PAGE) });
		else if (info.menuItemId === "instructions")
			api.tabs.create({ url: HELP_URL });
		else if (info.menuItemId === "donate")
			api.tabs.create({ url: DONATE_URL });
	});

	api.runtime.onInstalled.addListener(() => {
		createMenus();
		refreshAction();
		migrateSettings();
	});

	// Settings of the first 4.0.0 build.
	async function migrateSettings() {
		const { multiKey } = await api.storage.sync.get("multiKey");
		if (multiKey) {
			await api.storage.sync.set({
				multiKeyCtrl: multiKey === "ctrl",
				multiKeyShift: multiKey === "shift",
				multiKeyAlt: multiKey === "alt"
			});
		}
		await api.storage.sync.remove(["multiKey", "forceContextMenuCancellation"]);
	}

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
		// In the foreground only the first tab is activated, so the others still open next to it.
		let activated = false;
		for (let i = 0; i < urls.length; i++) {
			if (i > 0 && delay > 0)
				await sleep(delay * 1000);

			const props = { url: urls[i], active: !!active && !activated };
			if (tab) {
				props.windowId = tab.windowId;
				if (related) {
					props.index = index;
					props.openerTabId = tab.id;
				}
			}
			if (await tryCreate(() => api.tabs.create(props), urls[i])) {
				index++;
				activated ||= props.active;
			}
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

	// Flat list of all bookmark folders in tree order, with their nesting depth.
	async function bookmarkFolders() {
		const folders = [];
		const walk = (nodes, depth) => {
			for (const node of nodes) {
				if (node.url || node.type === "separator")
					continue;
				folders.push({ id: node.id, title: node.title, depth });
				if (node.children)
					walk(node.children, depth + 1);
			}
		};
		const [root] = await api.bookmarks.getTree();
		walk(root.children ?? [], 0);
		return { folders };
	}

	async function addBookmarks(links, folderTitle, parentId) {
		let folder;
		try {
			folder = await api.bookmarks.create(parentId ? { parentId, title: folderTitle } : { title: folderTitle });
		} catch (err) {
			// The chosen folder no longer exists: fall back to the browser default.
			if (!parentId)
				throw err;
			folder = await api.bookmarks.create({ title: folderTitle });
		}
		for (const link of links)
			await api.bookmarks.create({ parentId: folder.id, title: link.title || link.url, url: link.url });
		return { count: links.length, folder: folderTitle };
	}

	const MIME_EXTENSIONS = {
		"text/html": "html", "application/xhtml+xml": "xhtml", "text/plain": "txt", "text/css": "css",
		"text/csv": "csv", "text/calendar": "ics", "text/javascript": "js", "application/javascript": "js",
		"application/json": "json", "application/xml": "xml", "text/xml": "xml", "application/rss+xml": "rss",
		"application/atom+xml": "atom", "application/pdf": "pdf", "application/rtf": "rtf", "application/epub+zip": "epub",
		"application/zip": "zip", "application/x-zip-compressed": "zip", "application/gzip": "gz", "application/x-gzip": "gz",
		"application/x-7z-compressed": "7z", "application/vnd.rar": "rar", "application/x-rar-compressed": "rar",
		"application/x-tar": "tar", "application/msword": "doc", "application/vnd.ms-excel": "xls",
		"application/vnd.ms-powerpoint": "ppt",
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
		"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
		"application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
		"application/vnd.oasis.opendocument.text": "odt", "application/vnd.oasis.opendocument.spreadsheet": "ods",
		"application/vnd.oasis.opendocument.presentation": "odp", "application/x-msdownload": "exe",
		"application/x-msi": "msi", "application/vnd.android.package-archive": "apk", "application/x-bittorrent": "torrent",
		"application/x-xpinstall": "xpi", "application/wasm": "wasm",
		"image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif",
		"image/svg+xml": "svg", "image/bmp": "bmp", "image/tiff": "tif", "image/x-icon": "ico",
		"image/vnd.microsoft.icon": "ico", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav",
		"audio/x-wav": "wav", "audio/flac": "flac", "audio/aac": "aac", "audio/mp4": "m4a", "audio/webm": "weba",
		"video/mp4": "mp4", "video/webm": "webm", "video/ogg": "ogv", "video/quicktime": "mov",
		"video/x-matroska": "mkv", "video/x-msvideo": "avi", "font/woff": "woff", "font/woff2": "woff2",
		"font/ttf": "ttf", "font/otf": "otf"
	};
	const KNOWN_EXTENSIONS = new Set([...Object.values(MIME_EXTENSIONS),
		"htm", "jpeg", "jpe", "tiff", "tgz", "bz2", "xz", "mjs", "midi", "mid", "md", "iso", "dmg", "deb", "rpm", "jar"]);
	const RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

	function headerFilename(disposition) {
		if (!disposition)
			return "";
		const extended = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(disposition);
		if (extended) {
			try {
				return decodeURIComponent(extended[2].trim().replace(/^"|"$/g, ""));
			} catch {
				// Fall back to the plain filename parameter.
			}
		}
		const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(disposition);
		return plain ? (plain[2] ?? plain[1]).trim() : "";
	}

	function urlFilename(url) {
		const u = new URL(url);
		const segment = u.pathname.split("/").filter(Boolean).pop() ?? "";
		try {
			return decodeURIComponent(segment) || u.hostname;
		} catch {
			return segment || u.hostname;
		}
	}

	function sanitizeFilename(name) {
		name = name.replace(/[\u0000-\u001f\u007f"*/:<>?\\|~]/g, "_").replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "");
		if (RESERVED_NAME.test(name))
			name = "_" + name;
		if (name.length > 150) {
			const ext = /\.[^.]{1,10}$/.exec(name)?.[0] ?? "";
			name = name.slice(0, 150 - ext.length) + ext;
		}
		return name;
	}

	// Filename with an extension that matches the content: the URL of a web page usually has none.
	function downloadFilename(url, contentType, disposition) {
		let name = sanitizeFilename(headerFilename(disposition) || urlFilename(url));
		const mime = (contentType ?? "").split(";")[0].trim().toLowerCase();
		const ext = MIME_EXTENSIONS[mime];
		const current = /\.([a-z0-9]{1,10})$/i.exec(name)?.[1].toLowerCase();
		if (ext && (!current || !KNOWN_EXTENSIONS.has(current)))
			name = (name || "download") + "." + ext;
		return name || undefined;
	}

	async function responseHeaders(url) {
		const get = async method => {
			const controller = new AbortController();
			const timer = setTimeout(() => controller.abort(), 10000);
			try {
				const res = await fetch(url, { method, credentials: "include", signal: controller.signal });
				return res;
			} finally {
				clearTimeout(timer);
				// Only the headers are needed.
				if (method === "GET")
					controller.abort();
			}
		};
		let res = await get("HEAD");
		if (!res.ok)
			res = await get("GET");
		return res.ok ? res.headers : null;
	}

	async function downloadUrl(url) {
		let filename;
		if (/^https?:/i.test(url)) {
			try {
				const headers = await responseHeaders(url);
				if (headers)
					filename = downloadFilename(url, headers.get("Content-Type"), headers.get("Content-Disposition"));
			} catch (err) {
				console.warn("Multi Links Plus: could not determine the file type of", url, err);
			}
		}
		if (filename) {
			try {
				return await api.downloads.download({ url, filename, conflictAction: "uniquify" });
			} catch (err) {
				console.warn("Multi Links Plus: could not download as", filename, err);
			}
		}
		return api.downloads.download({ url, conflictAction: "uniquify" });
	}

	async function downloadUrls(urls) {
		let count = 0;
		for (const url of urls) {
			try {
				await downloadUrl(url);
				count++;
			} catch (err) {
				console.warn("Multi Links Plus: could not download", url, err);
			}
		}
		return { count };
	}

	// The URLs that are not in the browser history, or null without the optional "history" permission.
	async function unvisitedUrls(urls) {
		if (!api.history || !(await api.permissions.contains({ permissions: ["history"] })))
			return { unvisited: null };
		const visited = await Promise.all(urls.map(url =>
			api.history.getVisits({ url }).then(visits => visits.length > 0, () => false)));
		return { unvisited: urls.filter((url, i) => !visited[i]) };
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
				return addBookmarks(message.links, message.folderTitle, message.parentId);
			case "bookmark-folders":
				return bookmarkFolders();
			case "download":
				return downloadUrls(message.urls);
			case "unvisited":
				return unvisitedUrls(message.urls);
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
