# How to walk and keep this map

The map cites the code; it never copies it. Start from [effects/CONTEXT.md](effects/CONTEXT.md) when changing something, from [objects/CONTEXT.md](objects/CONTEXT.md) when learning.

## Universes

| Universe | Meaning here |
|---|---|
| **live** | in force: build and cite against it |
| **leftover** | still in the repo, not the main path: `design-explorations/`, `AppStoreScreenshots/`, `website/og/` |
| **ghost** | named but not real: the file tree and `group.com.sinced.app` in `README.md`; countdowns ("days until") in `TODO.md` §4 are parked, not built |

## Card status

Each card's frontmatter has `status:` — `verified` (checked against the commit in `verified:`), `stale` (code changed since), or `stub`. Status lives on the card; the cluster `_index.md` files are generated.

## Keeping it current

When a change lands that moves a card's citations or its Hits:

1. Edit that card; set `verified:` to today's date and the commit.
2. Run from `map/`: `python3 -I _tools/index.py objects/data objects/extensions objects/services processes`
3. Run from `map/`: `python3 -I _tools/links.py` — it must print no broken links.

New noun? Copy `_templates/object.md` into the right cluster. New movement? Copy `_templates/process.md`. Rules: [_meta/schema.md](_meta/schema.md).
