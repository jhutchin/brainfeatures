"""Assemble the whole site (learn.hulacon.org) in OUT_DIR.

The site is a menu of tutorials. Each tutorial is a folder tutorials/<slug>/ and
is served at /<slug>/. A folder is a tutorial if it holds a tutorial.json:

    title, summary   shown on its card in the menu
    tags             optional short labels on the card
    order            optional number; cards are sorted by it, then by title
    start            optional page the card's button opens (default: the folder's index)
    pages            optional list of {title, href, blurb} shown on the card;
                     hrefs are relative to the tutorial's own folder
    root_redirects   optional list of file names that used to live at the site
                     root; each becomes a redirect to the same name in /<slug>/
    draft            optional true: build nothing and leave it off the menu

How its pages are built:
    tutorials/<slug>/build.sh OUT   if present, it is run and must fill OUT
                                    (run its own tests there; a failure stops the build)
    tutorials/<slug>/web/           otherwise this folder is copied as it is

The menu itself is site/index.html, with one card per tutorial put in at the
TUTORIALS marker.

Run:  python3 build/make_site.py _site                 # everything
      python3 build/make_site.py _site --only SLUG     # the menu and one tutorial
      python3 build/make_site.py _site --menu-only     # just the menu, for a quick look
"""

import argparse
import json
import shutil
import subprocess
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MARKER = "<!-- TUTORIALS:"


def load_tutorials():
    found = []
    for meta in sorted((ROOT / "tutorials").glob("*/tutorial.json")):
        t = json.loads(meta.read_text())
        for key in ("title", "summary"):
            if not t.get(key):
                sys.exit(f"{meta.relative_to(ROOT)}: missing {key!r}")
        t["slug"] = meta.parent.name
        t["dir"] = meta.parent
        if not t.get("draft"):
            found.append(t)
    return sorted(found, key=lambda t: (t.get("order", 1000), t["title"]))


def build_tutorial(t, out):
    dest = out / t["slug"]
    script = t["dir"] / "build.sh"
    if script.exists():
        dest.mkdir(parents=True, exist_ok=True)
        subprocess.run([str(script), str(dest.resolve())], check=True)
    elif (t["dir"] / "web").is_dir():
        shutil.copytree(t["dir"] / "web", dest, dirs_exist_ok=True)
    else:
        sys.exit(f"tutorials/{t['slug']}: needs a build.sh or a web/ folder")
    if not (dest / "index.html").exists():
        sys.exit(f"tutorials/{t['slug']}: the build left no index.html in {dest}")


def redirect(target):
    t = escape(target, quote=True)
    return (
        '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        f'<title>This page has moved</title>\n<link rel="canonical" href="{t}">\n'
        f'<meta http-equiv="refresh" content="0; url={t}">\n'
        # keep any #fragment or ?query the old link carried
        f'<script>location.replace("{t}" + location.search + location.hash);</script>\n'
        f'</head>\n<body>\n<p>This page has moved to <a href="{t}">{t}</a>.</p>\n</body>\n</html>\n'
    )


def card(t):
    slug = t["slug"]
    start = f"{slug}/{t.get('start', '')}"
    rows = [f'    <article class="card" id="{escape(slug, quote=True)}">']
    if t.get("tags"):
        tags = "".join(f"<li>{escape(x)}</li>" for x in t["tags"])
        rows.append(f'      <ul class="tags" aria-label="Topics">{tags}</ul>')
    rows.append(f'      <h3><a href="{escape(start, quote=True)}">{escape(t["title"])}</a></h3>')
    rows.append(f'      <p class="summary">{escape(t["summary"])}</p>')
    pages = t.get("pages") or []
    if pages:
        rows.append('      <ol class="pages">')
        for i, p in enumerate(pages, 1):
            href = escape(f"{slug}/{p['href']}", quote=True)
            blurb = f'<span class="b">{escape(p["blurb"])}</span>' if p.get("blurb") else ""
            rows.append(f'        <li><a href="{href}"><span class="n">{i}</span>'
                        f'<span class="t">{escape(p["title"])}</span>{blurb}</a></li>')
        rows.append("      </ol>")
    rows.append(f'      <a class="start" href="{escape(start, quote=True)}" '
                f'aria-label="Start: {escape(t["title"], quote=True)}">Start →</a>')
    rows.append("    </article>")
    return "\n".join(rows)


def write_menu(tutorials, out):
    lines = (ROOT / "site" / "index.html").read_text().splitlines()
    at = [i for i, line in enumerate(lines) if line.lstrip().startswith(MARKER)]
    if len(at) != 1:
        sys.exit("site/index.html: expected exactly one TUTORIALS marker line")
    lines[at[0]] = "\n".join(card(t) for t in tutorials)
    (out / "index.html").write_text("\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out_dir", nargs="?", default="_site")
    ap.add_argument("--only", metavar="SLUG", help="build the menu and this one tutorial")
    ap.add_argument("--menu-only", action="store_true", help="build the menu and redirects, no tutorials")
    args = ap.parse_args()
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)

    tutorials = load_tutorials()
    if not tutorials:
        sys.exit("no tutorials found (tutorials/<slug>/tutorial.json)")
    if args.only and args.only not in [t["slug"] for t in tutorials]:
        sys.exit(f"no tutorial called {args.only!r}")

    taken = {"index.html": "the menu"}
    for t in tutorials:
        if not args.menu_only and args.only in (None, t["slug"]):
            build_tutorial(t, out)
        for name in t.get("root_redirects", []):
            if name in taken or (out / name).is_dir():
                sys.exit(f"tutorials/{t['slug']}: root redirect {name!r} is already used by {taken.get(name, 'a folder')}")
            taken[name] = t["slug"]
            (out / name).write_text(redirect(f"{t['slug']}/{name}"))

    write_menu(tutorials, out)
    (out / ".nojekyll").write_text("")
    print(f"site written to {out}: the menu and {len(tutorials)} tutorial(s): " + ", ".join(t["slug"] for t in tutorials))


if __name__ == "__main__":
    main()
