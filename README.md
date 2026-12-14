# Daily Scoreboard

A hub for friends to share daily games and post scores to per-game leaderboards. Groups (each with its own players and scores, joined with a code, or added by the group's admin) are built in but switched off until the admin turns them on.
Live at https://dailyscoreboard.app.
Built with Vite + TypeScript, with Google sign-in and data in Firebase (Firestore).

## Run it on your computer
1. Install Node.js 24 or newer.
2. In this folder, run `npm install` once.
3. Run `npm run dev` and open http://localhost:5173.
   - Add `?demo` to the address (http://localhost:5173/?demo) to use example data without signing in, or `?demo&groups` to see it with groups turned on.

## Other commands
- `npm test`: unit tests (scoring, stats, reading pasted results, score checks).
- `npm run build`: build the site into `dist/`. Netlify runs this on every deploy.
- `npm run test:rules`: tests for `firestore.rules`. Needs Java installed (for the Firestore emulator).

## Files
- `index.html`: the page layout.
- `src/main.ts`: starts the app, handles screens and buttons.
- `src/core/`: game list, scoring, stats, paste reading, score checks. No page or Firebase code here.
- `src/ui/`: one file per screen.
- `src/data/`: Firebase connection, example data, and the one-time move of the original hub into a group (`migrate.ts`).
- `src/firebase-config.ts`: your Firebase web app settings.
- `src/styles.css`: the look.
- `firestore.rules`: database security rules. **After changing it, paste it into Firebase console > Firestore Database > Rules and click Publish.**
- `netlify.toml`: tells Netlify to run `npm run build` and serve `dist/`.

## Deploy
Connected to Netlify: every push to `main` builds and goes live automatically at https://dailyscoreboard.app (the domain is managed in Netlify; the old https://daygamehub.netlify.app forwards there).
Google sign-in only works on domains listed in Firebase console > Authentication > Settings > Authorized domains: `dailyscoreboard.app`, `www.dailyscoreboard.app` and `daygamehub.netlify.app`. If the site moves to another domain, add it in Firebase console > Authentication > Settings > Authorized domains, or Google sign-in will fail.
