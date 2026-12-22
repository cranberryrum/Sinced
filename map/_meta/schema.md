# Map schema

Closed set of node types. Anything else does not belong in the map.

| Type | Folder | Template | Required frontmatter |
|---|---|---|---|
| `object` | `objects/<cluster>/` | `_templates/object.md` | type, cluster, universe, status, entity, description, verified |
| `process` | `processes/` | `_templates/process.md` | type, status, consumes, produces, description, verified |

- Clusters: `data` (what is stored), `extensions` (what runs outside the app: widgets, intents, notifications), `services` (app-wide helpers with outside effects).
- File names: kebab-case slugs.
- `entity:` is the repo-relative path of the owning file.
- `verified:` is `YYYY-MM-DD @ <commit>`; `status: verified` without it is not allowed.
- Citations are repo-relative `path:line` in backticks; links to source go from the card's folder.
- `universe:` is `live`, `leftover` or `ghost` (see [../CONTEXT.md](../CONTEXT.md)).
