# Nunito Sans Medium replaces Playfair Display as the heading font

**Date:** 2026-12-09
**Status:** Accepted

## Context

Headings, course names and rank numerals were set in Playfair Display, a serif loaded from Google Fonts, against DM Sans for everything else. The font was written out in 44 CSS rules across ten files and once more in the share image's canvas code.

On 2026-11-18 the maintainer asked to see Avenir Medium in its place, previewed it in the local app and liked it. Avenir is a commercial Monotype font. The copy used for the preview was a free download, not a licensed one, so it cannot be served from coursebook.golf. On 2026-12-09 the maintainer asked for the closest free font instead, and for an issue to track licensing Avenir later.

Six free fonts were set beside Avenir Medium in the local app, at the same weight and with the app's own heading text: Nunito Sans, Figtree, Albert Sans, Mulish, Jost and Montserrat.

## Options Considered

1. **Keep Playfair Display**
   - Pros: nothing to change.
   - Cons: the maintainer prefers the Avenir look; Playfair's old-style figures made "Top 10" read as "Top IO".
2. **Avenir Medium**
   - Pros: the look the maintainer chose.
   - Cons: needs a web licence we do not have. Tracked in the Avenir issue.
3. **Nunito Sans Medium (chosen)**
   - Pros: SIL Open Font License; the same letter shapes as Avenir (two-storey "a", one-storey "g") and almost the same line width (101% of Avenir's on a long course name); the usual pick of font-comparison sites.
   - Cons: its lowercase is slightly taller than Avenir's.
4. **Figtree**
   - Pros: closest letter widths of the six (99%).
   - Cons: rounder and more modern in feel.
5. **Albert Sans, Mulish, Jost, Montserrat**
   - Cons: plainer (Albert Sans), a one-storey "a" (Mulish), visibly heavier at the same weight (Jost), 11% wider so course names wrap sooner (Montserrat).

## Decision

- The heading font is named once, as `--font-display` in `legacy.css` `:root`. Every rule that named Playfair reads the token. The share image's canvas cannot read a CSS variable and keeps its own copy (`DISPLAY` in `features/share/ranking-image.ts`), which must match.
- `--font-display` is `"Nunito Sans", "DM Sans", Arial, sans-serif`.
- The font files come from the `@fontsource/nunito-sans` package (a dev dependency of the web app) and are bundled by the build, so they are fingerprinted and cached like other assets. Two `@font-face` rules serve the Medium weight's Latin and Latin Extended subsets.
- Those rules claim weights 100 to 900. The headings ask for 600 and 700; with only Medium served, every heading is drawn in Medium and never in a fake bold. This keeps the single-weight look the maintainer approved with Avenir Medium.
- Playfair Display is no longer downloaded from Google Fonts.
- Section titles and the share image's numbers stay in DM Sans. They were moved there because of Playfair's figures; moving them back is a separate choice.

## Consequences

- Changing the heading font again, to a licensed Avenir for example, is the token, `DISPLAY`, the `@font-face` rules and one browser-test expectation.
- The one italic heading rule (`profile.module.css`) and the landing page's italic word are slanted by the browser, because no italic file is served.
- Characters outside Latin and Latin Extended fall back to DM Sans.
- A second weight needs its own files, its own `@font-face` rules and a narrower weight range on the Medium ones.
