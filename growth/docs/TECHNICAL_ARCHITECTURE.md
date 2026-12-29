# Technical architecture

One small server, one database file, one web page. It runs on a Mac with a single command and can move to a server without changes.

```
Browser (React)  ──  /api  ──  Server (Hono on Node)  ──  growth.db (SQLite) + pictures
                                   ├── Claude: your login through its CLI, or an API key
                                   ├── PostHog, App Store Connect, Apple’s public search
                                   └── OpenAI or Gemini, for pictures
```

## Choices

| Choice | Why | Cost |
|---|---|---|
| SQLite in one file, through Node’s own driver | Nothing to install or pay for. Back up by copying | One writer, one server |
| Node runs the TypeScript directly | No build step for the server | Needs Node 22.18 or newer |
| One `records` table holding JSON, checked by Zod | One set of code gives every type editing, history, undo and AI | Filtering happens in memory. Fine for thousands of records |
| The Claude CLI by default | Uses the login already on the Mac. No key to manage | Only works where Claude Code is signed in |
| AI runs as a saved job | Close the tab and the draft still arrives | The page asks every second or so |
| Hand-written CSS | Sinced has its own look, and a kit would fight it | More care needed |

## Data

- **records**: every item, by type. Deleting hides it, so Undo works.
- **revisions**: the previous version at each change, and why it changed.
- **metrics**: a day, a measure, a value, a source, and the piece it belongs to. The same day, measure and source updates rather than duplicates.
- **jobs**: each AI request, its result, how long it took.
- **log** and **kv**: what happened, and small settings.

`server/seed.ts` fills an empty database from `seed/`. Items have fixed ids, so seeding again never touches what you’ve changed.

## AI

`server/ai/tasks.ts` holds nine tasks, each with an input, an output shape and a prompt. The answer must fit the shape or the job fails with a plain message. The prompt always carries what the app can and can’t do (`shared/facts.ts`), the strategy, and only numbers with a real source.

The CLI is started with no tools, no settings and no connected services, so text in the workspace can’t make it act. The API route uses structured output, and lets Anthropic retry on another model if a safety filter declines.

## Security

- Keys live in `growth/.env`, are read by the server only, and never appear in a response.
- Without a password it answers only this machine, and checks the address and origin so another website can’t reach it.
- To listen anywhere else it demands a password of 12 characters or more. Sign-in is a signed cookie that scripts can’t read. Repeated wrong tries are slowed.
- Uploads are identified by their bytes, renamed, and limited to 25 MB.
- The repo is public. The database, pictures you add and `.env` are git-ignored. **Anything in `seed/` and `docs/` is public.**

## Outside services

| Service | Gives | Without it |
|---|---|---|
| PostHog | Installs, active people, counters, milestones, shares | Type numbers in |
| App Store Connect | Downloads by day, reviews | Import its CSV |
| Apple’s public search | Search position, rivals’ listings | Check on a phone |
| OpenAI or Gemini | Pictures | Copy the prompt, upload the result |

Which of these have been tried for real is in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
