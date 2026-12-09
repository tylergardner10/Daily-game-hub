# Daily Games Hub

A website where Tyler and his friends list the daily puzzle games they play, add new ones they find, and post their daily scores to per-game leaderboards.

- Live site: https://daygamehub.netlify.app
- Repo: tylergardner10/Daily-game-hub. `main` is the production branch. This repo is the source of truth for the site.
- Owner and admin: Tyler (GitHub `tylergardner10`).

## Files

There is no build step and no package.json. It is a static site served as-is.

- `index.html`: the whole app (HTML, CSS and JS in one file, about 1,000 lines). Firebase JS SDK v13.4.0 is loaded as ES modules from gstatic.com.
- `firebase-config.js`: sets `window.FIREBASE_CONFIG` for Firebase project `daily-game-hub-14799`. These values are public by design; access is controlled by `firestore.rules`.
- `firestore.rules`: Firestore security rules. **Changing this file does nothing on its own.** After editing it, the rules must be pasted into Firebase console > Firestore Database > Rules and published by hand. Always tell Tyler when that is needed, with exact steps.
- `netlify.toml`: publish the repo root, no build command.
- `README.md`: short human-facing notes.

To run locally: serve the folder (for example `python3 -m http.server 8000`) and open http://localhost:8000. Google sign-in only works on Firebase authorized domains (`localhost` is authorized by default; check if it fails).

## Hosting and deploys

- Netlify project `daygamehub` deploys `main` automatically on push.
- The repo is private on Netlify's free plan, so Netlify **skips deploys for commits authored by anyone who isn't a recognized contributor** (for example commits authored as Claude via a cloud session). Commits made by Tyler locally deploy normally. If a deploy shows "Skipped", Tyler can force it: Netlify > daygamehub > Deploys > Trigger deploy > Deploy site.
- Pull requests get deploy previews (`deploy-preview-N--daygamehub.netlify.app`). Preview hosts are not Firebase authorized domains, so the app detects them (`isPreview` in `index.html`), skips sign-in and shows example data. Nothing posted there is saved. The same example-data mode runs if `FIREBASE_CONFIG` is null.
- If the site ever moves to a new domain, add it in Firebase console > Authentication > Settings > Authorized domains or Google sign-in will fail.

## Firebase

- Auth: Google sign-in only (popup, falling back to redirect).
- Firestore data:
  - `players/{uid}`: `{name, favs: [gameId], at}`. Only that player can write it.
  - `scores/{uid}/e/{date}_{gameId}`: `{uid, game, date: 'YYYY-MM-DD', value: number, raw, at}`. Only that player can write their own scores.
  - `games/{gameId}`: games the group plays. Bank games are `{from: 'bank'}`; custom games carry `name, url, type, max`. Anyone signed in can add; only the admin can change or remove.
  - `config/main`: `{owner: uid, ranked: [gameId]}`. The first person to click "Make me the admin" becomes owner (Tyler). Only the owner can change it.
- All reads require sign-in.

## Product rules (Tyler's decisions; keep them)

- **One leaderboard per game**, ranked by skill, not by how much someone plays. Today tab = today's score. Week / month / all time = average score over that period, ties broken by daily wins. Tyler rejected a single combined points leaderboard for all games.
- Score types: `points`, `correct` (higher wins), `guesses`, `time`, `mistakes` (lower wins). A miss in a guesses game counts as max+1.
- **Ranked points race** across games the owner marks as Ranked (currently Dailytens, Perceptle, MapTap, WhenTaken). Each day in each ranked game: 1st = 3 points, 2nd = 2, 3rd = 1. Ties share the higher place. A day only counts when 2 or more players post that game. Failed scores earn 0. Good ranked games: points-based with a wide score range (avoids ties), a spread of skills, easy on a phone. Other candidates Tyler mentioned: TimeGuessr, Spelling Bee.
- **No editing other people's scores.** Each person can only change their own. Tyler said the owner should be able to fix scores, but the current rules do not allow that yet.
- **Others' scores for a game today stay hidden until you post yours** (`applyVis`). This is client-side only; Firestore rules can't enforce it.
- Score entry: paste the game's Share text (auto-parsed by `detectGame` / `parseScore`) or enter it by hand. No automatic pulling of scores from game sites.
- Game bank: a static list of about 45 known daily games in `BANK` in `index.html`. Users can add their own games. Per-user favorites (likes).
- Friends screen with player profiles. Profiles only show scores the viewer is allowed to see (the hide-until-you-post rule still applies).
- Stats screen: per game, who's best, high scores, recent results.

## Screens and navigation

Hash routes: `#boards` (landing), `#post`, `#games`, `#ranked`, `#stats`, `#friends`, `#player-<uid>`, `#game-<id>`.

- Desktop sidebar order: Post a score, Leaderboards, Games, Ranked, Stats, Friends.
- Phone bottom bar: Boards, Games, Post (center), Ranked, Stats. Friends is a button in the phone top bar.
- Leaderboards are ranked lists. No podium.

## Design (Tyler's choices)

- Dark mode only (forced dark).
- "Stadium" colors: charcoal background `#0e1116`, slate panels, lighter orange accent `#ffa552`.
- Fonts: Barlow for headings, Inter for text. **No rounded fonts** (Fredoka was rejected).
- "Arcade" layout. Spacious: Tyler dislikes cramped layouts. Check both desktop and phone widths after any UI change.

## Working with Tyler

- When giving setup or console steps, be exact and literal: the exact value to type (for example "type only `main`"), the exact menu path, and which button to click. Vague steps have caused extra debugging before.
- Plain, friendly language; Tyler is not a developer by trade.
- Remind him to republish `firestore.rules` in the Firebase console whenever that file changes.
