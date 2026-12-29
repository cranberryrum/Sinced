# How long since?

A public page with no server: pick a moment and a date, see it counted to the second on a Sinced card, save or share the picture, or copy a link. Also a day calculator. Not deployed yet.

## Build

From `growth/`:

```bash
SITE_URL=https://example.com/since/ node site/build.mjs
```

`SITE_URL` is where the page will live. Without it everything works except the picture in link previews, which needs a full address. Fonts, patterns, icon and the card engine are copied in from `web/`, so build again after changing them.

## Publish

Upload these to any static host, over HTTPS (copying and sharing need it): `index.html`, `page.js`, `page.css`, `icon.jpg`, `og.png`, `fonts/`, `patterns/`. Leave out `src/`, `build.mjs` and this file. To look at it first: `python3 -m http.server 4300 -d site`. Opening the file directly won't work.

## Edit

| File | What it is |
|---|---|
| `src/index.html` | words, meta tags, the security policy |
| `src/page.ts` | everything it does. `PROVIDER_TOKEN` at the top is empty; fill it from App Store Connect and the App Store button is credited to `ct=web-since` |
| `src/page.css` | the look |
| `og.png` | the link preview, 1200 × 630 |

`index.html`, `page.js` and `page.css` in this folder are made by the build. Change the ones in `src/`.

## The link

`#v=1&t=<words>&s=<seconds since 1970>&th=<theme>&c=<card>`. Browsers don't send the part after `#`, so the host never sees it. Scripts on the page could, so don't add analytics here, and don't embed it in a site builder that does. Every part is checked, words are cut to 40 characters and drawn as text, and a link that fails shows the calculator instead. Days are whole 24 hours since the start, as the app counts them.
