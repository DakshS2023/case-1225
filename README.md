# CASE 1225 — A Christmas Mystery

> Twelve guests. Three teams. Five games. One Grinch.

A Christmas party experience for 12 guests on their phones, a host control panel and a TV. A light murder mystery (Namrata is the victim; Julie, secretly, the murderer) ties together **games, puzzles and camera-based AR surprises** hidden around the room. The party comes first; the app makes it more exciting.

| Route | Who | What |
|---|---|---|
| `/login` | everyone | Tap your name, type your 4-digit PIN |
| `/app` | guests | **Home · Games · Discover · Progress · Help** |
| `/admin` | Daksh | **Tonight · Games · Discover · Clues · Scores · Finale · Settings** |
| `/display` | the TV | Festive full-screen display (no login, public info only) |
| `/ar/CODE` | phone camera | A printed marker opens the app straight at that surprise |
| `/print/markers` | Daksh | Printable sheet of AR markers |
| `/print/pins` | Daksh | Printable place cards: name, PIN, join QR |

---

## 1. Quick start (rehearsal mode — no backend)

```bash
npm install
npm run dev
```

Open http://localhost:5173. Without Supabase settings the app runs in **rehearsal mode** (burgundy banner): everything works locally in your browser.

* Everyone logs in with **name + 4-digit PIN**. Host PIN starts as **`2512`** (change it!). Guest PINs are random — see Host → Settings → Guest PINs.
* Each browser tab keeps its own login — open a few tabs (host, guests, `/display`) to rehearse.
* Reset: Host → Settings → *Reset case to seed*.

```bash
npm test          # 49 tests: game rules, team/credit scoring, Grinch secrecy, vote, upgrades
npm run build     # typecheck + production build
```

---

## 2. The Grinch edition (v3)

A live Christmas take on *The Grinch*: real, physical games in teams; Julie is secretly the Grinch; everyone votes at the end. The app supports the games — it doesn't replace them.

**Guests (5 tabs):** Home (what's on now, your team, updates) · Game (instructions, timer, your team's controls) · Points (team leaderboard, your points, your credits) · Auction (secret bids) · Vote. Julie alone also gets a small key icon → her secret Grinch page.

| # | Game | Type | What the app does |
|---|---|---|---|
| 1 | Operation: Christmas Chaos | Team (3 mini-challenges) | Host starts each challenge + timer, records each team's place and "completed", sets final placings, awards points |
| 2 | Face Down | Whole group, real cards | Host taps each card; running total on TV; even **+**, odd **−**, J/Q/K **0**, Ace configurable, **over 50 → Grinch wins**; investigators win → +20 every team |
| 3 | The Christmas Heist | Team escape room, 4 stages | Teams type stage answers (auto-checked if you set an answer, otherwise you verify), request hints (configurable point cost), race board on TV, finish order → placings |
| 4 | The Christmas Auction | Individual | Host reveals an envelope; secret bids from credits; highest wins (ties: earliest or random); only the winner sees the contents and may share them |
| 5 | The Final Mission | Whole group, 15 min | Memory → Logic → Final Code; answers auto-checked if configured; complete → +20 every team |

Then: **Final Vote** (secret; investigators win if ≥ 7 of 12 name the Grinch) and a **6-step Grand Reveal** on the TV (case closed → votes → the Grinch → her missions → team rankings → winners).

**Two separate scores.** *Team points* (default 20/12/6, +5 for all Chaos mini-challenges, +20 each for Face Down / Final Mission wins) — credited to the members of a team at the time, so rotating teams is fair. *Auction credits* (50 to start, earned from placings) are pocket money; spending them never touches team points.

**The Grinch system** (host + Julie only): per game one secret mission (host activates, marks success/fail → 20 secret Grinch points each) and one special power the host offers and approves — Christmas Mix-Up (physical), Double Trouble (next card ×2), False Trail (one misleading clue to her team), Santa's Secret (raise one envelope's minimum), Last Christmas (60-second interruption on TV + phones). Powers never auto-fail a challenge or touch anyone's answers. Missions, powers and the Grinch score never appear in other players' data or on the TV before the reveal (covered by tests).

**Your puzzles go in later.** Every game's instructions, challenge texts, Heist stages/answers/hints, auction envelopes, Final Mission questions/puzzle/code and timers are editable in Host → Games / Auction. Placeholders are marked “[Host: …]”.

**Host panel:** Tonight · Teams · Games · Auction · Grinch · Points · Finale · Settings (PINs, story, backup). Every result can be overridden by hand.

AR “Discover” from v2 is still available but switched off by default (Host → Settings → Discover).

---

## 3. Production setup (Supabase)

**Logins:** no email accounts. Each guest and the host has a 4-digit PIN stored in the case data. The host sees and changes every PIN in **Settings → Guest PINs** (changing a PIN signs that person out) and can print place cards. Five wrong PINs lock that name for a minute. A successful login returns a session token signed by the server (HMAC, `SESSION_SECRET`); PINs are never sent to guests' phones or the TV.

The live project is **case-1225** (Supabase, Singapore). To redo the setup from scratch:

```bash
npx supabase link --project-ref <ref>
```
```bash
npx supabase db push
```
```bash
npx supabase secrets set SESSION_SECRET=$(openssl rand -hex 32)
```
```bash
npx supabase functions deploy case-api --use-api --no-verify-jwt
```

`.env` (on your Mac only, never committed) holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public), plus `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_PASSWORD` (secret). With the two `VITE_` values set, the website talks to the live server; without them it runs in rehearsal mode.

**Hosting the website:** the site is a static build (`npm run build` → `dist/`). It must be served over **HTTPS** for phone cameras (AR) to work.

---

## 4. Running the night (host)

1. **Before guests arrive:** Settings → change your host PIN (default 2512) and print place cards; Teams → check the three teams; Games/Auction → enter your puzzles, answers, envelopes; Face Down → set the Ace value; Grinch → review missions. Open `/display` on the TV and click once to enable sound.
2. **Tonight** page: step through the schedule, start/end the current game, pause everything, announce, run a countdown.
3. **Games:** start the game → run it → record results → *Award points* (team games) or *Finish game* / *Mission complete* (group games). The TV shows the leaderboard after awarding.
4. **Grinch:** activate each game's mission, offer powers when it suits you, approve or decline Julie's requests, mark missions successful or failed.
5. **Finale:** open voting → lock → step through the reveal.

---

## 5. Project layout

```
supabase/functions/_shared/engine/   rules + role-filtered views; party.ts = the five Grinch games
supabase/functions/_shared/seed.ts   story, stages, games, AR markers (server-only)
supabase/functions/case-api/         the only server entry point
supabase/migrations/                 schema + RLS
src/lib/ar.ts                        marker tracking + homography
src/pages/player/                    Home, GameTab, PointsTab, AuctionTab, VoteTab, MoleTab (+ optional Discover/AR)
src/pages/admin/                     Tonight, Teams, PartyGames, AuctionAdmin, MoleAdmin, PointsAdmin, FinaleAdmin, Pins, Story
src/pages/display/Display.tsx        TV
tests/                               engine + AR tests
```

### Known limitations
* The Supabase deployment has not yet been exercised against a live project.
* Camera AR was verified with automated tests (real QR detection + homography) and the camera-free path in the browser; please test the printed markers on a couple of real phones (iPhone + Android) before the party.
* Resetting a game clears its points but doesn't take back clues it already handed out.
# case-1225
