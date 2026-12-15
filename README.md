# endofjournal.com

A reader for Adam's handwritten journal from India, made from flatbed scans of every page.

## Adding pages

1. Scan spreads into `scans/` (600 dpi TIFF, journal sideways, as before).
2. Cut out, straighten and split them into pages:
   `python tools/process_scans.py`
   It only processes new or changed scans, and prints a warning if a page was clipped.
3. Add the new pages to `content/transcript.json`: one entry per page, with the
   circled page number, any date headings, the typed text, and the same words split
   into the handwritten lines (`lines`), which the typed view follows line for line.
   There, a tab starts an indented line, two tabs one set in the middle of the space
   left on the page, and `__words__` are underlined. The page number is
   what puts a spread in its place, so a missed spread scanned later still lands
   in the right spot. A later scan of the same page replaces the earlier one.
4. Rebuild the website:
   `python tools/build_site.py`
   It lists any page numbers that have not been scanned yet.

`content/journal.json` holds the route (the page on which Adam
reaches each place), which the contents and the bottom rail use.

## Looking at it

`python -m http.server 8417 --directory docs`, then open http://localhost:8417.

## Publishing

`docs/` is the whole website: plain HTML, CSS, JavaScript and images, no build
service needed. GitHub Pages publishes it from the `main` branch's `/docs` folder,
so pushing to `main` updates endofjournal.com. `docs/CNAME` names the domain and
`docs/.nojekyll` tells Pages to serve the files as they are. Any other static host
can serve the folder unchanged.

## Installing it, and reading offline

Browsers offer to install the site as an app because of `docs/manifest.webmanifest`;
the page has no install button of its own. Once installed, `docs/offline.js` saves the
whole journal (97 MB on a computer or tablet, 27 MB on a phone) and `docs/sw.js` answers
from that copy. Ordinary visitors download nothing extra. The app checks for a newer
version each time it is opened with a connection, and fetches only what changed: it
goes by the `?v=` on each file, so raise the number in `index.html` after editing a
script or the stylesheet. The build does this for the page images.

`scans/` and `processed/` stay out of git (see `.gitignore`); keep the TIFFs backed up
somewhere, since everything else can be rebuilt from them.
