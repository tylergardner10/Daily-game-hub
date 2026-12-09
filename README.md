# Daily Games Hub

A hub for friends to share daily games and post scores to per-game leaderboards.
Static site: `index.html`, with Google sign-in and data in Firebase (Firestore).

## Files
- `index.html`: the whole app.
- `firebase-config.js`: your Firebase web app settings. Paste them here once.
- `firestore.rules`: database security rules. Paste into Firebase console > Firestore > Rules and publish.
- `netlify.toml`: tells Netlify to serve the repo as-is (no build).

## Deploy
Connected to Netlify: every push to `main` goes live automatically.
After the first deploy, add the site's `*.netlify.app` domain in Firebase console > Authentication > Settings > Authorized domains, or Google sign-in will fail.
