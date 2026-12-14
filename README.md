# Animated Markups for Zotero

A Zotero 10 plugin that adds six animated markups to PDF highlights.

[Leia em português](README.pt-BR.md)

![The six markups in Zotero's PDF reader](screenshots/zotero-claro.png)

| Markup | What happens in the PDF |
|---|---|
| 🌈 Rainbow | a rainbow background drifts slowly across the passage |
| ❌ Wrong | each line of the passage is struck through and the ❌ shakes now and then |
| ✅ Right | the ✅ hops now and then |
| ❓ I didn't understand | a wavy underline runs under the text and the ❓ tilts, giving off little question marks |
| ❤️ I love this | the ❤️ beats like a heart and gives off little hearts |
| ‼️ This is super duper important | the passage gets a pulsing orange glow, with ‼️ and ✨ sparks |

## How to use

- Select text in a PDF. The popup that appears has a row with the six emoji: click one and the selection becomes a highlight with that markup.
- To change or remove a markup, right-click the highlight: the six markups appear in the menu, the current one with a ✓, followed by **Remove markup**.
- The ✨ button in the reader toolbar pauses every animation and turns into 💤. Click it again to resume.
- If animations are turned off in the system (on Windows: Settings › Accessibility › Visual effects › Animation effects), the markups appear without motion.

## How a markup is stored

Each markup is an ordinary Zotero highlight with a fixed tag and color. That is why it syncs, shows up in the tag selector and exports like any other highlight. The animation only shows in Zotero desktop with this plugin installed; on mobile or on zotero.org you see the colored highlight with its tag.

| Markup | Tag | Color |
|---|---|---|
| Rainbow | `rainbow 🌈` | purple `#a28ae5` |
| Wrong | `wrong ❌` | red `#ff6666` |
| Right | `right ✅` | green `#5fb236` |
| I didn't understand | `I didn't understand ❓` | blue `#2ea8e5` |
| I love this | `I love this ❤️` | magenta `#e56eee` |
| This is super duper important | `super duper important ‼️` | orange `#f19837` |

You can also add a markup from the sidebar: give a highlight the markup's tag, or just its emoji (❤️, for example), and the effect appears. Case and extra spaces don't matter.

When Zotero runs in Portuguese, the rainbow is called Arco-íris and new rainbow markups get the tag `arco-íris 🌈`. Both tags work in any language.

## Install

1. Download `animated-markups-1.0.1.xpi` from the [latest release](https://github.com/tavmata/zotero-animated-markups/releases/latest).
2. In Zotero, open **Tools › Plugins**.
3. Drag the `.xpi` file onto the Plugins window. Or click the gear at the top of the window, choose **Install Plugin From File…** and pick the file.

Zotero checks for new versions of the plugin on its own.

## Uninstall

In **Tools › Plugins**, disable or remove Animated Markups. The highlights stay in Zotero with their colors and tags; only the animation goes away.

## Why it's lightweight

- No dependencies: three code files and one stylesheet, about 13 KB zipped.
- The animations only change position, scale and opacity, which the graphics card handles without repainting the page.
- Nothing runs on a timer: the plugin only works when Zotero draws a page or a highlight changes.
- Effects only exist on pages already drawn on screen.

## Limitations

- Works in the PDF reader only, not in EPUBs or web snapshots.
- Tested on Windows with Zotero 10.0.10.
- The plugin uses internal parts of Zotero's PDF reader, so a future Zotero version may require a plugin update.

## Development

- Logic tests: `node --test test/`
- Build the `.xpi` into `dist/` and refresh `updates.json`: `python scripts/build.py`

## License

[MIT](LICENSE)
