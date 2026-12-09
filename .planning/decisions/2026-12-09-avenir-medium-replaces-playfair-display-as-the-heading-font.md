# Avenir Medium replaces Playfair Display as the heading font

**Date:** 2026-12-09
**Status:** Accepted

## Context

Headings, course names and rank numerals were set in Playfair Display, a serif loaded from Google Fonts, against DM Sans for everything else. The font was written out in 44 CSS rules across ten files and once more in the share image's canvas code.

On 2026-11-18 the maintainer asked to see Avenir Medium in its place. It was previewed in their local app and they approved it ("Looks great"). On 2026-12-09 they asked for it to ship, with the font file in the repository.

Two facts shaped the implementation:

- Avenir is a commercial font (Monotype). It is not on Google Fonts, so the file has to be served by us, and serving it needs a web licence. The maintainer chose to ship it on the understanding that they hold one; the file came from a font pack they downloaded.
- Only the Medium weight is served. The headings ask for weights 600 and 700, and a browser asked for a bolder face than it has draws a fake bold.

## Options Considered

1. **Keep Playfair Display**
   - Pros: free, no licence question, serif against sans gives headings contrast.
   - Cons: the maintainer prefers Avenir; Playfair's old-style figures made "Top 10" read as "Top IO", which had already forced numbers into the sans font.
2. **Avenir Medium, served from the repository (chosen)**
   - Pros: the look the maintainer chose; one 44 KB woff2 file; no third-party request for the heading font.
   - Cons: needs a web licence; Avenir and DM Sans are both geometric sans fonts, so headings differ from body text by size and weight only.
3. **A free geometric sans close to Avenir (for example Nunito Sans or Jost)**
   - Pros: no licence question.
   - Cons: not what was asked for; not tried.

## Decision

- The heading font is named once, as `--font-display` in `legacy.css` `:root`. Every rule that named Playfair reads the token. The share image's canvas cannot read a CSS variable and keeps its own copy (`DISPLAY` in `features/share/ranking-image.ts`), which must match.
- `--font-display` is `"Avenir", "DM Sans", Arial, sans-serif`.
- One `@font-face` serves `apps/web/public/fonts/Avenir-Medium.woff2` for weights 100 to 900, so every heading is drawn in Medium and never in a fake bold.
- Playfair Display is no longer downloaded from Google Fonts.
- Section titles and the share image's numbers stay in DM Sans. They were moved there because of Playfair's figures; moving them back is a separate choice.

## Consequences

- The licence is the maintainer's responsibility. If it turns out not to cover coursebook.golf, change `--font-display` (and `DISPLAY`) and delete the file: one line each.
- The one italic heading rule (`profile.module.css`) is slanted by the browser, because no Avenir oblique is served.
- A second weight (Heavy or Black for numerals, say) needs its own file, its own `@font-face` and a narrower weight range on the Medium one.
- The browser test that checks every page's `h1` now expects `Avenir`.
