# Sinced growth

A private workspace for growing [Sinced](https://apps.apple.com/app/id6799975298): strategy, campaigns, content, calendar, pictures, experiments, numbers, App Store listing and an advisor that has read all of it.

## Start

Needs [Node 22.18 or newer](https://nodejs.org).

```bash
cd growth && npm run setup
```

```bash
npm start
```

Open http://127.0.0.1:4180. It comes filled with the strategy, content and experiments in `seed/`.

The first time you open it each week, it fetches numbers from whatever is connected and has the AI review your week. Turn that off on the Connections page.

AI uses the Claude login on your Mac: install Claude Code and sign in once. Everything else is optional and explained on the Connections page. Keys go in `growth/.env` (copy `.env.example`).

## Everyday

| Do | With |
|---|---|
| Work on the code | `npm run dev`, then http://127.0.0.1:4181 |
| Save a month of videos | Open Videos, then “Save all”. You get the MP4s and a file of captions |
| Back up | `npm run backup`, and copy `growth/data/files` too: pictures aren’t in the backup |
| Find an old picture | `growth/data/trash`. Pictures nothing has used for 30 days are moved there, never deleted |
| Build the public page | `node site/build.mjs`, see [site/README.md](site/README.md) |
| Check nothing broke | `npm test` and `npm run test:e2e` |
| Start again from the seed | Move `growth/data` somewhere else, then `npm start` |

## On your phone, or on a server

The `Dockerfile` builds it. Set `APP_PASSWORD` (12 characters or more) and `ANTHROPIC_API_KEY`, keep `/data` on a disk that survives restarts, and put HTTPS in front: without it, browsers won’t stay signed in. It needs one running copy, not several. Nobody has built the image yet, so expect to check it. Leave `DATA_DIR` out of `.env`, or your data ends up inside the container and goes with it. From the folder above `growth/`:

```bash
docker build -t sinced-growth growth && docker run -p 4180:4180 -v sinced-growth:/data --env-file growth/.env sinced-growth
```

## Read next

- [What we decided and why](docs/GROWTH_STRATEGY.md)
- [How to make the content](docs/CONTENT_PLAYBOOK.md)
- [What works, what doesn’t yet](docs/IMPLEMENTATION_STATUS.md)
- [How it’s built](docs/TECHNICAL_ARCHITECTURE.md)
