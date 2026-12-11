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
npm test          # 46 tests: game rules, Group vs Grinch scoring, secrecy, vote, upgrades
npm run build     # typecheck + production build
```

---

## 2. The Grinch edition (v4)

Everyone plays together; one guest (Julie) is secretly **the Grinch**, trying to make the group lose.

**Guests (4 tabs):** Home · Game · Score · Vote. Julie alone also has a 🔑 icon → her secret page (missions, secret points, handbook, replayable app guide).

| # | Game | What the app does |
|---|---|---|
| 1 | Silent Santa | Host picks the listener. Every other phone shows the current phrase (never the listener's, never the TV). Host taps Guessed / Missed. Group wins with ≥ target correct. |
| 2 | 1–25 | Host taps "Next number" / "Clash!" (costs one of 4 chances, restarts at 1). Reaching 25 → group wins; no chances left → Grinch wins (automatic). |
| 3 | Taboo | Host picks the describer; only their phone shows the card + forbidden words, with Got it / Skip / Oops buttons. Timer. Group wins with ≥ target words. |
| 4 | The Memory Test | Host uploads picture A and B, then: show A (timed) → hide → show B on the TV. Host counts the changes found. Group wins with ≥ target. |
| 5 | Face Down | Host taps each real card; running total on TV. Even +, odd −, J/Q/K 0, Ace configurable; over 50 → Grinch wins. |

**Scoring:** group wins a game → **+10 Group points**; Grinch wins → **+10 Grinch points** (public). Host can award **bonus Group points** for teamwork/sportsmanship (announced on TV). **Secret missions** give bonus Grinch points that stay hidden until the reveal. Every result can be decided by hand.

**Missions (host → Grinch page):** The Phrase Infiltrator (+5), The Human Remote Control (+10), The Accidental Trendsetter (+10), The Forbidden Word (+15) — editable; mark success/fail.

**Finale:** secret vote (7+ correct = the Grinch is caught), then a 6-step TV reveal: case closed → votes → the Grinch → missions → final score (secret points included) → winner.

**Privacy checks (tests + bundle scan):** missions, phrases, Taboo cards and PINs are never in the website code; phrases/cards/missions never reach the wrong phone or the TV.

**Host panel:** Tonight · Games · Grinch · Score · Finale · Settings (PINs view, story, backup).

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
