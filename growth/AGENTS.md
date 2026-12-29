# Sinced growth

The growth workspace for the iPhone app Sinced. One person uses it: a product designer who is new to marketing and works alone. Read this before changing code here.

## Where things live

| Path | What it holds |
|---|---|
| `shared/schema.ts` | every record's shape. Server, AI and interface all read it |
| `shared/facts.ts` | what the app can and can't do, and `lint()`, which catches untrue or off-voice copy |
| `server/` | Hono API over SQLite. `app.ts` has every route, `ai/tasks.ts` every prompt, `sources/` every outside service |
| `web/src/` | React. `api.ts` data and AI jobs, `ui.tsx` shared pieces, `styles.css` the look, `modules/<page>.tsx` + `.css` one page each |
| `web/src/video/` | the video maker. `film.ts` draws any moment of a script, `cast.ts` the characters, `sound.ts` the sound, `save.ts` the MP4 (loaded only when saving) |
| `seed/` | the starting content. File name before the dash is the record type |
| `docs/` | strategy, research and status |

## Rules

- **Numbers carry their source.** Show `SourceTag` beside every number. Estimates and examples never reach a total. Never show a number nobody measured.
- **Nothing pretends.** Something not connected says so and says how to connect it.
- **Data**: `useList(type)`, `useGet(path)`, `add`, `edit`, `drop` (deletes at once and offers Undo; no confirm dialogs), `useJob(slot, onDone)` for AI, `Working` to show it. Wrap failures with `say`.
- **Fields save by themselves** (`TextField`). No Save button on existing records. Text people haven't saved is never lost.
- **Deep links**: an open record is a URL (`/content/<id>`), shown in a `Sheet`; closing goes back to the list with its filters kept in the query.
- **AI writes drafts**, saved at once, marked `origin: "ai"`. It never publishes, approves or overwrites without a way back (revisions).
- **Copy**: sentence case, curly apostrophes, short plain words, no jargon without a gloss, "counter" never "event", no exclamation marks, emoji or em dashes. Say what a button does.
- **Look**: tokens in `styles.css` only. Text 12/14/16/20/26/40/72. Patterns and colour are for counters and one loud thing per page; everything else is paper, ink and white cards. Motion is quick and never bouncy. No gradients, glows, sparkle clichés or stat-card walls.
- **Works at 390px wide, by keyboard, and with reduced motion.** Targets are 40px or more on phones.
- Node runs the TypeScript directly: `import type` for types, `.ts` in imports, no enums.

## Run your own copy

```bash
PORT=4210 DATA_DIR=/tmp/growth-a node --disable-warning=ExperimentalWarning server/index.ts
PORT=4210 WEB_PORT=4211 npx vite
```

A new data folder fills itself from `seed/`. Check with `npx tsc -p tsconfig.json` and a real browser.
