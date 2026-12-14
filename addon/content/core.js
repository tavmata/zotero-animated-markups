/*
 * Animated Markups: pure logic shared by the plugin and the Node tests.
 * No Zotero or DOM access here.
 */
(function (root, factory) {
	const api = factory();
	if (typeof module === 'object' && module.exports) {
		module.exports = api;
	}
	else {
		root.AnimatedMarkupsCore = api;
	}
})(this, function () {
	'use strict';

	const MARKUPS = Object.freeze([
		{ id: 'rainbow', emoji: '🌈', tag: 'rainbow 🌈', color: '#a28ae5', label: 'Rainbow' },
		{ id: 'wrong', emoji: '❌', tag: 'wrong ❌', color: '#ff6666', label: 'Wrong' },
		{ id: 'right', emoji: '✅', tag: 'right ✅', color: '#5fb236', label: 'Right' },
		{ id: 'confused', emoji: '❓', tag: "I didn't understand ❓", color: '#2ea8e5', label: "I didn't understand" },
		{ id: 'love', emoji: '❤️', tag: 'I love this ❤️', color: '#e56eee', label: 'I love this' },
		{ id: 'important', emoji: '‼️', tag: 'super duper important ‼️', color: '#f19837', label: 'This is super duper important' },
	].map(m => Object.freeze(m)));

	// Names that follow Zotero's interface language. Only the rainbow changes:
	// the other five keep their English names in every language.
	const TRANSLATIONS = Object.freeze({
		pt: Object.freeze({ rainbow: Object.freeze({ tag: 'arco-íris 🌈', label: 'Arco-íris' }) }),
	});

	const BY_LANG = new Map();

	// The six markups named for a language ('pt' or 'en'); any other language gets the English names.
	function markupsFor(lang) {
		const words = Object.prototype.hasOwnProperty.call(TRANSLATIONS, lang) ? TRANSLATIONS[lang] : null;
		if (!words) {
			return MARKUPS;
		}
		if (!BY_LANG.has(lang)) {
			BY_LANG.set(lang, Object.freeze(MARKUPS.map(m => (words[m.id] ? Object.freeze(Object.assign({}, m, words[m.id])) : m))));
		}
		return BY_LANG.get(lang);
	}

	const STICKER_SCALE = 1.05;
	const STICKER_MIN = 9;
	const STICKER_MAX = 24;
	const DELAY_SPAN = 300; // hundredths of a second: delays fall in [0, 3)

	function normalizeTag(name) {
		return String(name)
			.normalize('NFC')
			.replace(/\uFE0F/g, '')
			.replace(/[‘’]/g, "'")
			.replace(/\s+/g, ' ')
			.trim()
			.toLowerCase();
	}

	// Normalized tag text -> markup
	const LOOKUP = new Map();
	for (const markup of MARKUPS) {
		LOOKUP.set(normalizeTag(markup.tag), markup);
		LOOKUP.set(normalizeTag(markup.emoji), markup);
	}
	// A tag written in any language is recognized in every language
	for (const words of Object.values(TRANSLATIONS)) {
		for (const [id, word] of Object.entries(words)) {
			LOOKUP.set(normalizeTag(word.tag), MARKUPS.find(m => m.id === id));
		}
	}

	function tagText(tag) {
		if (tag && typeof tag === 'object') {
			return tag.name !== undefined ? tag.name : tag.tag;
		}
		return tag;
	}

	function isMarkupTag(name) {
		return LOOKUP.has(normalizeTag(name));
	}

	function findMarkup(tags) {
		if (!tags || !tags.length) {
			return null;
		}
		const found = new Set();
		for (const tag of tags) {
			const text = tagText(tag);
			if (text !== undefined && text !== null) {
				const markup = LOOKUP.get(normalizeTag(text));
				if (markup) {
					found.add(markup);
				}
			}
		}
		return MARKUPS.find(m => found.has(m)) || null;
	}

	function withMarkupTag(tags, markupId, lang) {
		let markup = null;
		if (markupId) {
			markup = markupsFor(lang).find(m => m.id === markupId);
			if (!markup) {
				throw new Error(`Unknown markup: ${markupId}`);
			}
		}
		const kept = tags.filter(t => !isMarkupTag(t.tag)).map(t => Object.assign({}, t));
		if (markup) {
			kept.push({ tag: markup.tag });
		}
		return kept;
	}

	function applyTransform(p, m) {
		return [p[0] * m[0] + p[1] * m[2] + m[4], p[0] * m[1] + p[1] * m[3] + m[5]];
	}

	function viewRect(rect, m) {
		const a = applyTransform([rect[0], rect[1]], m);
		const b = applyTransform([rect[2], rect[3]], m);
		return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
	}

	function rectsOnPage(position, pageIndex) {
		if (!position) {
			return null;
		}
		if (position.pageIndex === pageIndex && Array.isArray(position.rects)) {
			return position.rects;
		}
		if (Array.isArray(position.nextPageRects) && position.pageIndex + 1 === pageIndex) {
			return position.nextPageRects;
		}
		return null;
	}

	function hashString(s) {
		let h = 0x811c9dc5;
		for (let i = 0; i < s.length; i++) {
			h ^= s.charCodeAt(i);
			h = Math.imul(h, 0x01000193);
		}
		return h >>> 0;
	}

	function hashDelay(id) {
		return (hashString(String(id)) % DELAY_SPAN) / 100;
	}

	function r3(value) {
		return Math.round(value * 1000) / 1000;
	}

	function clamp(value, min, max) {
		return Math.min(max, Math.max(min, value));
	}

	function endsOnPage(position, pageIndex) {
		if (Array.isArray(position.nextPageRects) && position.nextPageRects.length) {
			return position.pageIndex + 1 === pageIndex;
		}
		return position.pageIndex === pageIndex;
	}

	function layoutAnnotation(annotation, pageIndex, transform, scale) {
		const pdfRects = rectsOnPage(annotation.position, pageIndex);
		if (!pdfRects || !pdfRects.length) {
			return null;
		}
		const rects = [];
		for (const rect of pdfRects) {
			const [l, t, r, b] = viewRect(rect, transform);
			const box = { l: r3(l / scale), t: r3(t / scale), w: r3((r - l) / scale), h: r3((b - t) / scale) };
			if (box.w > 0 && box.h > 0) {
				rects.push(box);
			}
		}
		if (!rects.length) {
			return null;
		}
		let sticker = null;
		if (endsOnPage(annotation.position, pageIndex)) {
			const last = rects[rects.length - 1];
			const size = r3(clamp(last.h * STICKER_SCALE, STICKER_MIN, STICKER_MAX));
			sticker = { l: r3(last.l + last.w - 0.3 * size), t: r3(last.t - 0.75 * size), size };
		}
		return { id: annotation.id, kind: annotation.markup, rects, sticker, delay: hashDelay(annotation.id) };
	}

	function buildPageModel(annotations, pageIndex, transform, scale) {
		const model = [];
		for (const annotation of annotations) {
			const layout = layoutAnnotation(annotation, pageIndex, transform, scale);
			if (layout) {
				model.push(layout);
			}
		}
		return model;
	}

	return {
		MARKUPS,
		markupsFor,
		normalizeTag,
		findMarkup,
		isMarkupTag,
		withMarkupTag,
		applyTransform,
		viewRect,
		rectsOnPage,
		hashString,
		hashDelay,
		layoutAnnotation,
		buildPageModel,
	};
});
