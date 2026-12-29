# Sinced

An iOS app (SwiftUI + WidgetKit) that counts time since moments people track. The code is the source of truth.

## Where things live

| Folder | What it holds |
|---|---|
| `Sinced2/` | the app target: views, view model, services |
| `WidgetSinced2/` | the widget extension: Home Screen, Lock Screen, Control Center |
| `Shared/` | compiled into **both** targets: the counter model, the events file, intents, analytics |
| `Sinced2Tests/` | unit tests (Swift Testing) |
| `website/` | landing, privacy and support pages, pasted into Framer by hand |
| `map/` | the system map: what each part is and what a change hits |
| `growth/` | the growth workspace: strategy, content, campaigns, numbers. A separate Node app, never part of the iOS build |

## Route by task

| If | Go to |
|---|---|
| you are about to change code and need to know what it touches | [map/AGENTS.md](map/AGENTS.md) |
| you are working on marketing, content or the App Store listing | [growth/AGENTS.md](growth/AGENTS.md) |
| you need what is planned or open | `LEDGER.md` |
| you need analytics event names | `ANALYTICS.md` |
| you need the app in a state that's hard to get back to (tipped, new install, iCloud full, an ask on screen) | tap the version number in Settings five times in a debug build; `Sinced2/Debug/` |
| you are animating something | the four curves in `Sinced2/Utilities/Motion.swift`; don't add new ones |
| you need a text size, corner, grey, shadow or haptic | `Sinced2/Utilities/Tokens.swift` and `Haptics.swift`; artwork and widgets keep their own numbers |

`README.md` is out of date (old file names and app-group ID); trust the map and the code over it.
