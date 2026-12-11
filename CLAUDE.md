# Daily Games Hub

A website where Tyler and his friends list the daily puzzle games they play, add new ones they find, and post their daily scores to per-game leaderboards. Groups are built but **switched off for now** (Tyler, Dec 2026): everyone shares one hub, exactly as before. When Tyler turns groups on, everyone moves into his group, and new people join a group by typing its code on first sign-in.

- Live site: https://dailyscoreboard.app (custom domain bought through Netlify, Dec 2026; `www.` redirects to it). The old address https://daygamehub.netlify.app still works.
- Repo: tylergardner10/Daily-game-hub. `main` is the production branch. This repo is the source of truth for the site.
- Owner and admin: Tyler (GitHub `tylergardner10`).

## Files

A Vite + TypeScript app (vanilla TS, no UI framework). The `firebase` npm package is bundled and loaded lazily.

- `index.html`: page markup only. Entry script is `src/main.ts`.
- `src/main.ts`: boot (Firebase, preview or example mode), hash routing, click handlers, add-game dialog.
- `src/state.ts`: the single store `S` plus lookups (`G(id)`, `nameOf`, `isRanked`, `canChange`, `scorePath`).
- `src/core/`: pure logic with no DOM or Firebase, covered by unit tests:
  - `games.ts` (`BANK`, `STARTERS`, `DEFAULT_RANKED`, `KIND`, `LOWER`), `format.ts` (`fmt`, `better`, `failed`, `esc`), `dates.ts`,
  - `scoring.ts` (`placesFor`, `gameStats`, `rankRows`, `rankedAwards`, `rankedStandings`, seasons: `inSeason`, `pastStandings`, `nextSeason`), `recap.ts` (`dayRecap`, the Yesterday card), `visibility.ts` (hide-until-you-post), `profile.ts`,
  - `parse.ts` (`detectGame`, `parseScore`, with special readers for Connections, Strands, Globle and TimeGuessr), `validate.ts` (score form checks),
  - `groups.ts` (group codes `normalizeCode` / `codeProblem` / `suggestCode`, invite links `parseInvite` / `inviteUrl`, `copiesFor`: which groups get a copy of a score).
- `src/ui/`: one module per screen (`boards`, `post`, `games`, `ranked`, `stats`, `friends`, `me`, `group`: the Group screen, welcome screen and invite box) plus `dom.ts` helpers (including `avatar`), `podium.ts` (shared podium) and `confirm.ts`.
- `src/data/`: `firebase.ts` (auth, deciding classic vs groups mode, finding your groups, live listeners for the shown group, writes that fan out to all your groups), `classic.ts` (classic mode: the one shared hub, used until groups are turned on), `read.ts` (reading Ranked settings), `migrate.ts` (moving the original hub into the group `main`), `sample.ts` (example data + in-memory backend), `backend.ts` (the `Backend` interface both implement).
- `src/firebase-config.ts`: Firebase web settings for project `daily-game-hub-14799`. Public by design; access is controlled by `firestore.rules`.
- `src/styles.css`: all styles.
- `firestore.rules`: Firestore security rules. **Changing this file does nothing on its own.** After editing it, the rules must be pasted into Firebase console > Firestore Database > Rules and published by hand. Always tell Tyler when that is needed, with exact steps.
- `tests/unit/`: Vitest unit tests (`npm test`). `tests/rules/`: rules tests against the Firestore emulator (`npm run test:rules`, needs Java).
- `netlify.toml`: build with `npm run build`, publish `dist/`.
- `public/`: copied to the site as-is: the icon (`favicon.svg`, an orange podium with a crown on charcoal; PNGs `apple-touch-icon.png` 180, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) and `manifest.webmanifest` (`display: browser`, so a home-screen icon opens the normal browser and keeps the sign-in). To redraw the PNGs, change the shapes in `favicon.svg` and redraw them to match.
- `README.md`: short human-facing notes.

To run locally: `npm install`, then `npm run dev` and open http://localhost:5173. Add `?demo` for example data without sign-in. Google sign-in only works on Firebase authorized domains (`localhost` is authorized by default; check if it fails). Before committing, run `npm test` and `npm run build`.

## Hosting and deploys

- Netlify project `daygamehub` deploys `main` automatically on push.
- The repo is private on Netlify's free plan, so Netlify **skips deploys for commits authored by anyone who isn't a recognized contributor** (for example commits authored as Claude via a cloud session). Commits made by Tyler locally deploy normally. If a deploy shows "Skipped", Tyler can force it: Netlify > daygamehub > Deploys > Trigger deploy > Deploy site.
- Pull requests get deploy previews (`deploy-preview-N--daygamehub.netlify.app`). Preview hosts are not Firebase authorized domains, so the app detects them (`isPreview` in `src/main.ts`), skips sign-in and shows example data. Nothing posted there is saved. The same example-data mode runs if `FIREBASE_CONFIG` is null.
- Domain: `dailyscoreboard.app` is registered and managed in Netlify (Netlify DNS and an automatic HTTPS certificate; `.app` domains only load over HTTPS). It is the primary domain of project `daygamehub`.
- Firebase authorized domains must include `dailyscoreboard.app`, `www.dailyscoreboard.app` and `daygamehub.netlify.app` (plus `localhost`). If the site ever moves to another domain, add it in Firebase console > Authentication > Settings > Authorized domains or Google sign-in will fail.
- Build links to the site (e.g. invite links) from `location.origin`, never a hardcoded address.

## Firebase

- Auth: Google sign-in only (popup, falling back to redirect).
- **Two modes.** *Classic* (now): nobody is in a group yet, so the page reads and writes the shared hub (`config/main`, `games`, `players`, `scores/{uid}/e`) exactly as before groups; no group screens show. *Groups*: once Tyler clicks **Turn on groups** (profile page, only the original admin sees it), everyone is moved into the group `main` and the page uses the group data below. The page picks the mode at sign-in: in a group → groups mode; not in a group but `config/main` readable → classic; not readable (groups are on and you're not in `main`) → the welcome screen (join with a code, or make a group). `?demo` shows classic; `?demo&groups` shows groups on.
- Firestore data (groups, Dec 2026):
  - `groups/{gid}`: `{name, owner, code, at, ranked: [gameId], season: {n, start}, past: [{n, start, end, ranked, champ}], weekly}`. `owner` is that group's admin. `code` is the group's code (4–20 capital letters/digits, picked by the admin, e.g. `TYLER`); new people type it to join. Each code is listed once in `codes/{CODE}` = `{g: gid}` (anyone signed in can look one up, not list them), written in the same batch as the group, so no two groups share a code. The admin can change it (old code stops working). Only members can read it; only the owner can change it (never the `owner` field). No `season` means Season 1, counting from the first score. Tyler's shared hub moves into the group with the fixed id `main` when he turns groups on (only the original `config/main.owner` can create it); other groups get random ids. Anyone signed in can create a group.
  - `groups/{gid}/members/{uid}`: `{name, favs, at, icon, photo, since, code}`. The member docs are the access list. `since` = the day they joined (`''` for founding members and everyone moved from the original hub); their scores count in that group from that day. `code` = the invite code they joined with (the rules check it on create). Members can update only their own name/icon/photo/favs. A member can delete their own doc (leave); the owner can delete anyone's (Remove from group, which also deletes their scores in that group).
  - `groups/{gid}/games/{gameId}`: games with a leaderboard in that group. Bank games are `{from: 'bank', addedBy, at}`; custom games carry `name, url, type, max, blurb, cat`. Any member can add; only the owner can change or remove.
  - `groups/{gid}/scores/{uid}_{date}_{game}`: `{uid, game, date: 'YYYY-MM-DD', value: number, raw, at}`. Members post their own while the day is open; the owner can fix or delete any score in their group, any date.
  - `players/{uid}`: the player's private doc: `{name, favs, at, icon, photo, groups: [gid]}`. Only that player can read or write it. `groups` is the list of groups the page loads (access is still decided by member docs); the page also checks `main` so friends from the original hub find it automatically.
  - `scores/{uid}/e/{date}_{gameId}`: the player's **personal history**, every score they ever post in any group (it was the original hub's score list). Only that player can read or write it (today/yesterday only). Shown as "Your history" on `#me`.
  - `config/main` and top-level `games/{id}`: the original hub (before groups), kept as a backup. They work as before until `groups/main` exists; after that they are read-only and readable only by members of `main` (and the original admin).
- **Posting fans out**: your own score is written to your history and to every group you're in whose `since` is on or before the score's date (bank games get a board there if needed; a custom game only goes to groups that have it). Editing or deleting your own score changes every copy. The admin's "Fix" only changes their own group's copy. The page refuses a score dated before you joined the group you're looking at.
- All reads require sign-in, and group data requires membership.
- The rules check the shape of every write (allowed fields, types, lengths; group score doc id must be `{uid}_{date}_{game}`, history doc id `{date}_{game}`).
- Players can add, change or delete their own scores only for today or yesterday (the page enforces exactly that; the rules allow a 60-hour window to cover every time zone). Older scores are locked.
- The group's admin can fix or delete any score in the group, on any date. The page shows "Fix" on others' scores for the admin.
- The page remembers the group last shown on this device (`localStorage` `dgh-group`); switching groups reloads the page.

## Product rules (Tyler's decisions; keep them)

- **One leaderboard per game**, ranked by skill, not by how much someone plays. Today tab = today's score. Week / month / all time = average score over that period, ties broken by daily wins. Tyler rejected a single combined points leaderboard for all games.
- Score types: `points`, `correct` (higher wins), `guesses`, `time`, `mistakes` (lower wins). A miss in a guesses game counts as max+1.
- **Ranked points race** across games the owner marks as Ranked. Tyler's five (from Season 2, Dec 2026): Daily Tens, Perceptle, MapTap, TimeGuessr, Globle (WhenTaken was dropped). Each day in each ranked game: 1st = 3 points, 2nd = 2, 3rd = 1. Ties share the higher place. A day only counts when 2 or more players post that game. Failed scores earn 0. Good ranked games: points-based with a wide score range (avoids ties), a spread of skills, easy on a phone. Another candidate Tyler mentioned: Spelling Bee.
- **Weekly Ranked** (Tyler, Dec 2026; first week starts Mon Dec 14, as a trial): points are earned each day (Today tab), add up Monday–Sunday (This week tab) and reset every Monday; most points by Sunday night wins the week (tie: more first places). The ranked games rotate weekly through up to 5 combinations, set by the admin in Ranked > Weekly rotation (`groups/{gid}.weekly = {start: Monday, rot: [{g: [gameId]}]}`; empty weeks are skipped; it loops). Week 1 = Daily Tens, Perceptle, MapTap, TimeGuessr, Globle; weeks 2–5 not chosen yet. Everything is worked out from dates (`src/core/weeks.ts`), so nothing has to run on Monday. Past weeks are computed from the current rotation, so editing a week that already happened changes its past results. While weekly mode runs, the per-game Ranked switch on the Games screen and "Start a new season" are hidden. Once a rotation is saved, the Ranked tab talks in weeks, not seasons (Tyler, Dec 2026): the lede says Ranked is weekly and the games change every Monday; the sidebar shows "This week's ranked games" and next week's games; How Ranked works opens with "Ranked is weekly"; finished weeks have a Winner; old seasons sit under "Before weekly Ranked". Before week 1 starts, the lede says when Ranked goes weekly and the last tab reads "So far". Season wording only shows if no rotation has been saved.
- **Ranked seasons.** The admin ends a season and starts the next with "Start a new season" on the Ranked tab, choosing the new season's games. Most points when a season ends = Season Champion (tie: more first places). Finished seasons keep their own games, dates and champion under Past seasons. The Ranked tab's periods (Today / 7 days / 30 days / This season) only count the current season. The Ranked tab explains all this in "How Ranked works" and shows each ranked game's top 3 (Game leaders).
- **Groups** (Tyler, Dec 2026): built but **off until Tyler turns them on** (Turn on groups card on his profile page; one click moves everyone into his group with every score, game, season and setting; it can't be undone from the page). Until then the site is the one shared hub and new people land in it as before. Once on: each group has a **custom code** its admin picks (doesn't need to be secret or very distinct); new people see a welcome screen on first sign-in and **type the code to join** (a link `https://dailyscoreboard.app/?join=CODE`, built from the page's own address, fills it in); they can also make their own group (they pick its name and code and become its admin, with the starter games and default Ranked games). Any member can see and share the code; the admin can change it. Post once and the score shows in every group you're in. In a group you join later, your scores count from the day you join, but your full history is kept ("Your history" on your profile, shown once groups are on). Members can leave (the admin can't while others are in the group; scores they posted stay on the group's past results and show as "Former member"). Each group has its own players, games, Ranked, seasons, weekly rotation and admin.
- **No editing other people's scores.** Each person can only change their own. The admin can fix any score.
- A daily win = 1st place (ties share it) on a day when 2+ people posted that game, and not a miss.
- **Others' scores for a game today stay hidden until you post yours** (`applyVis`). This is client-side only; Firestore rules can't enforce it.
- **Yesterday recap** at the top of the Leaderboards overview: each game played yesterday with its winner(s) and score, ranked points earned, and the day's top ranked earner; each game expands to the full order. The whole card starts folded up to one line (Show / Hide); each player's choice is remembered on their device (Tyler, Dec 2026: it took up most of the screen).
- **Profiles** (`#me`): each player sets their name and an icon (Google photo, initial, or an emoji). New players are sent there on their first sign-in. Icons show on podiums, game leaders, the recap, Friends and the nav.
- After saving your own score, the game's board opens on Today with a line saying where you placed ("Saved. You're 2nd in Globle, 1 guess behind Jordan · +2 ranked points"); the crown drops onto your avatar if you took 1st. The Post screen starts with no game picked (score box and Save stay off until you pick one or paste), puts paste first, and lists games you haven't posted today first. Keep wording friendly and plain, never cheesy: Tyler rejected a "Your day" checklist strip as corny (Dec 2026).
- Saving a score always opens a confirm box (`src/ui/confirm.ts`) showing the game, score and date, and warns if it replaces a score already posted for that game and day.
- The admin sees "Fix" on others' scores in two places: a game's Today board and each player's Score history (Friends).
- Score entry: paste the game's Share text (auto-parsed by `detectGame` / `parseScore`) or enter it by hand. No automatic pulling of scores from game sites.
- Game bank: a static list of about 45 known daily games in `BANK` in `src/core/games.ts`. Users can add their own games. Per-user favorites (likes).
- Games screen tabs: **Ranked games, Favorites, All games** (Tyler's choice; there is no "Our games" tab). Posting a score for a game gives it a leaderboard.
- A game's own leaderboard (`#game-<id>`) has a **Play** button linking to the game and a **Post a score** button (Edit my score once posted). Its Back button returns to the screen it was opened from (Ranked, Games, Stats, Friends, a player's profile; otherwise All leaderboards). On the Games tab, clicking a game's name or its "Leaderboard" button opens a dropdown on the card with that game's leaderboard (today, or the last 7 days if nobody posted today) and a "Full board and stats →" link; clicking again closes it (Tyler's choice, Dec 2026).
- **Stats are separate from the boards** (Tyler, Dec 2026). A game's board (`#game-<id>`) is just the leaderboard plus a "See <game> stats →" link. Each game's stats live on its own Stats page, `#stats-<id>` (opened from the Records by game cards), with Today / 7 days / 30 days / All time tabs (`S.speriod`, default 7 days), **You vs the group**, and All-time stats (stat cards + player table).
- **You vs the group** (`src/ui/compare.ts`) on a game's stats page: "Where you land" (every player's score or period average on one line, worse left / better right, group average marked, you in orange, plus a sentence like "Your average is 0.4 guesses better than the group average") following that page's period tabs, and "Last 14 days" (your daily score vs the group's daily average, better always up, hover or arrow keys for each day, "See the numbers" table). Group average = the mean of everyone's scores, including yours. Uses `S.scores`, so hide-until-you-post still applies.
- **Add to home screen** (`src/ui/install.ts`, Tyler, Dec 2026): phones can't add a site to the home screen by themselves (iPhone has no way at all), so phones and tablets get a one-time tip at the top of the Leaderboards overview (closing it is remembered on the device) and an "Add to home screen" button on the profile page. Both open a box with the three taps for that phone (iPhone Safari, iPhone Chrome/other, Android). Not shown on computers or when opened from the home screen.
- Friends screen with player profiles. Profiles only show scores the viewer is allowed to see (the hide-until-you-post rule still applies).
- Stats screen (redesigned Dec 2026): a "Last 7 days" strip (scores posted, most active, most daily wins), "Records by game" cards (high score, most daily wins, best average, each with the holder's icon; busiest games first; each card opens the game's board). Tyler removed the Recent scores feed from Stats (Dec 2026): it repeated what each game's board shows and cluttered the page.
- The admin can take a bank game off the leaderboards with "Remove leaderboard" on its Games card (deletes `games/{id}`; scores are kept and still show in Stats; posting that game again brings its board back). Blocked for ranked games and games in the weekly rotation. Not offered for custom games, since deleting their doc would delete the game itself.

## Screens and navigation

Hash routes: `#boards` (landing), `#post`, `#games`, `#ranked`, `#stats`, `#friends`, `#me`, `#group` (the group screen once groups are on: group code and link, change code, members, rename, your groups / switch, make or join another, leave), `#player-<uid>`, `#game-<id>` (a game's leaderboard), `#stats-<id>` (a game's stats).

- Desktop sidebar: a "Your profile" chip (icon + name, links to `#me`) under the title, a "Your group" chip (group name, links to `#group`; only once groups are on), then Post a score, Leaderboards, Games, Ranked, Stats, Friends.
- Phone bottom bar: Boards, Games, Post (center), Ranked, Stats. Group (`#group`, only once groups are on), Friends and your profile icon (`#me`) are buttons in the phone top bar (icon-only under 480px wide). The Leaderboards overview names the group in its intro line.
- A game's own board (`#game-<id>`) opens with a podium for the top three (2nd left, 1st center with a crown, 3rd right; ties share a step's height and color; empty places show "Open spot"), then places 4 and down as rows. Tyler asked for this in Dec 2026, replacing the earlier "no podium" choice. The All leaderboards overview stays compact ranked lists. The Ranked tab's points board uses the same podium.
- Medal colors everywhere for 1st/2nd/3rd: gold `--gold`, silver `--silver`, bronze `--bronze` (CSS variables in `:root`). Gold is a real gold, distinct from the orange accent.

## Design (Tyler's choices)

- Dark mode only (forced dark).
- "Stadium" colors: charcoal background `#0e1116`, slate panels, lighter orange accent `#ffa552`.
- Fonts: Barlow for headings, Inter for text. **No rounded fonts** (Fredoka was rejected).
- "Arcade" layout. Spacious: Tyler dislikes cramped layouts. Check both desktop and phone widths after any UI change.

## Working with Tyler

- When giving setup or console steps, be exact and literal: the exact value to type (for example "type only `main`"), the exact menu path, and which button to click. Vague steps have caused extra debugging before.
- Plain, friendly language; Tyler is not a developer by trade.
- Remind him to republish `firestore.rules` in the Firebase console whenever that file changes.
