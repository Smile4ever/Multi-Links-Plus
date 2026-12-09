/*
 * Content script: draws the selection box, highlights the links inside it and performs the
 * selected action. Port of jscode.js / linksmanager.js from the legacy XUL add-on.
 */
(function () {
	"use strict";

	if (window.top !== window || window.__multiLinksPlusLoaded)
		return;
	window.__multiLinksPlusLoaded = true;

	const { api, BUTTON_KEYS, OP, COPY, DEFAULTS, applyChanges, msg } = MLP;

	const DRAG_THRESHOLD = 4;
	const AUTOSCROLL_EDGE = 20;
	const IGNORED_KEYS = new Set(["End", "Home", "PageDown", "PageUp", " ", "ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"]);
	// Modifier keys repeat while held; they must not cancel a selection.
	const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "AltGraph", "Meta", "OS"]);
	const OPENABLE = /^(https?|ftp|file):/i;
	const EOL = /Win/i.test(navigator.platform) ? "\r\n" : "\n";

	// "Smart selection": when a box contains search results, only the search results are selected.
	// Selectors need maintenance when search engines change their markup.
	const SMART_RULES = [
		{ host: /(^|\.)google\.[a-z.]+$/, path: /^\/search/, selector: "#rso a:has(h3), #search a:has(h3)" },
		{ host: /(^|\.)bing\.com$/, path: /^\/search/, selector: "#b_results li.b_algo h2 a" },
		{ host: /(^|\.)search\.yahoo\.com$/, path: /^\/search/, selector: "#web h3 a, #web .compTitle a" },
		{ host: /(^|\.)duckduckgo\.com$/, path: /^\//, selector: "a[data-testid='result-title-a']" }
	];

	let settings = { ...DEFAULTS, activated: false };
	MLP.loadSettings().then(s => { settings = s; });
	api.storage.onChanged.addListener((changes, area) => {
		if (area === "sync") {
			applyChanges(settings, changes);
			if (state.phase !== "idle" && !enabledHere())
				cancel();
		}
	});

	const state = {
		phase: "idle", // idle | drawing | between | menu
		button: null,
		key: null,
		links: null,
		committed: new Set(),
		selected: new Set(),
		controlPreview: new Map(),
		start: null,
		rect: null,
		lastClient: null,
		dragged: false,
		boxes: 0,
		suppressContextMenu: false,
		suppressClick: false
	};

	// ---------------------------------------------------------------------------------------------
	// Helpers
	// ---------------------------------------------------------------------------------------------

	function enabledHere() {
		return settings.activated && !settings.disabledDomains.includes(location.hostname);
	}

	function docPoint(clientX, clientY) {
		return { x: clientX + window.scrollX, y: clientY + window.scrollY };
	}

	function docSize() {
		const el = document.documentElement;
		return { width: el.scrollWidth, height: el.scrollHeight };
	}

	function normalizeRect(a, b) {
		const size = docSize();
		const clamp = (v, max) => Math.max(0, Math.min(v, max));
		return {
			left: clamp(Math.min(a.x, b.x), size.width),
			top: clamp(Math.min(a.y, b.y), size.height),
			right: clamp(Math.max(a.x, b.x), size.width),
			bottom: clamp(Math.max(a.y, b.y), size.height)
		};
	}

	function intersects(a, b) {
		return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
	}

	function intersect(a, b) {
		return {
			left: Math.max(a.left, b.left),
			top: Math.max(a.top, b.top),
			right: Math.min(a.right, b.right),
			bottom: Math.min(a.bottom, b.bottom)
		};
	}

	function isEmpty(r) {
		return r.right <= r.left || r.bottom <= r.top;
	}

	function isMultiKey(e) {
		return (settings.multiKeyCtrl && (e.ctrlKey || e.metaKey)) ||
			(settings.multiKeyShift && e.shiftKey) ||
			(settings.multiKeyAlt && e.altKey);
	}

	function isMultiKeyEvent(e) {
		return (settings.multiKeyCtrl && (e.key === "Control" || e.key === "Meta")) ||
			(settings.multiKeyShift && e.key === "Shift") ||
			(settings.multiKeyAlt && e.key === "Alt");
	}

	function isEditable(target) {
		if (!(target instanceof Element))
			return false;
		return target.isContentEditable || !!target.closest("input:not([type=checkbox]):not([type=radio]), textarea, select");
	}

	function isOwnUi(e) {
		return !!overlay.host && e.composedPath().includes(overlay.host);
	}

	function browserName() {
		const ua = navigator.userAgent;
		if (/Firefox\//.test(ua)) return "Firefox";
		if (/Edg\//.test(ua)) return "Microsoft Edge";
		if (/OPR\//.test(ua)) return "Opera";
		return "Chrome";
	}

	function hostOf(url) {
		try {
			return new URL(url).hostname.replace(/^www\./, "");
		} catch {
			return "";
		}
	}

	function send(message) {
		return api.runtime.sendMessage(message).catch(err => ({ ok: false, error: String(err) }));
	}

	// ---------------------------------------------------------------------------------------------
	// Link collection
	// ---------------------------------------------------------------------------------------------

	function linkText(a) {
		let text = (a.textContent || "").replace(/\s+/g, " ").trim();
		if (!text)
			text = (a.getAttribute("title") || a.querySelector("img[alt]")?.alt || "").trim();
		return text;
	}

	function linkHref(a) {
		if (typeof a.href === "string")
			return a.href;
		try {
			return new URL(a.getAttribute("href"), a.ownerDocument.baseURI).href;
		} catch {
			return null;
		}
	}

	function smartSet(doc) {
		const loc = doc.location;
		const rule = SMART_RULES.find(r => r.host.test(loc.hostname) && r.path.test(loc.pathname));
		if (!rule)
			return null;
		try {
			return new Set(doc.querySelectorAll(rule.selector));
		} catch {
			return null;
		}
	}

	// Returns the visible area of an element, taking clipping (overflow) ancestors into account.
	function clipRectFor(el, frameClip, cache) {
		const parent = el.parentElement;
		const doc = el.ownerDocument;
		if (!parent || parent === doc.documentElement || parent === doc.body)
			return frameClip;
		if (cache.has(parent))
			return cache.get(parent);

		let clip = clipRectFor(parent, frameClip, cache);
		const style = doc.defaultView.getComputedStyle(parent);
		if (style.overflowX !== "visible" || style.overflowY !== "visible") {
			const r = parent.getBoundingClientRect();
			clip = intersect(clip, { left: r.left, top: r.top, right: r.right, bottom: r.bottom });
		}
		cache.set(parent, clip);
		return clip;
	}

	function measureLink(a, offset, frameClip, cache) {
		if (a.checkVisibility && !a.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }))
			return null;

		const rects = Array.from(a.getClientRects()).filter(r => r.width > 0 && r.height > 0);
		// Content can stick out of the link's own box (e.g. the title on Google, where the link has a fixed
		// height) or the link can report no box at all when it wraps block or floated content.
		const style = a.ownerDocument.defaultView.getComputedStyle(a);
		if (a.firstElementChild && (!rects.length || (style.overflowX === "visible" && style.overflowY === "visible"))) {
			const inside = r => rects.some(o => r.left >= o.left && r.right <= o.right && r.top >= o.top && r.bottom <= o.bottom);
			let checked = 0;
			for (const child of a.querySelectorAll("*")) {
				if (++checked > 24)
					break;
				const r = child.getBoundingClientRect();
				if (r.width > 0 && r.height > 0 && !inside(r) &&
					(!child.checkVisibility || child.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })))
					rects.push(r);
			}
		}
		if (!rects.length)
			return null;

		const clip = clipRectFor(a, frameClip, cache);
		const boxes = [];
		for (const r of rects) {
			const visible = intersect({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }, clip);
			if (!isEmpty(visible)) {
				boxes.push({
					left: visible.left + offset.x,
					top: visible.top + offset.y,
					right: visible.right + offset.x,
					bottom: visible.bottom + offset.y
				});
			}
		}
		return boxes.length ? boxes : null;
	}

	// The block a link is in, when it contains nothing but that link (e.g. a list item or table cell): a box that
	// touches the block also selects a link that is shorter than its neighbours.
	// Merges rects that really overlap (e.g. an image sticking out of a link); wrapped lines stay separate.
	function mergeOverlapping(rects) {
		const out = rects.map(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
		for (let merged = true; merged;) {
			merged = false;
			for (let i = 0; i < out.length && !merged; i++) {
				for (let j = i + 1; j < out.length; j++) {
					const a = out[i], b = out[j];
					if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) {
						out[i] = { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) };
						out.splice(j, 1);
						merged = true;
						break;
					}
				}
			}
		}
		return out;
	}

	function measureRow(a, offset, frameClip, cache) {
		const win = a.ownerDocument.defaultView;
		let el = a.parentElement;
		for (let depth = 0; el && depth < 3; depth++, el = el.parentElement) {
			const display = win.getComputedStyle(el).display;
			if (display !== "inline" && display !== "contents")
				break;
		}
		if (!el || el === a.ownerDocument.body || el === a.ownerDocument.documentElement)
			return null;
		if (el.textContent.trim().length > a.textContent.trim().length + 3 || el.querySelectorAll("a[href]").length !== 1)
			return null;
		const r = el.getBoundingClientRect();
		const lr = a.getBoundingClientRect();
		// In a tall block (e.g. a paragraph with a fixed height) only widen the row, don't stretch it vertically.
		const tall = r.height > Math.max(lr.height * 3, 48);
		const row = tall
			? { left: r.left, top: lr.top, right: r.right, bottom: lr.bottom }
			: { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
		const visible = intersect(row, clipRectFor(a, frameClip, cache));
		if (isEmpty(visible))
			return null;
		return {
			left: visible.left + offset.x,
			top: visible.top + offset.y,
			right: visible.right + offset.x,
			bottom: visible.bottom + offset.y
		};
	}

	function isRendered(el, opacity) {
		return !el.checkVisibility || el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true, opacityProperty: opacity });
	}

	function toDocRects(el, offset, frameClip, cache) {
		const clip = clipRectFor(el, frameClip, cache);
		const boxes = [];
		for (const r of el.getClientRects()) {
			if (r.width <= 0 || r.height <= 0)
				continue;
			const visible = intersect({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }, clip);
			if (!isEmpty(visible))
				boxes.push({ left: visible.left + offset.x, top: visible.top + offset.y, right: visible.right + offset.x, bottom: visible.bottom + offset.y });
		}
		return boxes;
	}

	const CONTROL_SELECTOR = "input[type=checkbox], input[type=radio]";

	// Some surveys draw the control as input + label > i, without linking the label to the input.
	function adjacentIndicator(input) {
		const label = input.nextElementSibling;
		if (input.labels?.length || label?.localName !== "label" || label.hasAttribute("for") || label.control)
			return null;
		const icon = label.firstElementChild;
		if (icon?.localName !== "i" || label.children.length !== 1 || label.textContent.trim() || !isRendered(label, false))
			return null;
		if (isRendered(icon, true) && hasArea(icon))
			return icon;
		if (hasArea(label))
			return label;
		// A pseudo-element can paint the icon without giving either element a measurable box.
		const cell = label.parentElement;
		return cell && cell.querySelectorAll(CONTROL_SELECTOR).length === 1 &&
			cell.ownerDocument.defaultView.getComputedStyle(cell).cursor === "pointer" ? cell : null;
	}

	// Checkboxes and radio buttons are often hidden and replaced by a styled label (e.g. Materialize), so the
	// labels count as the control as well.
	function measureControl(input, offset, frameClip, cache) {
		const inputRects = isRendered(input, true) ? toDocRects(input, offset, frameClip, cache) : [];
		const rects = [...inputRects];
		const indicators = [];
		const adjacent = adjacentIndicator(input);
		if (adjacent)
			indicators.push(...toDocRects(adjacent, offset, frameClip, cache));
		for (const label of input.labels ?? []) {
			if (isRendered(label, false))
				rects.push(...toDocRects(label, offset, frameClip, cache));
			// A full-width label may draw the hidden control as a separate, textless span.
			const icon = label.firstElementChild;
			if (!inputRects.length && icon?.localName === "span" && !icon.textContent.trim() && isRendered(icon, true))
				indicators.push(...toDocRects(icon, offset, frameClip, cache));
		}
		rects.push(...indicators);
		return { rects, markRects: indicators.length ? indicators : rects };
	}

	// The table cell or list item that holds nothing but this control, so a box that touches the cell selects it.
	function measureControlRow(input, offset, frameClip, cache) {
		const cell = input.closest("td, th, li");
		if (!cell || cell.querySelectorAll(CONTROL_SELECTOR).length !== 1 || cell.querySelector("a[href]"))
			return null;
		return toDocRects(cell, offset, frameClip, cache)[0] ?? null;
	}

	function controlText(input) {
		const label = [...(input.labels ?? [])].map(l => l.textContent.replace(/\s+/g, " ").trim()).find(Boolean);
		return label || input.getAttribute("aria-label") || input.value || "";
	}

	// Controls built without an <input>: ARIA checkboxes and radios, and survey answers whose box is an empty
	// element named after it (e.g. <div class="MultiResponseCheckboxButton active">) inside a clickable row.
	const PSEUDO_ROLE_SELECTOR = "[role=checkbox], [role=radio], [role=switch], [role=menuitemcheckbox], [role=menuitemradio]";
	const PSEUDO_CLASS_SELECTOR = "[class*=checkbox i], [class*=radio i]";
	const PSEUDO_CLASS = /check-?box|radio/i;
	const PSEUDO_CHECKED_CLASS = /^(?:is-?)?(?:active|checked|selected|on)$|[-_](?:active|checked|selected)$/i;
	const FORM_FIELD_SELECTOR = "input:not([type=hidden]), select, textarea, button, a[href]";
	const pseudoRows = new WeakMap();

	function isPseudoControl(el) {
		if (el.localName === "input" || el.closest("label"))
			return false;
		if (el.matches(PSEUDO_ROLE_SELECTOR))
			return !el.querySelector(CONTROL_SELECTOR);
		// A styled box drawn for a real input is handled through that input.
		if (![...el.classList].some(c => PSEUDO_CLASS.test(c)) || el.closest(PSEUDO_ROLE_SELECTOR) ||
			el.children.length || el.textContent.trim() || el.parentElement?.querySelector(CONTROL_SELECTOR))
			return false;
		return isRendered(el, false) && hasArea(el);
	}

	function isPseudo(el) {
		return el.localName !== "input";
	}

	function controlKind(el) {
		if (!isPseudo(el))
			return el.type;
		const role = el.getAttribute("role");
		return (role ? /radio/i.test(role) : /radio/i.test(el.className)) ? "radio" : "checkbox";
	}

	function isChecked(el) {
		if (!isPseudo(el))
			return el.checked;
		if (el.hasAttribute("aria-checked"))
			return el.getAttribute("aria-checked") === "true";
		if (el.hasAttribute("aria-pressed"))
			return el.getAttribute("aria-pressed") === "true";
		return [...el.classList].some(c => PSEUDO_CHECKED_CLASS.test(c));
	}

	function isDisabled(el) {
		if (!isPseudo(el))
			return el.matches(":disabled");
		return !!el.closest("[aria-disabled=true]") || [...el.classList].some(c => /disabled/i.test(c));
	}

	// The radios that exclude each other: a named input group, or the radios sharing a radiogroup or a list.
	function radioGroup(el) {
		if (controlKind(el) !== "radio")
			return null;
		if (!isPseudo(el))
			return el.name ? { scope: el.form ?? el.getRootNode(), name: el.name } : null;
		const scope = el.closest("[role=radiogroup]") ?? (pseudoRows.get(el) ?? el).parentElement;
		return scope ? { scope, name: "" } : null;
	}

	function checkedPeer(el) {
		const group = radioGroup(el);
		if (!group)
			return null;
		if (!isPseudo(el)) {
			const peers = el.getRootNode().querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]:checked`);
			return [...peers].find(peer => peer.form === el.form) ?? null;
		}
		return [...group.scope.querySelectorAll(`${PSEUDO_ROLE_SELECTOR}, ${PSEUDO_CLASS_SELECTOR}`)]
			.find(peer => peer !== el && isPseudoControl(peer) && controlKind(peer) === "radio" && isChecked(peer)) ?? null;
	}

	// The answer row around a textless pseudo control: the largest ancestor that holds no other control or field.
	function pseudoRow(el, counts) {
		let row = null;
		for (let p = el.parentElement, depth = 0; p && depth < 4; p = p.parentElement, depth++) {
			if (p === p.ownerDocument.body || counts.get(p) !== 1 || p.querySelector(FORM_FIELD_SELECTOR) ||
				p.textContent.length > 300)
				break;
			row = p;
		}
		return row;
	}

	function collectPseudoControls(doc, offset, frameClip, cache, out) {
		const found = [...doc.querySelectorAll(`${PSEUDO_ROLE_SELECTOR}, ${PSEUDO_CLASS_SELECTOR}`)].filter(isPseudoControl);
		const counts = new Map();
		for (const el of found)
			for (let p = el.parentElement; p; p = p.parentElement)
				counts.set(p, (counts.get(p) ?? 0) + 1);
		for (const el of found) {
			if (isDisabled(el) || !isRendered(el, false))
				continue;
			const markRects = toDocRects(el, offset, frameClip, cache);
			if (!markRects.length)
				continue;
			const row = el.textContent.trim() ? null : pseudoRow(el, counts);
			if (row)
				pseudoRows.set(el, row);
			const rowRect = row ? toDocRects(row, offset, frameClip, cache)[0] ?? null : null;
			const box = markRects.reduce((u, r) => ({
				left: Math.min(u.left, r.left),
				top: Math.min(u.top, r.top),
				right: Math.max(u.right, r.right),
				bottom: Math.max(u.bottom, r.bottom)
			}));
			const text = el.getAttribute("aria-label") || (row ?? el).textContent.replace(/\s+/g, " ").trim();
			out.push({ href: null, text, rects: markRects, markRects, box, row: rowRect, smart: false, control: true, el });
		}
	}

	function collectControls(doc, offset, frameClip, cache, out) {
		collectPseudoControls(doc, offset, frameClip, cache, out);
		for (const input of doc.querySelectorAll(CONTROL_SELECTOR)) {
			if (input.matches(":disabled"))
				continue;
			const { rects, markRects } = measureControl(input, offset, frameClip, cache);
			if (!rects.length)
				continue;
			const box = rects.reduce((u, r) => ({
				left: Math.min(u.left, r.left),
				top: Math.min(u.top, r.top),
				right: Math.max(u.right, r.right),
				bottom: Math.max(u.bottom, r.bottom)
			}));
			const row = measureControlRow(input, offset, frameClip, cache);
			out.push({ href: null, text: controlText(input), rects, markRects, box, row, smart: false, control: true, el: input });
		}
	}

	// offset: document coordinates of the viewport origin of doc; frameClip: visible area in doc's viewport coordinates.
	function collectFromDocument(doc, offset, frameClip, out) {
		const win = doc.defaultView;
		const smart = settings.smartSelection ? smartSet(doc) : null;
		const cache = new Map();

		for (const a of doc.querySelectorAll("a[href]")) {
			const href = linkHref(a);
			if (!href || /^javascript:/i.test(href))
				continue;
			const rects = measureLink(a, offset, frameClip, cache);
			if (!rects)
				continue;
			const box = rects.reduce((u, r) => ({
				left: Math.min(u.left, r.left),
				top: Math.min(u.top, r.top),
				right: Math.max(u.right, r.right),
				bottom: Math.max(u.bottom, r.bottom)
			}));
			const row = measureRow(a, offset, frameClip, cache);
			out.push({ href, text: linkText(a), rects, box, row, smart: !!smart?.has(a), el: a });
		}
		collectControls(doc, offset, frameClip, cache, out);

		// Same-origin frames only; cross-origin frames are not accessible from here.
		for (const frame of doc.querySelectorAll("iframe, frame")) {
			let sub = null;
			try {
				sub = frame.contentDocument;
			} catch {
				// cross-origin
			}
			if (!sub || !sub.documentElement)
				continue;

			const r = frame.getBoundingClientRect();
			const style = win.getComputedStyle(frame);
			const left = r.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
			const top = r.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
			const frameView = intersect(frameClip, {
				left,
				top,
				right: r.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
				bottom: r.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom)
			});
			if (isEmpty(frameView))
				continue;

			const subClip = {
				left: frameView.left - left,
				top: frameView.top - top,
				right: frameView.right - left,
				bottom: frameView.bottom - top
			};
			collectFromDocument(sub, { x: offset.x + left, y: offset.y + top }, subClip, out);
		}
	}

	function collectLinks() {
		const links = [];
		const viewport = { left: 0, top: 0, right: Infinity, bottom: Infinity };
		collectFromDocument(document, { x: window.scrollX, y: window.scrollY }, viewport, links);
		return links;
	}

	// Links can be added or moved between two boxes of a multi-selection (e.g. results loaded while scrolling).
	// Measures them again and keeps the selection; links that have disappeared stay selected.
	function refreshLinks() {
		const fresh = collectLinks();
		const index = new Map(fresh.map((l, i) => [l.el, i]));
		const remap = i => {
			const old = state.links[i];
			if (!index.has(old.el)) {
				index.set(old.el, fresh.length);
				fresh.push(old);
			}
			return index.get(old.el);
		};
		state.committed = new Set([...state.committed].map(remap));
		state.selected = new Set([...state.selected].map(remap));
		state.links = fresh;
		overlay.clearMarks();
	}

	// ---------------------------------------------------------------------------------------------
	// Selection model
	// ---------------------------------------------------------------------------------------------

	// Links inside the current box toggle their state relative to earlier boxes (multi-selection),
	// so drawing over already selected links deselects them.
	function computeSelection() {
		let result = new Set(state.committed);
		if (state.rect && state.links) {
			state.links.forEach((link, i) => {
				if ((intersects(link.box, state.rect) && link.rects.some(r => intersects(r, state.rect))) ||
					(link.row && intersects(link.row, state.rect))) {
					if (result.has(i))
						result.delete(i);
					else
						result.add(i);
				}
			});
		}
		// A box with checkboxes or radio buttons in it selects those (e.g. a form or survey), not the links.
		if ([...result].some(i => state.links[i].control))
			return new Set([...result].filter(i => state.links[i].control));
		if (settings.smartSelection && [...result].some(i => state.links[i].smart))
			result = new Set([...result].filter(i => state.links[i].smart));
		return result;
	}

	// Only one radio button of a group can be checked: keep the first one of each group.
	function onePerRadioGroup(indices) {
		const groups = new Map();
		return indices.sort((a, b) => a - b).filter(i => {
			const group = radioGroup(state.links[i].el);
			if (!group)
				return true;
			if (!groups.has(group.scope))
				groups.set(group.scope, new Set());
			const names = groups.get(group.scope);
			if (names.has(group.name))
				return false;
			names.add(group.name);
			return true;
		});
	}

	function selectionIsControls(indices) {
		return indices.length > 0 && indices.every(i => state.links[i].control);
	}

	function currentRect() {
		const p = docPoint(state.lastClient.x, state.lastClient.y);
		return normalizeRect(state.start, p);
	}

	let renderPending = false;
	function updateDrawing() {
		if (!state.dragged)
			return;
		state.rect = currentRect();
		state.selected = computeSelection();
		// Apply the form change in the input event itself. Only painting may wait for a frame.
		previewControls(state.selected);
		if (renderPending)
			return;
		renderPending = true;
		requestAnimationFrame(() => {
			renderPending = false;
			if (state.phase === "drawing" && state.dragged)
				overlay.render();
		});
	}

	// ---------------------------------------------------------------------------------------------
	// Overlay (shadow DOM)
	// ---------------------------------------------------------------------------------------------

	const OVERLAY_CSS = `
		:host { all: initial; }
		.layer { position: absolute; left: 0; top: 0; width: 0; height: 0; }
		.selection, .mark, .mark > div { position: absolute; box-sizing: border-box; pointer-events: none; }
		.mark { left: 0; top: 0; }
		.label {
			position: absolute; right: 0; bottom: 0; padding: 2px 6px; white-space: nowrap;
			font: 11px/1.4 system-ui, sans-serif; color: #1a7f37; background: #fff;
			border-radius: 3px 0 0 0; box-shadow: 0 0 2px rgba(0,0,0,.4);
		}
		.menu, .dialog, .toast {
			position: fixed; pointer-events: auto; font: 13px/1.4 system-ui, sans-serif; color: #1f2328;
			background: #fff; border: 1px solid #d0d7de; border-radius: 6px; box-shadow: 0 8px 24px rgba(0,0,0,.2);
		}
		.menu { min-width: 220px; padding: 4px 0; }
		.item { position: relative; padding: 5px 24px 5px 14px; cursor: default; user-select: none; }
		.item:hover, .item.open { background: #0969da; color: #fff; }
		.item.disabled { color: #8c959f; background: none; }
		.item.has-sub::after { content: "\\25B8"; position: absolute; right: 10px; }
		.sub { display: none; position: absolute; left: 100%; top: -5px; }
		.item.has-sub:hover > .sub, .item.has-sub.open > .sub { display: block; color: #1f2328; }
		.separator { height: 1px; margin: 4px 0; background: #d0d7de; }
		.backdrop { position: fixed; inset: 0; pointer-events: auto; background: rgba(0,0,0,.25); }
		.dialog { left: 50%; top: 30%; transform: translate(-50%, -50%); width: 380px; padding: 16px; }
		.dialog p { margin: 0 0 12px; }
		.dialog label { display: flex; gap: 6px; align-items: center; margin-bottom: 14px; }
		.dialog .buttons { display: flex; gap: 8px; justify-content: flex-end; }
		.dialog button { font: inherit; padding: 4px 16px; }
		.dialog select { display: block; width: 100%; margin: 0 0 12px; font: inherit; }
		.toast { left: 50%; bottom: 24px; transform: translateX(-50%); padding: 8px 14px; }
	`;

	const overlay = {
		host: null,
		root: null,
		layer: null,
		selection: null,
		label: null,
		marks: new Map(),
		menu: null,

		ensure() {
			if (!this.host) {
				const host = document.createElement("multi-links-plus");
				host.style.cssText = "all: initial !important; position: fixed !important; inset: 0 !important; " +
					"overflow: hidden !important; pointer-events: none !important; z-index: 2147483647 !important;";
				this.root = host.attachShadow({ mode: "closed" });
				const style = document.createElement("style");
				style.textContent = OVERLAY_CSS;
				this.root.appendChild(style);
				this.layer = this.el("div", "layer");
				this.layer.style.position = "absolute";
				this.root.appendChild(this.layer);
				this.host = host;
			}
			if (!this.host.isConnected)
				document.documentElement.appendChild(this.host);
			this.syncScroll();
		},

		el(tag, className) {
			const e = document.createElement(tag);
			if (className)
				e.className = className;
			return e;
		},

		syncScroll() {
			if (this.layer)
				this.layer.style.transform = `translate(${-window.scrollX}px, ${-window.scrollY}px)`;
		},

		appearance() {
			const k = state.key;
			return {
				selection: `${settings["selectionWidth" + k]}px ${settings["selectionStyle" + k]} ${settings["selectionColor" + k]}`,
				link: `${settings["linksWidth" + k]}px ${settings["linksStyle" + k]} ${settings["linksColor" + k]}`
			};
		},

		render() {
			this.ensure();
			const look = this.appearance();

			if (state.rect) {
				if (!this.selection) {
					this.selection = this.el("div", "selection");
					this.label = this.el("div", "label");
					this.selection.appendChild(this.label);
					this.layer.appendChild(this.selection);
				}
				const r = state.rect;
				Object.assign(this.selection.style, {
					position: "absolute",
					left: r.left + "px",
					top: r.top + "px",
					width: (r.right - r.left) + "px",
					height: (r.bottom - r.top) + "px",
					outline: look.selection
				});
				const selected = [...state.selected];
				this.label.hidden = selected.length === 0;
				if (!this.label.hidden) {
					this.label.textContent = selectionIsControls(selected)
						? msg("selection_status_controls", String(selected.length))
						: msg("selection_status", [String(selected.length), String(new Set(selected.map(i => hostOf(state.links[i].href))).size)]);
				}
			} else if (this.selection) {
				this.selection.remove();
				this.selection = this.label = null;
			}

			for (const [i, mark] of this.marks) {
				if (!state.selected.has(i)) {
					mark.remove();
					this.marks.delete(i);
				}
			}
			for (const i of state.selected) {
				if (this.marks.has(i))
					continue;
				const mark = this.el("div", "mark");
				// A link that wraps over several lines gets one outline per line, not one big box.
				const link = state.links[i];
				for (const b of mergeOverlapping(link.markRects ?? link.rects)) {
					const part = document.createElement("div");
					Object.assign(part.style, {
						position: "absolute",
						left: b.left + "px",
						top: b.top + "px",
						width: (b.right - b.left) + "px",
						height: (b.bottom - b.top) + "px",
						outline: look.link
					});
					mark.appendChild(part);
				}
				this.layer.appendChild(mark);
				this.marks.set(i, mark);
			}
		},

		clearMarks() {
			for (const mark of this.marks.values())
				mark.remove();
			this.marks.clear();
		},

		clear() {
			this.closeMenu();
			this.selection?.remove();
			this.selection = this.label = null;
			this.clearMarks();
			if (this.host && !this.root.querySelector(".dialog, .toast"))
				this.host.remove();
		},

		openMenu(x, y) {
			this.ensure();
			this.closeMenu();
			const menu = this.el("div", "menu");
			const item = (label, onClick, disabled) => {
				const it = this.el("div", "item" + (disabled ? " disabled" : ""));
				it.textContent = label;
				if (!disabled) {
					it.addEventListener("click", e => {
						e.stopPropagation();
						onClick();
					});
				}
				return it;
			};

			menu.append(
				item(msg("pref_open_in_tabs"), () => chooseOperation(OP.TABS)),
				item(msg("pref_open_in_windows"), () => chooseOperation(OP.WINDOWS)),
				item(msg("pref_open_as_tabs_in_window"), () => chooseOperation(OP.TABS_IN_WINDOW))
			);

			const copy = this.el("div", "item has-sub");
			copy.textContent = msg("pref_copy_to_clipboard");
			copy.addEventListener("click", e => {
				if (e.target === copy)
					copy.classList.toggle("open");
			});
			const sub = this.el("div", "menu sub");
			sub.style.position = "absolute";
			sub.append(
				item(msg("pref_copy_urls_titles"), () => chooseOperation(OP.COPY, COPY.URLS_TITLES)),
				item(msg("pref_copy_urls_only"), () => chooseOperation(OP.COPY, COPY.URLS)),
				item(msg("pref_copy_titles_only"), () => chooseOperation(OP.COPY, COPY.TITLES)),
				item(msg("pref_copy_as_html"), () => chooseOperation(OP.COPY, COPY.HTML))
			);
			copy.appendChild(sub);

			menu.append(
				copy,
				item(msg("pref_add_to_bookmarks"), () => chooseOperation(OP.BOOKMARKS)),
				item(msg("pref_download_links"), () => chooseOperation(OP.DOWNLOAD)),
				this.el("div", "separator"),
				item(msg("pref_cancel"), cancel)
			);

			menu.style.position = "fixed";
			this.root.appendChild(menu);
			// Offset from the cursor so releasing the button that opened the menu does not hit an item.
			const w = menu.offsetWidth, h = menu.offsetHeight;
			const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
			menu.style.left = Math.max(0, Math.min(x + 2, vw - w - 2)) + "px";
			menu.style.top = Math.max(0, Math.min(y + 2, vh - h - 2)) + "px";
			this.menu = menu;
		},

		closeMenu() {
			this.menu?.remove();
			this.menu = null;
		},

		confirm(text, checkboxLabel) {
			this.ensure();
			return new Promise(resolve => {
				const backdrop = this.el("div", "backdrop");
				const dialog = this.el("div", "dialog");
				dialog.setAttribute("role", "dialog");
				const p = this.el("p");
				p.textContent = text;
				const label = this.el("label");
				const checkbox = this.el("input");
				checkbox.type = "checkbox";
				label.append(checkbox, document.createTextNode(checkboxLabel));
				const buttons = this.el("div", "buttons");
				const yes = this.el("button");
				yes.textContent = msg("pref_yes");
				const no = this.el("button");
				no.textContent = msg("pref_no");
				buttons.append(yes, no);
				dialog.append(p, label, buttons);
				this.root.append(backdrop, dialog);

				const done = confirmed => {
					backdrop.remove();
					dialog.remove();
					dialog.removeEventListener("keydown", onKey, true);
					if (!this.root.querySelector(".toast") && state.phase === "idle")
						this.host.remove();
					resolve({ confirmed, dontAskAgain: checkbox.checked });
				};
				const onKey = e => {
					e.stopPropagation();
					if (e.key === "Escape")
						done(false);
				};
				yes.addEventListener("click", () => done(true));
				no.addEventListener("click", () => done(false));
				backdrop.addEventListener("click", () => done(false));
				dialog.addEventListener("keydown", onKey, true);
				yes.focus();
			});
		},

		// Resolves with { folder, useAsDefault }, or null when cancelled.
		chooseFolder(folders, selectedId, count) {
			this.ensure();
			return new Promise(resolve => {
				const backdrop = this.el("div", "backdrop");
				const dialog = this.el("div", "dialog");
				dialog.setAttribute("role", "dialog");
				const p = this.el("p");
				p.textContent = msg("bookmark_choose_folder", [String(count)]);
				const select = this.el("select");
				select.setAttribute("aria-label", msg("pref_bookmark_folder"));
				for (const f of folders) {
					const option = this.el("option");
					option.value = f.id;
					option.textContent = "\u00a0\u00a0".repeat(f.depth) + (f.title || "\u2026");
					select.appendChild(option);
				}
				// Chrome/Edge and Firefox ids of "Other bookmarks", the browser default.
				const fallback = folders.find(f => f.id === "2" || f.id === "unfiled_____") ?? folders[0];
				select.value = folders.some(f => f.id === selectedId) ? selectedId : fallback?.id ?? "";
				const label = this.el("label");
				const checkbox = this.el("input");
				checkbox.type = "checkbox";
				label.append(checkbox, document.createTextNode(msg("bookmark_use_as_default")));
				const buttons = this.el("div", "buttons");
				const ok = this.el("button");
				ok.textContent = msg("pref_add_to_bookmarks");
				const cancelButton = this.el("button");
				cancelButton.textContent = msg("pref_cancel");
				buttons.append(ok, cancelButton);
				dialog.append(p, select, label, buttons);
				this.root.append(backdrop, dialog);

				const done = result => {
					if (!dialog.isConnected)
						return;
					backdrop.remove();
					dialog.remove();
					if (!this.root.querySelector(".toast") && state.phase === "idle")
						this.host.remove();
					resolve(result);
				};
				dialog.addEventListener("keydown", e => {
					e.stopPropagation();
					if (e.key === "Escape")
						done(null);
					else if (e.key === "Enter" && e.target !== cancelButton)
						done({ folder: select.value, useAsDefault: checkbox.checked });
				}, true);
				ok.addEventListener("click", () => done({ folder: select.value, useAsDefault: checkbox.checked }));
				cancelButton.addEventListener("click", () => done(null));
				backdrop.addEventListener("click", () => done(null));
				select.focus();
			});
		},

		toast(text) {
			this.ensure();
			const t = this.el("div", "toast");
			t.textContent = text;
			t.style.position = "fixed";
			this.root.appendChild(t);
			setTimeout(() => {
				t.remove();
				if (state.phase === "idle" && !this.root.querySelector(".dialog, .toast"))
					this.host.remove();
			}, 2000);
		}
	};

	// ---------------------------------------------------------------------------------------------
	// Selection lifecycle
	// ---------------------------------------------------------------------------------------------

	function beginBox(e) {
		state.phase = "drawing";
		state.button = e.button;
		state.key = BUTTON_KEYS[e.button];
		state.start = docPoint(e.clientX, e.clientY);
		state.lastClient = { x: e.clientX, y: e.clientY };
		state.rect = null;
		state.dragged = false;
		state.boxes++;
	}

	function reset() {
		stopAutoScroll();
		overlay.clear();
		state.controlPreview.clear();
		Object.assign(state, {
			phase: "idle",
			button: null,
			key: null,
			links: null,
			committed: new Set(),
			selected: new Set(),
			start: null,
			rect: null,
			lastClient: null,
			dragged: false,
			boxes: 0
		});
	}

	function cancel() {
		previewControls([]);
		reset();
	}

	function finish(op, copyFormat) {
		const indices = [...computeSelection()].sort((a, b) => a - b);
		const links = indices.map(i => state.links[i]);
		const controls = selectionIsControls(indices);
		const key = state.key;
		previewControls(indices);
		reset();
		if (!controls && links.length)
			manageLinks(links, key, op, copyFormat);
	}

	// Count every hit, but only activate the first radio in each group. Remember the original answer
	// (which may be outside the box) so shrinking or cancelling the drag restores it.
	function previewControls(indices) {
		const preview = state.controlPreview;
		const hits = [...indices].filter(i => state.links[i].control);
		const chosen = onePerRadioGroup(hits).map(i => state.links[i].el);
		// A "none of these" radio drawn among checkboxes clears them, so it only counts on its own.
		const boxes = chosen.filter(el => controlKind(el) === "checkbox");
		const inputs = new Set(chosen.filter(el => !isPseudo(el) || controlKind(el) !== "radio" ||
			!boxes.some(box => radioGroup(el)?.scope.contains(box))));
		for (const [el, original] of preview) {
			if (inputs.has(el))
				continue;
			preview.delete(el);
			if (controlKind(el) === "checkbox") {
				clickControl(el, original);
			} else if (original?.isConnected && !isChecked(original)) {
				if (!isPseudo(original) && original.matches(":disabled"))
					original.checked = true;
				else
					clickControl(original, true);
			} else if (!original && el.isConnected && isChecked(el)) {
				if (isPseudo(el)) {
					// Survey radios usually toggle off; ARIA radios do not, so clear their state like an input's.
					clickControl(el, false);
					if (isChecked(el) && el.hasAttribute("aria-checked"))
						el.setAttribute("aria-checked", "false");
				} else {
					// An initially unanswered radio group cannot be cleared with click().
					el.checked = false;
					el.dispatchEvent(new Event("input", { bubbles: true }));
					el.dispatchEvent(new Event("change", { bubbles: true }));
				}
			}
		}
		const check = [...inputs].some(el => controlKind(el) === "checkbox" && !(preview.get(el) ?? isChecked(el)));
		for (const el of inputs) {
			if (!el.isConnected || isDisabled(el))
				continue;
			if (!preview.has(el)) {
				const radio = controlKind(el) === "radio";
				preview.set(el, !radio ? isChecked(el) : isChecked(el) ? el : checkedPeer(el));
			}
			clickControl(el, controlKind(el) === "checkbox" ? check : true);
		}
	}

	function clickControl(input, checked) {
		if (!input.isConnected || isDisabled(input) || isChecked(input) === checked)
			return;
		if (isPseudo(input)) {
			pressElement(input);
			return;
		}
		// Styled controls can be hidden or only a pixel wide; send the press to their visible label.
		const target = adjacentIndicator(input) ?? (isRendered(input, true) && hasArea(input)
			? input
			: [...(input.labels ?? [])].find(l => isRendered(l, false) && hasArea(l)) ?? input);
		pressElement(target);
		// Some pages swallow label clicks instead of forwarding them to the control.
		if (input.checked !== checked && input.isConnected && !input.matches(":disabled"))
			input.click();
	}

	function pressElement(target) {
		const r = target.getBoundingClientRect();
		const win = target.ownerDocument.defaultView;
		const init = {
			bubbles: true,
			cancelable: true,
			composed: true,
			view: win,
			button: 0,
			clientX: r.left + r.width / 2,
			clientY: r.top + r.height / 2
		};
		const Pointer = win.PointerEvent ?? win.MouseEvent;
		target.dispatchEvent(new Pointer("pointerdown", { ...init, buttons: 1, pointerType: "mouse", isPrimary: true }));
		target.dispatchEvent(new win.MouseEvent("mousedown", { ...init, buttons: 1 }));
		target.dispatchEvent(new Pointer("pointerup", { ...init, pointerType: "mouse", isPrimary: true }));
		target.dispatchEvent(new win.MouseEvent("mouseup", init));
		target.click();
	}

	function hasArea(el) {
		const r = el.getBoundingClientRect();
		return r.width > 2 && r.height > 2;
	}

	function endBox(e) {
		stopAutoScroll();
		if (state.dragged) {
			state.suppressClick = true;
			if (state.button === 2)
				state.suppressContextMenu = true;
		}

		if (state.phase === "drawing" && !state.dragged && state.committed.size === 0) {
			reset();
			return;
		}

		if (state.phase === "drawing" && state.dragged)
			state.rect = currentRect();

		if (isMultiKey(e)) {
			state.committed = computeSelection();
			state.rect = null;
			state.phase = "between";
			state.selected = state.committed;
			previewControls(state.selected);
			overlay.render();
		} else {
			complete(e.clientX, e.clientY);
		}
	}

	// Performs the action of the mouse button, or shows the operation menu when that action is "Ask what to do".
	function complete(x, y) {
		if (Number(settings["operation" + state.key]) !== OP.ASK || selectionIsControls([...computeSelection()])) {
			finish();
			return;
		}
		const selected = computeSelection();
		if (!selected.size) {
			reset();
			return;
		}
		state.selected = selected;
		state.phase = "menu";
		overlay.render();
		overlay.openMenu(x, y);
	}

	function chooseOperation(op, copyFormat) {
		finish(op, copyFormat);
	}

	// ---------------------------------------------------------------------------------------------
	// Auto-scroll while drawing near the edge of the viewport
	// ---------------------------------------------------------------------------------------------

	let scrollFrame = null;
	let scrollDir = { x: 0, y: 0 };

	function updateAutoScroll() {
		const { x, y } = state.lastClient;
		const vw = document.documentElement.clientWidth;
		const vh = document.documentElement.clientHeight;
		scrollDir = {
			x: x < AUTOSCROLL_EDGE ? -1 : x > vw - AUTOSCROLL_EDGE ? 1 : 0,
			y: y < AUTOSCROLL_EDGE ? -1 : y > vh - AUTOSCROLL_EDGE ? 1 : 0
		};
		if (scrollDir.x || scrollDir.y) {
			if (scrollFrame === null)
				scrollFrame = requestAnimationFrame(autoScrollStep);
		} else {
			stopAutoScroll();
		}
	}

	function autoScrollStep() {
		scrollFrame = null;
		if (state.phase !== "drawing" || !(scrollDir.x || scrollDir.y))
			return;
		const step = Math.max(1, settings.scrollSpeed) * 2;
		window.scrollBy(scrollDir.x * step, scrollDir.y * step);
		updateDrawing();
		scrollFrame = requestAnimationFrame(autoScrollStep);
	}

	function stopAutoScroll() {
		if (scrollFrame !== null)
			cancelAnimationFrame(scrollFrame);
		scrollFrame = null;
	}

	// ---------------------------------------------------------------------------------------------
	// Operations (port of ManageLinks)
	// ---------------------------------------------------------------------------------------------

	// Natural sort: every run of digits is compared as a number, so vol-1-20 comes before vol-2-1 and vol-10-2.
	const urlCollator = new Intl.Collator(undefined, { numeric: true });

	function sortAlphaNum(a, b) {
		return urlCollator.compare(a.href, b.href);
	}

	// Opening operations skip links that are in the browser history (needs the optional "history" permission).
	// When every link has been visited, all of them are opened.
	async function skipVisited(items) {
		const res = await send({ type: "unvisited", urls: items.map(l => l.href) });
		if (!res?.ok || !res.unvisited)
			return items;
		const unvisited = new Set(res.unvisited);
		const remaining = items.filter(l => unvisited.has(l.href));
		if (!remaining.length) {
			overlay.toast(msg("all_links_visited"));
			return items;
		}
		if (remaining.length < items.length)
			overlay.toast(msg("skipped_visited_links", [String(items.length - remaining.length)]));
		return remaining;
	}

	function formatLinks(items, format) {
		const escapeAttr = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
		const escapeText = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
		return items.map(l => {
			switch (format) {
				case COPY.URLS: return l.href;
				case COPY.TITLES: return l.text;
				case COPY.HTML: return `<a href="${escapeAttr(l.href)}">${escapeText(l.text)}</a>`;
				default: return `${l.text}\t${l.href}`;
			}
		}).join(EOL);
	}

	async function writeClipboard(text) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// Fallback for pages that block the async clipboard API or when user activation expired.
			const onCopy = e => {
				e.preventDefault();
				e.clipboardData.setData("text/plain", text);
			};
			document.addEventListener("copy", onCopy, true);
			try {
				return document.execCommand("copy");
			} finally {
				document.removeEventListener("copy", onCopy, true);
			}
		}
	}

	async function copyLinks(items, format) {
		const ok = await writeClipboard(formatLinks(items, format));
		overlay.toast(ok ? msg("copied_links", [String(items.length)]) : msg("copy_failed"));
	}

	async function manageLinks(links, key, op, copyFormat) {
		let items = links.slice();

		if (settings.blockSameLinks) {
			const seen = new Set();
			items = items.filter(l => {
				const norm = l.href.replace(/\/$/, "");
				if (seen.has(norm))
					return false;
				seen.add(norm);
				return true;
			});
		}

		if (settings.alphanumericSorting)
			items.sort(sortAlphaNum);

		if (settings.minimumTextLength)
			items = items.filter(l => l.text.length >= settings.minimumTextLengthValue);

		if (!items.length)
			return;

		op = op ?? settings["operation" + key];

		const opening = op === OP.TABS || op === OP.WINDOWS || op === OP.TABS_IN_WINDOW;
		if (settings.skipVisitedLinks && opening)
			items = await skipVisited(items);

		if (items.length > settings.maxLinks && op !== OP.COPY && op !== OP.BOOKMARKS) {
			if (settings.maxConfirm) {
				const text = msg("pref_warning_max_links", [String(settings.maxLinks), browserName()]);
				const answer = await overlay.confirm(text, msg("pref_warning_not_again"));
				const values = { maxAction: answer.confirmed };
				if (answer.dontAskAgain)
					values.maxConfirm = false;
				await MLP.saveSettings(values);
				if (!answer.confirmed)
					return;
			} else if (!settings.maxAction) {
				return;
			}
		}

		if (settings.alwaysCopy && op !== OP.COPY)
			await copyLinks(items, settings.alwaysCopyFormat);

		if (settings.reverseOrder)
			items.reverse();

		const openable = items.filter(l => OPENABLE.test(l.href));
		const urls = openable.map(l => l.href);

		if (opening) {
			for (const { href, el } of items) {
				if (OPENABLE.test(href) || !el.isConnected || linkHref(el) !== href)
					continue;
				if (typeof el.click === "function")
					el.click();
				else // SVG anchors do not implement HTMLElement.click().
					el.dispatchEvent(new el.ownerDocument.defaultView.MouseEvent("click", { bubbles: true, cancelable: true, composed: true }));
			}
		}

		switch (op) {
			case OP.TABS:
				if (urls.length) {
					await send({
						type: "open-tabs",
						urls,
						active: settings["activateNewTab" + key],
						related: settings.openAsRelatedTabs,
						delay: Number(settings.delay) || 0
					});
				}
				break;
			case OP.WINDOWS:
				if (urls.length) {
					await send({
						type: "open-windows",
						urls,
						active: settings["activateNewWindow" + key],
						delay: Number(settings.delay) || 0
					});
				}
				break;
			case OP.TABS_IN_WINDOW:
				if (urls.length)
					await send({ type: "open-tabs-in-window", urls, delay: Number(settings.delay) || 0 });
				break;
			case OP.COPY:
				await copyLinks(items, copyFormat ?? settings["copyFormat" + key]);
				break;
			case OP.BOOKMARKS: {
				if (!openable.length)
					break;
				let parentId = settings.bookmarkFolder;
				if (settings.bookmarkAskFolder) {
					const list = await send({ type: "bookmark-folders" });
					if (!list?.ok)
						break;
					const answer = await overlay.chooseFolder(list.folders, parentId, openable.length);
					if (!answer)
						break;
					parentId = answer.folder;
					const values = { bookmarkFolder: parentId };
					if (answer.useAsDefault)
						values.bookmarkAskFolder = false;
					await MLP.saveSettings(values);
				}
				const folderTitle = document.title.trim() || location.hostname;
				const res = await send({
					type: "bookmark",
					folderTitle,
					parentId,
					links: openable.map(l => ({ url: l.href, title: l.text }))
				});
				if (res?.ok)
					overlay.toast(msg("bookmarked_links", [String(res.count), res.folder]));
				break;
			}
			case OP.DOWNLOAD:
				if (urls.length)
					await send({ type: "download", urls });
				break;
		}
	}

	// ---------------------------------------------------------------------------------------------
	// Event handlers
	// ---------------------------------------------------------------------------------------------

	function onMouseDown(e) {
		if (!e.isTrusted)
			return;
		state.suppressContextMenu = false;
		state.suppressClick = false;

		if (isOwnUi(e))
			return;

		if (state.phase === "menu") {
			// Clicking outside the menu dismisses it, like a native popup.
			e.preventDefault();
			e.stopPropagation();
			state.suppressClick = true;
			if (e.button === 2)
				state.suppressContextMenu = true;
			cancel();
			return;
		}

		if (state.phase === "drawing") {
			if (e.button !== state.button) {
				// Another mouse button while drawing opens the operation menu.
				e.preventDefault();
				e.stopPropagation();
				stopAutoScroll();
				state.suppressClick = true;
				if (state.dragged) {
					state.rect = currentRect();
					state.selected = computeSelection();
					state.phase = "menu";
					overlay.render();
					overlay.openMenu(e.clientX, e.clientY);
				} else {
					reset();
				}
			}
			return;
		}

		if (state.phase === "between") {
			if (e.button !== state.button) {
				e.preventDefault();
				e.stopPropagation();
				state.suppressClick = true;
				state.phase = "menu";
				overlay.openMenu(e.clientX, e.clientY);
				return;
			}
			if (e.button === 1)
				e.preventDefault();
			beginBox(e);
			return;
		}

		// Idle: decide whether to start a new selection.
		if (!enabledHere())
			return;
		const key = BUTTON_KEYS[e.button];
		if (!key || Number(settings["operation" + key]) === OP.NONE)
			return;
		if (settings.selectOnlyWithMultiKey && !isMultiKey(e))
			return;
		if (!(document.documentElement instanceof HTMLHtmlElement) || !document.body)
			return;
		if (isEditable(e.target))
			return;
		// Ignore clicks on the window scrollbars.
		if (e.clientX >= document.documentElement.clientWidth || e.clientY >= document.documentElement.clientHeight)
			return;

		if (e.button === 1)
			e.preventDefault(); // prevents autoscroll
		beginBox(e);
	}

	function onMouseMove(e) {
		if (state.phase === "drawing") {
			// The button was released outside the window.
			const mask = { 0: 1, 1: 4, 2: 2 }[state.button];
			if (!(e.buttons & mask)) {
				endBox(e);
				return;
			}

			state.lastClient = { x: e.clientX, y: e.clientY };
			if (!state.dragged) {
				const p = docPoint(e.clientX, e.clientY);
				if (Math.hypot(p.x - state.start.x, p.y - state.start.y) < DRAG_THRESHOLD)
					return;
				state.dragged = true;
				if (!state.links) {
					state.links = collectLinks();
					if (!state.links.length) {
						reset();
						return;
					}
				} else {
					refreshLinks();
				}
				getSelection()?.removeAllRanges();
			}
			updateDrawing();
			updateAutoScroll();
		}
	}

	function onMouseUp(e) {
		if (!e.isTrusted)
			return;
		if (state.phase === "drawing" && e.button === state.button) {
			endBox(e);
		}
	}

	function onContextMenu(e) {
		if (state.suppressContextMenu || state.phase === "menu" ||
			state.phase === "between" || (state.phase === "drawing" && state.dragged)) {
			e.preventDefault();
			e.stopPropagation();
			state.suppressContextMenu = false;
			return;
		}
		// Firefox can send contextmenu immediately after mousedown. Allow an ordinary context menu,
		// but keep tracking the button in case mousemove follows before mouseup.
	}

	function onClick(e) {
		if (state.suppressClick && e.isTrusted && !isOwnUi(e)) {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
			if (e.type === "click" || e.type === "auxclick")
				state.suppressClick = false;
		}
	}

	function onKeyDown(e) {
		if (state.phase === "idle")
			return;
		if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			cancel();
			return;
		}
		if (MODIFIER_KEYS.has(e.key) || IGNORED_KEYS.has(e.key) || state.phase === "menu")
			return;
		cancel();
	}

	function onKeyUp(e) {
		// Finish when the last held key for multiple selections is released.
		if (state.phase === "between" && isMultiKeyEvent(e) && !isMultiKey(e))
			complete(state.lastClient?.x ?? innerWidth / 2, state.lastClient?.y ?? innerHeight / 2);
	}

	function onSelectStart(e) {
		if (state.phase === "drawing")
			e.preventDefault();
	}

	function onDragStart(e) {
		if (state.phase !== "idle")
			e.preventDefault();
	}

	function onScroll() {
		if (state.phase !== "idle") {
			overlay.syncScroll();
			if (state.phase === "drawing")
				updateDrawing();
		}
	}

	function scrollableAncestor(el, dx, dy) {
		for (; el instanceof Element && el !== document.documentElement && el !== document.body; el = el.parentElement) {
			const style = getComputedStyle(el);
			const canY = dy && /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight &&
				(dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight);
			const canX = dx && /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth &&
				(dx < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth);
			if (canY || canX)
				return el;
		}
		return window;
	}

	// While the multi key is held during a selection, the wheel scrolls the page instead of doing what the
	// browser does with that key (Ctrl: zoom, Shift: scroll sideways, Alt: history in Firefox).
	function onWheel(e) {
		if ((state.phase !== "drawing" && state.phase !== "between") || !isMultiKey(e))
			return;
		e.preventDefault();
		e.stopPropagation();
		const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
			e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? document.documentElement.clientHeight : 1;
		// Shift + wheel may already be turned into a horizontal delta by the browser.
		const dy = (e.deltaY || (e.shiftKey ? e.deltaX : 0)) * unit;
		const dx = (e.deltaY ? e.deltaX : 0) * unit;
		scrollableAncestor(e.target, dx, dy).scrollBy(dx, dy);
	}

	function onBlur() {
		if (state.phase === "drawing" || state.phase === "between")
			cancel();
	}

	const opts = { capture: true };
	window.addEventListener("mousedown", onMouseDown, opts);
	window.addEventListener("mousemove", onMouseMove, opts);
	window.addEventListener("mouseup", onMouseUp, opts);
	window.addEventListener("contextmenu", onContextMenu, opts);
	window.addEventListener("click", onClick, opts);
	window.addEventListener("auxclick", onClick, opts);
	window.addEventListener("keydown", onKeyDown, opts);
	window.addEventListener("keyup", onKeyUp, opts);
	window.addEventListener("selectstart", onSelectStart, opts);
	window.addEventListener("dragstart", onDragStart, opts);
	window.addEventListener("scroll", onScroll, { passive: true });
	window.addEventListener("wheel", onWheel, { capture: true, passive: false });
	window.addEventListener("blur", onBlur);
})();
