# learn.hulacon.org

Interactive tutorials from the lab, served by GitHub Pages at [learn.hulacon.org](https://learn.hulacon.org). The landing page is a menu; each tutorial lives in its own folder here and at its own address on the site.

| Tutorial | Address | Source |
|---|---|---|
| fMRI basics: from brain structure to activity over time | `/fmri-basics/` | [`tutorials/fmri-basics/`](tutorials/fmri-basics/) |
| From stimulus features to brain activity | `/brainfeatures/` | [`tutorials/brainfeatures/`](tutorials/brainfeatures/) |

## Layout

| Path | What |
|---|---|
| `site/index.html` | The landing page. The build puts one card per tutorial at its `TUTORIALS` marker. |
| `site/_header.html`, `site/_footer.html`, `site/assets/chrome.css` | The header and footer the build adds to every page, the menu's and each tutorial's. Colours and type follow the lab site, hulacon.org. |
| `tutorials/<slug>/` | One tutorial: its pages, build scripts, tests and README. Served at `/<slug>/`. |
| `tutorials/<slug>/tutorial.json` | What the menu shows for it: title, summary, tags, pages. |
| `build/make_site.py` | Builds every tutorial and the menu into one folder. |
| `.github/workflows/pages.yml` | On every push to `main`: build, test, deploy. |

## Build locally

```sh
python3 build/make_site.py _site                 # everything (downloads the tutorials' media)
python3 build/make_site.py _site --menu-only     # just the landing page
python3 -m http.server -d _site                  # then open http://localhost:8000
```

## Add a tutorial

1. Make `tutorials/<slug>/`. The slug becomes the address, so keep it short and lowercase.
2. Put the pages in `tutorials/<slug>/web/`, with an `index.html`. A tutorial that is only static files needs nothing more: the folder is copied to the site as it is.
3. If it needs a build step or has tests, add an executable `tutorials/<slug>/build.sh` instead. It gets one argument, the output folder, and must leave an `index.html` there. If it exits with an error, the deploy stops.
4. Add `tutorials/<slug>/tutorial.json`:

   ```json
   {
     "title": "Shown as the card's heading",
     "summary": "One or two sentences on what the learner will do.",
     "tags": ["optional", "labels"],
     "order": 20,
     "pages": [
       {"title": "First page", "href": "index.html", "blurb": "Optional line under the title."}
     ]
   }
   ```

   Cards are sorted by `order`. Add `"draft": true` to keep a tutorial off the site while it is being written. `build/make_site.py` documents the remaining fields.
5. Use relative links inside the tutorial. The site header (links to the menu and the lab website) and footer are added to every page by the build, so a tutorial does not need its own. For a matching look, use the lab's colours and fonts: `tutorials/brainfeatures/web/` has a working set of CSS variables to copy.

## License

Code and text: MIT, in `LICENSE`. Some tutorials include third-party data or media under other terms; each tutorial's README lists them.
