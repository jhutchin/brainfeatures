# learn.hulacon.org

Interactive tutorials from the lab, served by GitHub Pages at [learn.hulacon.org](https://learn.hulacon.org). The landing page is a menu; each tutorial lives in its own folder here and at its own address on the site.

| Tutorial | Address | Source |
|---|---|---|
| From stimulus features to brain activity | `/brainfeatures/` | [`tutorials/brainfeatures/`](tutorials/brainfeatures/) |

## Layout

| Path | What |
|---|---|
| `site/index.html` | The landing page. The build puts one card per tutorial at its `TUTORIALS` marker. |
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
5. Use relative links inside the tutorial, and `../` to link back to the menu.

## License

Code and text: MIT, in `LICENSE`. Some tutorials include third-party data or media under other terms; each tutorial's README lists them.
