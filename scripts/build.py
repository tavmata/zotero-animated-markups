"""Pack addon/ into dist/animated-markups-<version>.xpi (zip with forward-slash entry names)
and write updates.json, the file Zotero reads to find new versions of the plugin."""
import hashlib
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ADDON = ROOT / "addon"
RELEASES = "https://github.com/tavmata/zotero-animated-markups/releases/download"


# Exactly what Zotero loads; anything else left in addon/ stays out of the package
FILES = (
    "bootstrap.js",
    "content/core.js",
    "content/main.js",
    "content/style.css",
    "icon.svg",
    "manifest.json",
)


def addon_files():
    missing = [name for name in FILES if not (ADDON / name).is_file()]
    if missing:
        raise SystemExit(f"missing from addon/: {', '.join(missing)}")
    return list(FILES)


def main():
    manifest = json.loads((ADDON / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    zotero = manifest["applications"]["zotero"]
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    out = dist / f"animated-markups-{version}.xpi"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as xpi:
        for name in addon_files():
            xpi.write(ADDON / name, name)
    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    updates = {
        "addons": {
            zotero["id"]: {
                "updates": [
                    {
                        "version": version,
                        "update_link": f"{RELEASES}/v{version}/{out.name}",
                        "update_hash": f"sha256:{digest}",
                        "applications": {
                            "zotero": {
                                "strict_min_version": zotero["strict_min_version"],
                                "strict_max_version": zotero["strict_max_version"],
                            }
                        },
                    }
                ]
            }
        }
    }
    (ROOT / "updates.json").write_text(json.dumps(updates, indent=2) + "\n", encoding="utf-8")
    print(f"{out} {out.stat().st_size} bytes, sha256 {digest}")


if __name__ == "__main__":
    main()
