# Sutora brand kit

Sutora — Yarn & Craft Studio. The name comes from Bengali সুতো ("suto"), thread.
These files are for the owner (print, social, packaging). The app does not serve them; the live logo is drawn by `src/components/ui/Logo.tsx`, and the icons and share image come from `src/app/icon.svg`, `favicon.ico`, `apple-icon.tsx` and `opengraph-image.tsx`.

## Files

| File | Use |
| --- | --- |
| `sutora-logo.svg` | Full logo (mark, wordmark, tagline) for light backgrounds. Wordmark and tagline are outlined, so no fonts are needed. |
| `sutora-logo-inverted.svg` | Same logo for dark backgrounds (deep indigo `#151936` or darker). |
| `sutora-mark.svg` | Round mark only: avatars, stamps, stickers, social profile pictures. |
| `sutora-logo.png` | Full logo, 1200 px wide, transparent background. |
| `sutora-mark-512.png` | Mark, 512 x 512 px, transparent corners. |

## The logo

A round yarn ball in indigo, wound with a few light strokes, and one marigold thread that forms an "S" across it. The wordmark "Sutora" is set in Fraunces SemiBold; the tagline "YARN & CRAFT STUDIO" in Plus Jakarta Sans SemiBold, letter-spaced to the width of the wordmark.

On dark backgrounds the colours swap: marigold ball, deep-indigo thread, white wordmark, marigold tagline.

## Colours

| Name | Hex | Role |
| --- | --- | --- |
| Indigo | `#2f3c8f` | Brand colour, the yarn ball, buttons and links |
| Deep indigo | `#222c6e` | Hover and pressed states, strong text accents |
| Soft indigo | `#8d97de` | Tints, highlights on dark backgrounds |
| Marigold | `#e3a53c` | The thread; accent fills and highlights |
| Ink | `#1b1e33` | Body text and the wordmark |
| Night | `#151936` | Footer and dark backgrounds |
| Night light | `#262b55` | Raised surfaces on dark backgrounds |
| Paper | `#f7f4ee` | Page background |
| Sand | `#e7e1d3` | Borders, soft panels, placeholders |
| White | `#ffffff` | Cards and surfaces |

Contrast notes: ink and indigo on paper or white pass WCAG AA for body text. Marigold on paper or white does not, so never set text in marigold on a light background. Use it as a fill (with ink text on top) or as text on night / deep indigo.

## Fonts

- Display (headings, wordmark): **Fraunces** (SemiBold for the wordmark).
- Body and UI: **Plus Jakarta Sans**.

Both are free on Google Fonts. The website loads them with `next/font/google`.

## Usage

Do:

- Use the full logo whenever there is room; use the mark alone when the space is square or very small.
- Use `sutora-logo.svg` on paper, white or light photos, and the inverted logo on night, deep indigo or dark photos.
- Keep the mark at 16 px or larger; below that, use the favicon.
- Write the name as "Sutora" in sentences, never in all capitals.

Don't:

- Recolour the logo, add outlines or shadows, or put it on busy, low-contrast backgrounds.
- Stretch, rotate, or re-space the lockup; do not retype the wordmark in another font.
- Put the non-inverted logo on indigo or dark backgrounds (the indigo ball disappears).
- Set small text in marigold on a light background.

## Clear space

Keep a margin around the logo equal to half the height of the ball (half the mark's diameter) on every side. No text, edges of the page or other graphics inside that margin.

Minimum sizes: full logo 96 px wide on screen (25 mm in print); mark alone 16 px (6 mm in print).
