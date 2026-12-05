# Sinced system map

A map beside the code: what each part of Sinced is, and what else moves when you change it. The code wins when they disagree; then fix the card.

## Names that collide

| You will hear | In code |
|---|---|
| counter, event | `SinceEvent` (`Shared/SinceEvent.swift`) |
| reset, run | `Reset` in `SinceEvent.history`; a run is the time between two resets (`EventRun`) |
| the widget | four widgets and one control, all in `WidgetSinced2/` |
| `StorageManager` | **two different classes** with one name: `Sinced2/Services/` (app) and `WidgetSinced2/` (widget). Code in `Shared/` calling `StorageManager.shared` gets whichever target it is built into |
| `ideas.json` | two files: the repo-root one is fetched live by installed apps; `Sinced2/ideas.json` is the built-in fallback |

## Where to go

| If | Open |
|---|---|
| you are changing something and need what it hits | [effects/CONTEXT.md](effects/CONTEXT.md) |
| you need what a thing is | [objects/CONTEXT.md](objects/CONTEXT.md), then one cluster `_index.md` |
| you need how something moves (save, reset, sync, analytics) | [processes/CONTEXT.md](processes/CONTEXT.md) |
| you need how to read or update the map | [CONTEXT.md](CONTEXT.md) |

Open one card at a time. Never read all of `objects/`.
