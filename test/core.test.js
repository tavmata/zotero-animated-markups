'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const core = require(path.join(__dirname, '..', 'addon', 'content', 'core.js'));

// pdf.js-style viewport transform: 150% zoom on a US Letter page (792 pt high)
const T = [1.5, 0, 0, -1.5, 0, 1188];

test('MARKUPS lists the six markups in order with fixed emoji, tags, colors and labels', () => {
	assert.deepEqual(core.MARKUPS.map(m => [m.id, m.emoji, m.tag, m.color, m.label]), [
		['rainbow', '🌈', 'rainbow 🌈', '#a28ae5', 'Rainbow'],
		['wrong', '❌', 'wrong ❌', '#ff6666', 'Wrong'],
		['right', '✅', 'right ✅', '#5fb236', 'Right'],
		['confused', '❓', "I didn't understand ❓", '#2ea8e5', "I didn't understand"],
		['love', '❤️', 'I love this ❤️', '#e56eee', 'I love this'],
		['important', '‼️', 'super duper important ‼️', '#f19837', 'This is super duper important'],
	]);
});

test('markupsFor("pt") names the rainbow Arco-íris and keeps the other five as they are', () => {
	assert.deepEqual(core.markupsFor('pt').map(m => [m.id, m.emoji, m.tag, m.color, m.label]), [
		['rainbow', '🌈', 'arco-íris 🌈', '#a28ae5', 'Arco-íris'],
		['wrong', '❌', 'wrong ❌', '#ff6666', 'Wrong'],
		['right', '✅', 'right ✅', '#5fb236', 'Right'],
		['confused', '❓', "I didn't understand ❓", '#2ea8e5', "I didn't understand"],
		['love', '❤️', 'I love this ❤️', '#e56eee', 'I love this'],
		['important', '‼️', 'super duper important ‼️', '#f19837', 'This is super duper important'],
	]);
});

test('markupsFor falls back to the English names for any other language', () => {
	for (const lang of ['en', 'de', undefined]) {
		assert.deepEqual(core.markupsFor(lang).map(m => [m.id, m.tag, m.label]), core.MARKUPS.map(m => [m.id, m.tag, m.label]), String(lang));
	}
});

test('normalizeTag folds case, spacing, curly apostrophes and the emoji variation selector', () => {
	assert.equal(core.normalizeTag('  I  Didn’t   understand ❓️ '), "i didn't understand ❓");
});

test('findMarkup matches canonical tags given as strings', () => {
	assert.equal(core.findMarkup(['wrong ❌']).id, 'wrong');
	assert.equal(core.findMarkup(['arco-íris 🌈']).id, 'rainbow');
});

test('findMarkup accepts reader tags {name} and item tags {tag}', () => {
	assert.equal(core.findMarkup([{ name: 'right ✅', color: '' }]).id, 'right');
	assert.equal(core.findMarkup([{ tag: 'I love this ❤️', type: 0 }]).id, 'love');
});

test('findMarkup ignores case', () => {
	assert.equal(core.findMarkup(['WRONG ❌']).id, 'wrong');
	assert.equal(core.findMarkup(['Arco-Íris 🌈']).id, 'rainbow');
});

test('findMarkup accepts the bare emoji, with or without U+FE0F', () => {
	assert.equal(core.findMarkup(['🌈']).id, 'rainbow');
	assert.equal(core.findMarkup(['❓']).id, 'confused');
	assert.equal(core.findMarkup(['❤']).id, 'love');
	assert.equal(core.findMarkup(['‼']).id, 'important');
	assert.equal(core.findMarkup(['I love this ❤']).id, 'love');
});

test('findMarkup accepts a curly apostrophe and extra spaces', () => {
	assert.equal(core.findMarkup(['I didn’t understand ❓']).id, 'confused');
	assert.equal(core.findMarkup(['  super   duper important ‼️ ']).id, 'important');
});

test('findMarkup returns null for unrelated or empty tags', () => {
	assert.equal(core.findMarkup(['important', 'love', 'right']), null);
	assert.equal(core.findMarkup([]), null);
	assert.equal(core.findMarkup(undefined), null);
});

test('findMarkup picks the first markup in table order when several are present', () => {
	assert.equal(core.findMarkup(['I love this ❤️', 'wrong ❌']).id, 'wrong');
});

test('isMarkupTag tells markup tags from ordinary ones', () => {
	assert.equal(core.isMarkupTag('right ✅'), true);
	assert.equal(core.isMarkupTag('✅'), true);
	assert.equal(core.isMarkupTag('right'), false);
});

test('withMarkupTag replaces markup tags and keeps the others untouched', () => {
	const tags = [{ tag: 'methods', type: 1 }, { tag: 'wrong ❌' }, { tag: '❓' }];
	assert.deepEqual(core.withMarkupTag(tags, 'right'), [{ tag: 'methods', type: 1 }, { tag: 'right ✅' }]);
	assert.deepEqual(tags, [{ tag: 'methods', type: 1 }, { tag: 'wrong ❌' }, { tag: '❓' }], 'input not mutated');
});

test('findMarkup knows the rainbow by its English and by its Portuguese name', () => {
	assert.equal(core.findMarkup(['rainbow 🌈']).id, 'rainbow');
	assert.equal(core.findMarkup(['Rainbow 🌈']).id, 'rainbow');
	assert.equal(core.findMarkup(['arco-íris 🌈']).id, 'rainbow');
	assert.equal(core.isMarkupTag('rainbow'), false);
});

test('withMarkupTag writes the rainbow tag in the given language and drops either name', () => {
	assert.deepEqual(core.withMarkupTag([{ tag: 'methods' }], 'rainbow', 'pt'), [{ tag: 'methods' }, { tag: 'arco-íris 🌈' }]);
	assert.deepEqual(core.withMarkupTag([{ tag: 'methods' }], 'rainbow', 'en'), [{ tag: 'methods' }, { tag: 'rainbow 🌈' }]);
	assert.deepEqual(core.withMarkupTag([{ tag: 'methods' }], 'rainbow'), [{ tag: 'methods' }, { tag: 'rainbow 🌈' }]);
	assert.deepEqual(core.withMarkupTag([{ tag: 'arco-íris 🌈' }], 'love', 'en'), [{ tag: 'I love this ❤️' }]);
	assert.deepEqual(core.withMarkupTag([{ tag: 'rainbow 🌈' }], null, 'pt'), []);
});

test('withMarkupTag with null removes every markup tag', () => {
	assert.deepEqual(core.withMarkupTag([{ tag: 'methods', type: 1 }, { tag: 'wrong ❌' }], null), [{ tag: 'methods', type: 1 }]);
});

test('withMarkupTag rejects an unknown markup id', () => {
	assert.throws(() => core.withMarkupTag([], 'sparkly'), /Unknown markup/);
});

test('applyTransform maps a PDF point through a viewport transform', () => {
	assert.deepEqual(core.applyTransform([72, 700], T), [108, 138]);
});

test('viewRect returns a min/max normalized view rectangle', () => {
	assert.deepEqual(core.viewRect([72, 700, 300, 712], T), [108, 120, 450, 138]);
});

test('rectsOnPage picks rects, nextPageRects or nothing', () => {
	const pos = { pageIndex: 3, rects: [[1, 2, 3, 4]], nextPageRects: [[5, 6, 7, 8]] };
	assert.deepEqual(core.rectsOnPage(pos, 3), [[1, 2, 3, 4]]);
	assert.deepEqual(core.rectsOnPage(pos, 4), [[5, 6, 7, 8]]);
	assert.equal(core.rectsOnPage(pos, 5), null);
	assert.equal(core.rectsOnPage({ pageIndex: 3, rects: [[1, 2, 3, 4]] }, 4), null);
	assert.equal(core.rectsOnPage(undefined, 0), null);
});

test('layoutAnnotation converts one line into point units with a sticker at its end', () => {
	const ann = { id: 'ABCD1234', markup: 'love', position: { pageIndex: 0, rects: [[72, 700, 300, 712]] } };
	const out = core.layoutAnnotation(ann, 0, T, 1.5);
	assert.equal(out.id, 'ABCD1234');
	assert.equal(out.kind, 'love');
	assert.deepEqual(out.rects, [{ l: 72, t: 80, w: 228, h: 12 }]);
	assert.deepEqual(out.sticker, { l: 296.22, t: 70.55, size: 12.6 });
	assert.equal(out.delay, core.hashDelay('ABCD1234'));
});

test('layoutAnnotation clamps the sticker size', () => {
	const flat = [1, 0, 0, -1, 0, 792];
	const tiny = core.layoutAnnotation({ id: 'a', markup: 'right', position: { pageIndex: 0, rects: [[72, 700, 300, 704]] } }, 0, flat, 1);
	const huge = core.layoutAnnotation({ id: 'b', markup: 'right', position: { pageIndex: 0, rects: [[72, 600, 300, 700]] } }, 0, flat, 1);
	assert.equal(tiny.sticker.size, 9);
	assert.equal(huge.sticker.size, 24);
});

test('layoutAnnotation two-page: rects on both pages, sticker only where the highlight ends', () => {
	const ann = { id: 'K2', markup: 'wrong', position: { pageIndex: 0, rects: [[72, 100, 500, 112]], nextPageRects: [[72, 700, 200, 712]] } };
	const first = core.layoutAnnotation(ann, 0, T, 1.5);
	const second = core.layoutAnnotation(ann, 1, T, 1.5);
	assert.deepEqual(first.rects, [{ l: 72, t: 680, w: 428, h: 12 }]);
	assert.equal(first.sticker, null);
	assert.deepEqual(second.rects, [{ l: 72, t: 80, w: 128, h: 12 }]);
	assert.notEqual(second.sticker, null);
});

test('layoutAnnotation returns null for another page or zero-area rects', () => {
	const ann = { id: 'X', markup: 'right', position: { pageIndex: 0, rects: [[72, 700, 300, 712]] } };
	assert.equal(core.layoutAnnotation(ann, 5, T, 1.5), null);
	assert.equal(core.layoutAnnotation({ id: 'Z', markup: 'right', position: { pageIndex: 0, rects: [[10, 10, 10, 20]] } }, 0, T, 1.5), null);
});

test('hashString is 32-bit FNV-1a', () => {
	assert.equal(core.hashString(''), 0x811c9dc5);
	assert.equal(core.hashString('a'), 0xe40c292c);
});

test('hashDelay is deterministic, within [0, 3) and has two decimals', () => {
	const d = core.hashDelay('ABCD1234');
	assert.equal(core.hashDelay('ABCD1234'), d);
	assert.ok(d >= 0 && d < 3);
	assert.equal(Number(d.toFixed(2)), d);
	assert.notEqual(core.hashDelay('A'), core.hashDelay('B'));
});

test('buildPageModel keeps only annotations drawn on the page', () => {
	const anns = [
		{ id: 'ON', markup: 'love', position: { pageIndex: 0, rects: [[72, 700, 300, 712]] } },
		{ id: 'ZERO', markup: 'right', position: { pageIndex: 0, rects: [[10, 10, 10, 20]] } },
		{ id: 'OTHER', markup: 'rainbow', position: { pageIndex: 2, rects: [[72, 700, 300, 712]] } },
	];
	assert.deepEqual(core.buildPageModel(anns, 0, T, 1.5).map(m => m.id), ['ON']);
});

// ---- 1.0.1 ----

const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const ADDON = path.join(__dirname, '..', 'addon');

test('core.js writes the variation selector U+FE0F as an escape in its regular expressions', () => {
	const source = fs.readFileSync(path.join(ADDON, 'content', 'core.js'), 'utf8');
	const regexLines = source.split('\n').filter(line => /\.replace\(\//.test(line));
	assert.ok(regexLines.length > 0);
	assert.deepEqual(regexLines.filter(line => line.includes('️')), []);
	assert.equal(core.isMarkupTag('I love this ❤️'), true);
	assert.equal(core.isMarkupTag('I love this ❤'), true);
});

function loadBootstrap() {
	const cleared = [];
	const sandbox = {
		Services: { prefs: { clearUserPref: name => cleared.push(name) } },
		Zotero: {},
		ADDON_UNINSTALL: 6,
		ADDON_UPGRADE: 7,
		ADDON_DOWNGRADE: 8,
	};
	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(path.join(ADDON, 'bootstrap.js'), 'utf8'), sandbox);
	return { sandbox, cleared };
}

test('uninstalling the plugin removes its pause preference', () => {
	const { sandbox, cleared } = loadBootstrap();
	sandbox.uninstall({ id: 'animated-markups@kich.dev.br' }, sandbox.ADDON_UNINSTALL);
	assert.deepEqual(cleared, ['extensions.animated-markups.paused']);
});

test('an update or downgrade keeps the pause preference', () => {
	const { sandbox, cleared } = loadBootstrap();
	sandbox.uninstall({}, sandbox.ADDON_UPGRADE);
	sandbox.uninstall({}, sandbox.ADDON_DOWNGRADE);
	assert.deepEqual(cleared, []);
});

test('build.py packs only the plugin files, never a stray file left in addon/', () => {
	const stray = path.join(ADDON, 'content', 'notes.tmp');
	fs.writeFileSync(stray, 'scratch');
	try {
		const script = 'import sys; sys.path.insert(0, sys.argv[1]); import build; print("\\n".join(build.addon_files()))';
		const listed = execFileSync('python', ['-I', '-c', script, path.join(__dirname, '..', 'scripts')], { encoding: 'utf8' }).trim().split(/\r?\n/);
		assert.deepEqual(listed, ['bootstrap.js', 'content/core.js', 'content/main.js', 'content/style.css', 'icon.svg', 'manifest.json']);
	}
	finally {
		fs.unlinkSync(stray);
	}
});
