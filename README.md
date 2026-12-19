# VITBPL Auction

An original, full-stack, browser-based cricket franchise auction and ball-by-ball tournament simulator inspired by TATA IPL 2023–2025 mechanics. Runs directly in the browser with virtual currency only (no downloads, paid APIs, or real-money features).

## Features

- **Main Menu & Franchise Branding**: All 10 IPL franchises (`MI`, `CSK`, `RCB`, `KKR`, `DC`, `PBKS`, `RR`, `SRH`, `GT`, `LSG`) with team colors and original SVG crests.
- **3 Auction Formats**:
  - **Mega Auction**: ₹120 Cr purse, 18–25 players, max 8 overseas (max 4 in XI), Marquee / Capped / Uncapped sets, full 74-match IPL season with Impact Player rules.
  - **Sprint 5**: ₹60 Cr purse, exactly 5 players, max 2 overseas, fast 5-over mini tournament (max 2 overs/bowler, 4 wickets all out).
  - **All-Time Legends**: ₹90 Cr purse, exactly 11 players, max 4 overseas, classic IPL & T20 icons.
- **Live Auction Stage (3-Column Broadcast Layout)**:
  - Exact bidding rules: starts at base price, +₹20 L below ₹5 Cr, +₹25 L at/above ₹5 Cr, timer resets on valid bid (host-configurable 3–60s).
  - Purse reserve guard to prevent invalid squads.
  - Animated `SOLD` and `UNSOLD` announcements, live bid history, Web Audio cues, and up to 3 unsold recalls per franchise.
- **6 AI Manager Personalities**: Aggressive, Budget Strategist, Balanced, Batting Specialist, Bowling Specialist, and Youth Development.
- **Real-Time Multiplayer (Express + Socket.IO)**: Private rooms with 6-character codes, shareable `?room=CODE` invite links, ready status, host controls, server-authoritative bid conflict rejection, persistent disk storage (`data/rooms/`), reconnection, and AI replacement after disconnect grace period.
- **Squad Management & Pre-Tournament Trades**: Playing XI/V builder, batting order arrows, C/VC/WK assignment, Powerplay & Death bowler tags, Impact Player eligibility validation, strength/weakness analysis, and AI-evaluated player trades.
- **Realistic Ball-by-Ball Match Engine**: Weighted delivery outcomes (dots, 1/2/3/4/6, wickets, wides, no-balls + free hits, byes, leg byes, run-outs), toss, venue pitch/boundary/dew conditions, phase & LH/RH matchups, settling/confidence/fatigue, bowling limits (no consecutive overs), win probability bar, commentary, over summaries, and full scorecards.
- **Tournament Simulator**: 70 league matches (14/team) + Qualifier 1, Eliminator, Qualifier 2, and Final (25 league + 4 playoffs for Sprint 5). Official NRR tie-breaking, Orange Cap, Purple Cap, MVP, Highest Score, Best Bowling, Most Sixes, Best Partnership, and Champion banner.
- **Player Database & Cricsheet Importer**: 525 curated starter profiles (372 modern + 153 legends) with honest provenance labels (`EST` ratings, `Missing` for unimported stats) plus an in-browser and CLI Cricsheet JSON importer.
- **Auto-Save & Offline Solo Mode**: LocalStorage persistence with Continue, New Game, and confirmed Reset.

## Prerequisites

- Node.js 18+ (tested on Node v26.13.1)
- npm 9+

## Installation

```bash
npm install
```

## Development Startup

Run both the Vite frontend (`http://localhost:5173`) and the Express + Socket.IO backend (`http://localhost:3001`):

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev:server
npm run dev:client
```

## Production Build & Start

```bash
npm run build
npm start
```

The Express server serves the compiled client bundle from `dist/client` alongside `/api/*` and Socket.IO on `http://localhost:3001` (or `process.env.PORT`).

## Deployment (Vercel frontend + free multiplayer server)

The Vercel project serves the Vite client as a static site. Multiplayer uses the Express + Socket.IO server as a separate Render web service. The included `render.yaml` uses Render's free plan with temporary local room storage. Active play can continue while the service receives traffic, but rooms and history can disappear when the service spins down, restarts, or redeploys. Render allows 750 free instance hours per workspace per month; a 2–6 hour daily session is within that allowance for one service. After 15 minutes without inbound HTTP or WebSocket messages the service can sleep, and its next start takes about a minute.

1. Push this repository to GitHub and import it into Vercel. `vercel.json` configures the Vite build and client output folder (`dist/client`).
2. Deploy the backend from the same repository as a Render Blueprint using `render.yaml`. Set `CLIENT_ORIGIN` to the exact Vercel site origin, such as `https://your-project.vercel.app` (no trailing slash). Room state is kept on the service's temporary filesystem while it runs; start a fresh room if a restart clears old rooms.
3. In Vercel Project Settings → Environment Variables, set `VITE_API_URL` and `VITE_SOCKET_URL` to the backend's HTTPS origin, such as `https://vitbpl-auction-server.onrender.com`. Do not include a trailing slash or `/api` path.
4. Redeploy the Vercel project after setting the variables. Check the backend's `/api/health` endpoint and then verify room creation and a second browser joining the room.

For local development, leave `VITE_API_URL` and `VITE_SOCKET_URL` unset: the browser continues to use the Vite `/api` and `/socket.io` proxies to `localhost:3001`. `CLIENT_ORIGIN` may remain unset locally, which keeps the development server's permissive CORS behavior.

Vercel currently supports WebSockets in Functions, but this app's auction manager is a long-running in-memory process and persists rooms to local files. Moving that state machine directly into independent Vercel Functions would need a shared datastore and coordinated room ownership; this project therefore keeps the multiplayer server on a persistent web service and uses Vercel for the client.

## Running Automated Tests

```bash
npm test
```

Typecheck both client and server:

```bash
npm run typecheck
```

## Importing Cricsheet Match Data

To populate verified historical statistics and phase/matchup splits from Cricsheet JSON files:

```bash
npm run import:cricsheet -- path/to/cricsheet-json-dir modern
```

You can also upload `.json` files directly from the in-game **Player Database** view. See [DATA_ATTRIBUTION.md](DATA_ATTRIBUTION.md) for data sourcing and licensing details.

## Architecture Overview

- `src/shared/` — Pure TypeScript engines (types, constants, seeded RNG, player DB/importer, ratings, auction engine, AI managers, squad validator, ball-by-ball match engine, tournament engine, save system).
- `src/server/` — Express API, Socket.IO real-time room manager, and persistent JSON room store (`data/rooms/`).
- `src/client/` — React + TypeScript + Tailwind CSS broadcast UI components and hooks.
- `data/` — Starter player datasets (`players-2023-2025.json`, `legends.json`), venue calibration (`venues.json`), and a sample Cricsheet match (`sample-cricsheet-match.json`).
- `scripts/` — Starter data generator and Cricsheet CLI importer.
- `tests/` — Vitest unit and integration tests covering auction rules, AI, squads, match simulation, NRR/playoffs, save/restore, and Socket.IO multiplayer conflicts.
