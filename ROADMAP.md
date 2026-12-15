# Daily Scoreboard roadmap

Tyler decides what goes here and in what order. Claude keeps it up to date: new ideas are added to the backlog as they come up, and finished items move to **Done**.

**Sizes:** S = an hour or two, M = an evening, L = several sessions or needs a paid service.
**Rules change:** the item changes `firestore.rules`, so the rules must be republished in the Firebase console before merging.

## How a change gets made
1. Tyler picks an item for **Next up**.
2. Claude builds it on its own branch and opens a pull request.
3. The **qa-tester** agent checks it at computer and phone sizes, and on the Netlify preview.
4. Tyler tries the preview and says "merge".
5. The **site-health-check** agent confirms the live site is fine (run it any time, or weekly).

Other agents: **ui-designer** (make a screen nicer to use) and **game-scout** (find and add new games).

## Next up
Not chosen yet. Claude's suggestions, with the highest value for the least work first:
1. **Last week's Ranked winner card** (see below). The first weekly winner is decided Sunday Dec 20, so build it before then.
2. **Copy today's results** for the group chat.
3. **One-tap Paste** on the Post screen.
4. **Download a backup** of all scores.
5. **Group stats** on the Stats screen.

## Ideas backlog

### Posting (the daily habit)
| Idea | What it does | Size | Impact | Notes |
|---|---|---|---|---|
| One-tap Paste | A **Paste** button on Post that reads what you copied, so there's no long-press in the box | S | High | The phone asks for permission the first time |
| Paste several at once | Copy all of today's Share texts one after another, paste once, and save them all together | M | High | Each score still gets the confirm box (one box listing them all) |
| Personal best note | The "Saved." line adds "your best Globle yet" when it is | S | Med | Keep it plain, not cheesy |
| Undo a delete | "Score deleted · Undo" for a few seconds after deleting your own score | S | Low | |

### Competition and Ranked
| Idea | What it does | Size | Impact | Notes |
|---|---|---|---|---|
| Last week's Ranked winner | On Mondays, a card at the top of Leaderboards with last week's winner and the top 3 (folds up like the Yesterday card) | S–M | High | All worked out from dates; nothing has to run on Monday |
| Weekly winners history | A list of every past week's winner, and how many weeks each person has won | M | Med | Goes on the Ranked tab |
| Group stats | A group-wide section on Stats (parked Dec 15): a player table across all games, all-time group totals, or head-to-head | M | Med | Tyler to pick which of the three |
| Head-to-head | Pick two players: who wins more often on days they both played the same game | M | Med | Could be part of group stats |

### Friends and sharing
| Idea | What it does | Size | Impact | Notes |
|---|---|---|---|---|
| Copy today's results | One button that copies a short text summary of today's winners, to paste into the group chat | S | High | Brings friends back to the site each day |
| "Waiting on" | Each game's Today board lists friends who usually play it but haven't posted yet | S | Med | Only names, no scores, so hide-until-you-post still holds |
| Reactions | Tap 👏 🔥 😬 on a friend's score; the count shows under it | M | Med | Rules change |
| Daily reminder notifications | A phone notification if you haven't posted by evening | L | Med | Needs the site saved as a home-screen app (it currently opens in the browser to keep sign-in working) and a paid Firebase plan for sending. Revisit later |

### Games
| Idea | What it does | Size | Impact | Notes |
|---|---|---|---|---|
| New games batch | The game-scout agent finds 5–10 good new daily games, and Tyler picks which to add | S–M | Med | |
| Search on Games | A search box on the Games tab (45+ games) | S | Low | |
| Weekly rotation weeks 2–5 | The game-scout agent suggests balanced weeks, and Tyler saves them in Ranked > Weekly rotation | S | High | No code; see Tyler's to-dos |

### Profile and history
| Idea | What it does | Size | Impact | Notes |
|---|---|---|---|---|
| Calendar of days played | A small calendar grid on your profile, one square per day you posted | M | Low | |

### Running the site (admin and safety)
| Idea | What it does | Size | Impact | Notes |
|---|---|---|---|---|
| Download a backup | An admin-only button on the profile page that downloads every score, game and player as one file | S–M | High | The free Firebase plan has no automatic backups |
| Problem reports | When the page fails for someone (like the phone sign-in issue), it saves a short note Tyler can read | M | Med | Rules change. Tells us about problems before friends do |
| Faster first load | Show the boards' outline while sign-in finishes, instead of an empty page | S | Low | |

## Tyler's to-dos (no code)
- [ ] Pick weeks 2–5 of the weekly Ranked rotation (Ranked > Weekly rotation > Save rotation).
- [ ] Turn on groups when ready (profile page > Turn on groups). This can't be undone from the page.
- [ ] Optional: set the name on the Google sign-in screen: Firebase console > Project settings > General > Public-facing name > `Daily Scoreboard`.

## Decided against (Tyler's calls; don't bring back)
- One combined points leaderboard across all games: each game keeps its own board.
- Pulling scores automatically from game sites: scores are pasted or typed.
- A "Your day" checklist strip: too corny.
- A Recent scores feed on Stats: it repeated the game boards.
- Rounded fonts (Fredoka).

## Done (recent)
- Dec 2026: sign-in retries on phones, with a Try again button · Daily Scoreboard name and welcome tour · site icon and Add to home screen help · groups built (off for now) · admins add people · weekly Ranked · per-game stats pages with You vs the group.
