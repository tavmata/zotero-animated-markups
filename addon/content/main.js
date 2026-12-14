/*
 * Animated Markups: Zotero integration.
 * Loaded by bootstrap.js after core.js. Everything here is event driven:
 * reader events, pdf.js "pagerendered" and Zotero.Notifier. No timers, no polling.
 */
/* global Zotero, Services, Components, AnimatedMarkupsCore */
/* exported AnimatedMarkups */
'use strict';

var AnimatedMarkups = (function () {
	const Cu = Components.utils;
	const core = AnimatedMarkupsCore;

	const PREF_PAUSED = 'extensions.animated-markups.paused';
	const RENDERING_FINISHED = 3; // pdf.js RenderingStates.FINISHED
	const FRESH_MS = 2500; // entrance animation window after the user applies a markup
	const INK_KINDS = new Set(['rainbow', 'wrong', 'confused', 'important']);
	const STICKER_KINDS = new Set(['wrong', 'right', 'confused', 'love', 'important']);
	const TEXT_TYPES = new Set(['highlight', 'underline']); // markups mark text; ink, image and note annotations are left alone
	const PARTICLES = { confused: ['?', '?'], love: ['💗', '❤️', '💕'], important: ['✨', '✨'] };
	const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
	const MARKUP_BY_ID = new Map(core.MARKUPS.map(m => [m.id, m]));
	const STRINGS = {
		pt: { remove: 'Remover marcação', pause: 'Pausar animações', resume: 'Retomar animações' },
		en: { remove: 'Remove markup', pause: 'Pause animations', resume: 'Resume animations' },
	};

	let pluginID = null;
	let cssURI = null;
	let notifierID = null;
	let listeners = [];
	let attachments = [];
	const attaching = new Set();
	const viewWatchers = new Map(); // reader -> { win, doc, onLoad }
	const fresh = new Map(); // annotation key -> time until which it plays its entrance

	// Zotero's interface language, as one of the two this plugin speaks: Portuguese for any pt-* locale, English otherwise
	function uiLang() {
		try {
			if (Services.locale.appLocaleAsBCP47.toLowerCase().startsWith('pt')) {
				return 'pt';
			}
		}
		catch (e) {}
		return 'en';
	}

	function str(key) {
		return STRINGS[uiLang()][key];
	}

	// The six markups with the names of the interface language
	function markups() {
		return core.markupsFor(uiLang());
	}

	function log(e) {
		Zotero.logError(e);
	}

	// ---- lifecycle ----

	function init({ id, rootURI }) {
		pluginID = id;
		cssURI = rootURI + 'content/style.css';
		on('renderToolbar', onRenderToolbar);
		on('renderTextSelectionPopup', onRenderSelectionPopup);
		on('createAnnotationContextMenu', onAnnotationContextMenu);
		on('renderSidebarAnnotationHeader', onRenderSidebarHeader);
		notifierID = Zotero.Notifier.registerObserver({ notify: onNotify }, ['item', 'item-tag'], 'animated-markups');
		for (const reader of Zotero.Reader._readers || []) {
			attachReader(reader);
		}
	}

	function shutdown() {
		for (const [type, handler] of listeners) {
			try {
				Zotero.Reader.unregisterEventListener(type, handler);
			}
			catch (e) {}
		}
		listeners = [];
		if (notifierID) {
			Zotero.Notifier.unregisterObserver(notifierID);
			notifierID = null;
		}
		for (const reader of Array.from(viewWatchers.keys())) {
			unwatchViews(reader);
		}
		for (const att of attachments) {
			detach(att, true);
		}
		attachments = [];
		for (const reader of Zotero.Reader._readers || []) {
			try {
				const doc = reader._iframeWindow.document;
				for (const el of Array.from(doc.querySelectorAll('.zam-toggle, .zam-badge, .zam-row'))) {
					// Zotero wraps what a plugin appends in a .section; drop the wrapper too
					const section = el.parentNode;
					el.remove();
					if (section && section.classList.contains('section') && !section.childNodes.length) {
						section.remove();
					}
				}
			}
			catch (e) {}
		}
		fresh.clear();
	}

	function on(type, fn) {
		const handler = (event) => {
			try {
				fn(event);
			}
			catch (e) {
				log(e);
			}
		};
		Zotero.Reader.registerEventListener(type, handler, pluginID);
		listeners.push([type, handler]);
	}

	// ---- reader and view tracking ----

	async function attachReader(reader) {
		try {
			if (!reader || reader.type !== 'pdf') {
				return;
			}
			await reader._initPromise;
			const internal = reader._internalReader;
			if (!internal) {
				return;
			}
			ensureToggle(reader);
			watchViews(reader);
			await attachView(reader, internal._primaryView);
			if (internal._secondaryView) {
				await attachView(reader, internal._secondaryView);
			}
		}
		catch (e) {
			log(e);
		}
	}

	// Zotero builds a new view iframe when the split view opens and after pages are rotated or deleted.
	// The iframe's load event reaches a capturing listener on the reader document (load events from
	// elements never reach the window), which attaches the new view.
	function watchViews(reader) {
		if (viewWatchers.has(reader)) {
			return;
		}
		const win = reader._iframeWindow;
		const doc = win.document;
		const onLoad = (event) => {
			if (event.target && event.target.localName === 'iframe') {
				attachReader(reader);
			}
		};
		doc.addEventListener('load', onLoad, true);
		viewWatchers.set(reader, { win, doc, onLoad });
	}

	function unwatchViews(reader) {
		const watcher = viewWatchers.get(reader);
		if (!watcher) {
			return;
		}
		viewWatchers.delete(reader);
		try {
			watcher.doc.removeEventListener('load', watcher.onLoad, true);
		}
		catch (e) {}
	}

	function isAttached(view) {
		return attaching.has(view) || attachments.some(att => att.view === view);
	}

	async function attachView(reader, view) {
		if (!view) {
			return;
		}
		prune();
		if (isAttached(view)) {
			return;
		}
		attaching.add(view);
		try {
			await view.initializedPromise;
			const win = view._iframeWindow;
			const app = win && win.PDFViewerApplication;
			if (!app) {
				return;
			}
			await app.initializedPromise;
			const att = { reader, view, win, app, annotations: loadAnnotations(reader), onRendered: null, queued: false };
			att.onRendered = Cu.exportFunction(event => onPageRendered(att, event), win);
			addStyle(win);
			app.eventBus.on('pagerendered', att.onRendered);
			attachments.push(att);
			applyPaused(att);
			renderAll(att);
		}
		finally {
			attaching.delete(view);
		}
	}

	// Only definitive signals end an attachment: its window is gone, or the reader replaced the view.
	// A closed reader takes its view windows with it.
	function isDead(att) {
		if (isGone(att.win)) {
			return true;
		}
		try {
			const internal = att.reader._internalReader;
			return !!internal && internal._primaryView !== att.view && internal._secondaryView !== att.view;
		}
		catch (e) {
			return false;
		}
	}

	function isGone(win) {
		try {
			return Cu.isDeadWrapper(win) || win.closed;
		}
		catch (e) {
			return true;
		}
	}

	// After a reader closes, Gecko cuts the plugin's references to its documents ("dead object"):
	// they are tested with isGone() before anything reads them.
	function prune() {
		for (const [reader, watcher] of Array.from(viewWatchers)) {
			if (isGone(watcher.win)) {
				unwatchViews(reader);
			}
		}
		attachments = attachments.filter((att) => {
			if (isDead(att)) {
				detach(att, false);
				return false;
			}
			return true;
		});
	}

	function detach(att, cleanDom) {
		try {
			att.app.eventBus.off('pagerendered', att.onRendered);
		}
		catch (e) {}
		if (!cleanDom) {
			return;
		}
		try {
			const doc = Cu.unwaiveXrays(att.win).document;
			for (const el of Array.from(doc.querySelectorAll('.zam-ink, .zam-fx'))) {
				el.remove();
			}
			doc.documentElement.classList.remove('zam-paused');
			removeStyle(att.win);
		}
		catch (e) {}
	}

	function addStyle(win) {
		const xwin = Cu.unwaiveXrays(win);
		const root = xwin.document.documentElement;
		if (root.hasAttribute('data-zam-style')) {
			return;
		}
		xwin.windowUtils.loadSheetUsingURIString(cssURI, xwin.windowUtils.AUTHOR_SHEET);
		root.setAttribute('data-zam-style', '');
	}

	function removeStyle(win) {
		const xwin = Cu.unwaiveXrays(win);
		try {
			xwin.windowUtils.removeSheetUsingURIString(cssURI, xwin.windowUtils.AUTHOR_SHEET);
		}
		catch (e) {}
		xwin.document.documentElement.removeAttribute('data-zam-style');
	}

	// ---- data ----

	function loadAnnotations(reader) {
		const item = Zotero.Items.get(reader.itemID);
		if (!item) {
			return [];
		}
		const out = [];
		for (const annotation of item.getAnnotations()) {
			if (!TEXT_TYPES.has(annotation.annotationType)) {
				continue;
			}
			const markup = core.findMarkup(annotation.getTags());
			if (!markup) {
				continue;
			}
			let position;
			try {
				position = JSON.parse(annotation.annotationPosition);
			}
			catch (e) {
				continue;
			}
			out.push({ id: annotation.key, markup: markup.id, position });
		}
		return out;
	}

	function onNotify(event, type, ids, extraData) {
		if (!attachments.length) {
			return;
		}
		if (type === 'item-tag') {
			// Renaming or deleting a tag in the tag selector changes the items without an 'item' event.
			// These ids read "<itemID>-<tagID>".
			event = 'modify';
			ids = ids.map(id => parseInt(String(id), 10)).filter(id => id > 0);
		}
		else if (type !== 'item') {
			return;
		}
		prune();
		for (const att of attachments) {
			if (isRelevant(att, event, ids, extraData)) {
				queueRefresh(att);
			}
		}
	}

	function isRelevant(att, event, ids, extraData) {
		if (event === 'delete') {
			return ids.some((id) => {
				const key = extraData && extraData[id] && extraData[id].key;
				return !!key && att.annotations.some(a => a.id === key);
			});
		}
		const itemID = att.reader.itemID;
		return ids.some((id) => {
			const item = Zotero.Items.get(id);
			return !!item && item.isAnnotation() && item.parentItemID === itemID;
		});
	}

	// Coalesces the events of one notifier batch into a single refresh
	function queueRefresh(att) {
		if (att.queued) {
			return;
		}
		att.queued = true;
		Promise.resolve().then(() => {
			att.queued = false;
			if (isDead(att)) {
				return;
			}
			att.annotations = loadAnnotations(att.reader);
			renderAll(att);
		}).catch(log);
	}

	function markFresh(key) {
		const now = Date.now();
		for (const [k, until] of fresh) {
			if (until <= now) {
				fresh.delete(k);
			}
		}
		fresh.set(key, now + FRESH_MS);
	}

	// ---- rendering ----

	function onPageRendered(att, event) {
		try {
			const ev = Cu.waiveXrays(event);
			if (ev.source && ev.source.div) {
				renderPage(att, ev.source, ev.pageNumber - 1);
			}
		}
		catch (e) {
			log(e);
		}
	}

	function renderAll(att) {
		const viewer = att.app.pdfViewer;
		if (!viewer) {
			return;
		}
		const count = viewer.pagesCount || 0;
		for (let i = 0; i < count; i++) {
			const pageView = viewer.getPageView(i);
			if (pageView && pageView.div && pageView.renderingState === RENDERING_FINISHED) {
				renderPage(att, pageView, i);
			}
		}
	}

	function calc(value) {
		return `calc(${value}px * var(--scale-factor))`;
	}

	function renderPage(att, pageView, pageIndex) {
		const viewport = pageView.viewport;
		if (!pageView.div || !viewport) {
			return;
		}
		const div = Cu.unwaiveXrays(pageView.div);
		const model = core.buildPageModel(att.annotations, pageIndex, Array.from(viewport.transform), viewport.scale);
		const dark = att.view._themeColorScheme === 'dark';
		const oldInk = div.querySelector(':scope > .zam-ink');
		const oldFx = div.querySelector(':scope > .zam-fx');
		if (!model.length) {
			if (oldInk) {
				oldInk.remove();
			}
			if (oldFx) {
				oldFx.remove();
			}
			return;
		}
		const signature = String(core.hashString(JSON.stringify(model) + (dark ? '|dark' : '|light')));
		if (oldInk && oldFx && oldInk.getAttribute('data-zam') === signature) {
			return;
		}

		const doc = div.ownerDocument;
		const now = Date.now();
		const ink = doc.createElement('div');
		ink.className = dark ? 'zam-ink zam-dark' : 'zam-ink';
		ink.setAttribute('data-zam', signature);
		const fx = doc.createElement('div');
		fx.className = dark ? 'zam-fx zam-dark' : 'zam-fx';

		for (const m of model) {
			const def = MARKUP_BY_ID.get(m.kind);
			if (!def) {
				continue;
			}
			const isNew = (fresh.get(m.id) || 0) > now ? ' zam-new' : '';
			if (INK_KINDS.has(m.kind)) {
				m.rects.forEach((r, i) => {
					const el = doc.createElement('div');
					el.className = `zam-r zam-${m.kind}${isNew}`;
					el.style.cssText = `left:${calc(r.l)};top:${calc(r.t)};width:${calc(r.w)};height:${calc(r.h)};`
						+ `font-size:${calc(r.h)};--zam-i:${i};--zam-d:${m.delay};`;
					if (m.kind !== 'important') {
						el.append(doc.createElement('i'));
					}
					ink.append(el);
				});
			}
			if (m.sticker && STICKER_KINDS.has(m.kind)) {
				const s = m.sticker;
				const sticker = doc.createElement('div');
				sticker.className = `zam-st zam-st-${m.kind}${isNew}`;
				sticker.style.cssText = `left:${calc(s.l)};top:${calc(s.t)};font-size:${calc(s.size)};--zam-d:${m.delay};`;
				const glyph = doc.createElement('span');
				glyph.className = 'zam-g';
				glyph.textContent = def.emoji;
				sticker.append(glyph);
				for (const particle of PARTICLES[m.kind] || []) {
					const span = doc.createElement('span');
					span.className = 'zam-p';
					span.textContent = particle;
					sticker.append(span);
				}
				fx.append(sticker);
			}
		}
		if (oldInk) {
			oldInk.remove();
		}
		if (oldFx) {
			oldFx.remove();
		}
		div.append(ink, fx);
	}

	// Shows a markup the user just applied without waiting for the database round trip
	function showNow(reader, entry) {
		prune();
		for (const att of attachments) {
			if (att.reader !== reader) {
				continue;
			}
			if (!att.annotations.some(a => a.id === entry.id)) {
				att.annotations = att.annotations.concat([entry]);
			}
			renderAll(att);
		}
	}

	// ---- pause toggle ----

	function isPaused() {
		return !!Zotero.Prefs.get(PREF_PAUSED, true);
	}

	function applyPaused(att) {
		try {
			Cu.unwaiveXrays(att.win).document.documentElement.classList.toggle('zam-paused', isPaused());
		}
		catch (e) {}
	}

	function setToggleState(button) {
		const paused = isPaused();
		button.textContent = paused ? '💤' : '✨';
		button.title = paused ? str('resume') : str('pause');
		button.setAttribute('aria-label', button.title);
	}

	function togglePaused() {
		Zotero.Prefs.set(PREF_PAUSED, !isPaused(), true);
		prune();
		for (const att of attachments) {
			applyPaused(att);
		}
		for (const reader of Zotero.Reader._readers || []) {
			try {
				for (const button of Array.from(reader._iframeWindow.document.querySelectorAll('.zam-toggle'))) {
					setToggleState(button);
				}
			}
			catch (e) {}
		}
	}

	// ---- reader UI hooks ----

	function createToggle(doc) {
		const button = doc.createElement('button');
		button.className = 'toolbar-button zam-toggle';
		button.style.cssText = `font-family:${EMOJI_FONT};font-size:15px;line-height:1;`;
		setToggleState(button);
		button.addEventListener('click', () => togglePaused());
		return button;
	}

	function onRenderToolbar({ reader, doc, append }) {
		if (reader.type !== 'pdf') {
			return;
		}
		append(createToggle(Cu.unwaiveXrays(doc)));
		attachReader(reader);
	}

	// A PDF opened before the plugin started has its toolbar drawn already:
	// the button goes into the same slot Zotero gives plugins, wrapped the way Zotero wraps it.
	function ensureToggle(reader) {
		const doc = reader._iframeWindow.document;
		const slot = doc.querySelector('.toolbar .end > .custom-sections');
		if (!slot || doc.querySelector('.zam-toggle')) {
			return;
		}
		const section = doc.createElement('div');
		section.className = 'section';
		section.append(createToggle(doc));
		slot.append(section);
	}

	function onRenderSelectionPopup({ reader, doc, params, append }) {
		if (reader.type !== 'pdf') {
			return;
		}
		const annotation = params && Cu.waiveXrays(params).annotation;
		if (!annotation) {
			return;
		}
		const xdoc = Cu.unwaiveXrays(doc);
		const row = xdoc.createElement('div');
		row.className = 'zam-row';
		row.style.cssText = 'display:flex;justify-content:center;gap:2px;padding:2px 4px 4px;';
		for (const def of markups()) {
			const button = xdoc.createElement('button');
			button.className = 'toolbar-button zam-btn';
			button.title = def.label;
			button.setAttribute('aria-label', def.label);
			button.setAttribute('data-tabstop', '1');
			button.textContent = def.emoji;
			button.style.cssText = `width:28px;height:28px;padding:0;font-size:16px;line-height:1;font-family:${EMOJI_FONT};`;
			button.addEventListener('click', (e) => {
				e.preventDefault();
				createMarkup(reader, annotation, def);
			});
			row.append(button);
		}
		append(row);
	}

	// The reader's own highlight/underline switch for selected text; the emoji row follows it
	function textMode(reader) {
		try {
			const state = reader._internalReader && reader._internalReader._state;
			return state && state.textSelectionAnnotationMode === 'underline' ? 'underline' : 'highlight';
		}
		catch (e) {
			return 'highlight';
		}
	}

	function createMarkup(reader, annotation, def) {
		const json = JSON.parse(JSON.stringify(Cu.waiveXrays(annotation)));
		json.type = textMode(reader);
		json.color = def.color;
		json.tags = [{ name: def.tag }];
		let created = null;
		try {
			const internal = reader._internalReader;
			const added = internal._annotationManager.addAnnotation(Cu.cloneInto(json, reader._iframeWindow));
			if (added && added.id) {
				created = { id: added.id, position: JSON.parse(JSON.stringify(added.position)) };
			}
			internal.setSelectedAnnotations(Cu.cloneInto([], reader._iframeWindow));
		}
		catch (e) {
			log(e);
		}
		if (!created) {
			// Public API fallback if the reader internals change
			const attachment = Zotero.Items.get(reader.itemID);
			if (isLockedAttachment(attachment) || isReadOnlyReader(reader)) {
				return;
			}
			json.key = Zotero.DataObjectUtilities.generateKey();
			json.comment = json.comment || '';
			Zotero.Annotations.saveFromJSON(attachment, json).catch(log);
			created = { id: json.key, position: json.position };
		}
		markFresh(created.id);
		showNow(reader, { id: created.id, markup: def.id, position: created.position });
	}

	function onAnnotationContextMenu({ reader, params, append }) {
		if (reader.type !== 'pdf') {
			return;
		}
		const attachment = Zotero.Items.get(reader.itemID);
		const keys = params ? Array.from(Cu.waiveXrays(params).ids || []) : [];
		if (!attachment || !keys.length) {
			return;
		}
		// An annotation still waiting to be saved cannot be checked, so every selected one must be found
		const items = keys.map(key => Zotero.Items.getByLibraryAndKey(attachment.libraryID, key)).filter(Boolean);
		if (items.length !== keys.length || isReadOnlyReader(reader)
			|| !items.every(item => TEXT_TYPES.has(item.annotationType) && !isLockedAnnotation(item))) {
			return;
		}
		// Zotero 10 draws this menu inside the reader, where rows cannot open submenus:
		// the markups go in as one group of their own, the current one checked.
		const current = items.map(item => core.findMarkup(item.getTags()));
		const shared = current.every(m => m === current[0]) ? current[0] : null;
		const rows = markups().map(def => ({
			label: `${def.emoji} ${def.label}`,
			checked: !!shared && shared.id === def.id,
			onCommand: () => setMarkup(items, def),
		}));
		if (current.some(Boolean)) {
			rows.push({ label: str('remove'), onCommand: () => setMarkup(items, null) });
		}
		append(...rows);
	}

	// Zotero's own rule for what may change: nothing in a read-only reader (library not editable,
	// PDF or its parent in the trash), and no annotation that is another member's or external
	// (stored in the PDF by another program, which never syncs and is replaced on import).
	function isLockedAttachment(attachment) {
		return !attachment || !attachment.isEditable() || !!attachment.deleted
			|| !!(attachment.parentItem && attachment.parentItem.deleted);
	}

	function isLockedAnnotation(item) {
		return !item.isEditable() || !!item.annotationIsExternal || isLockedAttachment(item.parentItem);
	}

	function isReadOnlyReader(reader) {
		try {
			const state = reader._internalReader && reader._internalReader._state;
			return !!(state && state.readOnly);
		}
		catch (e) {
			return false;
		}
	}

	async function setMarkup(items, def) {
		try {
			for (const item of items) {
				if (isLockedAnnotation(item)) {
					continue;
				}
				item.setTags(core.withMarkupTag(item.getTags(), def ? def.id : null, uiLang()));
				if (def) {
					item.annotationColor = def.color;
					markFresh(item.key);
				}
				await item.saveTx();
			}
		}
		catch (e) {
			log(e);
		}
	}

	function onRenderSidebarHeader({ reader, doc, params, append }) {
		if (reader.type !== 'pdf') {
			return;
		}
		const annotation = params && Cu.waiveXrays(params).annotation;
		const tags = annotation && annotation.tags ? Array.from(annotation.tags, t => t.name) : [];
		const found = core.findMarkup(tags);
		if (!found) {
			return;
		}
		const def = markups().find(m => m.id === found.id);
		const xdoc = Cu.unwaiveXrays(doc);
		const badge = xdoc.createElement('span');
		badge.className = 'zam-badge';
		badge.textContent = def.emoji;
		badge.title = def.label;
		badge.style.cssText = `font-family:${EMOJI_FONT};font-size:12px;line-height:1;`;
		append(badge);
	}

	return { init, shutdown };
})();
