---
type: object
cluster: services
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Sinced2/Services/IdeaBoard.swift
description: the feature-request list, fetched live from ideas.json on GitHub main
---

# Idea board

The "feature requests" screen's list of ideas, which installed apps download from the repo's root `ideas.json` on GitHub `main`.

## Why this shape

The list can change without an App Store release. The app shows its cached copy, then the bundled `Sinced2/ideas.json`, and refreshes from GitHub in the background. Votes and requests go out as analytics events.

## Shape

- Remote URL `raw.githubusercontent.com/cranberryrum/Sinced/main/ideas.json` — `Sinced2/Services/IdeaBoard.swift:31`
- File shape `{version, ideas:[{id,title,detail}]}` — `Sinced2/Services/IdeaBoard.swift:19`, `:36`
- Fallback order: cache → bundle — `Sinced2/Services/IdeaBoard.swift:49`
- Screen — `Sinced2/Views/FeatureRequestView.swift`

## Connected to

- **owns:** `ideas.json` (repo root, live remote) and `Sinced2/ideas.json` (bundled fallback)
- **owned-by:** the app
- **joins:** [analytics](analytics.md) (`idea_voted`, `feature_requested`)
- **looks-like-but-is-not:** `TODO.md` "Later" list; that is the owner's plan, not what users see

## If you change this

- **Hits:** moving, renaming or breaking the root `ideas.json`, or the repo/branch name → every installed app keeps its old cached list, and a fresh install shows the bundled `Sinced2/ideas.json` (fails silently); an idea `id` → votes recorded under the old id stop matching (`ideas.voted`, and PostHog history).
- **Does not hit:** anything in `Shared/`; the widget.

## Surfaces

| Surface | Role |
|---|---|
| GitHub `main` | serves the live list |
| app screen | reads |

## See

- Source: [IdeaBoard.swift](../../../Sinced2/Services/IdeaBoard.swift), live list [ideas.json](../../../ideas.json)
