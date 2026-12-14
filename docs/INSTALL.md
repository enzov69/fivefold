# Putting Fivefold on your iPhone

Fivefold is a web app. You open it once in Safari and add it to your Home Screen. From then on it opens full screen
like any other app, works with no signal, and keeps your log on the phone. No App Store, no Xcode, no Mac needed.

## One-time setup (about 5 minutes)

1. **Publish it.** The code goes to a GitHub repository; a built-in GitHub workflow tests it and publishes it to a
   free web address like `https://<your-username>.github.io/fivefold/`.
   - Create an empty repository on github.com named `fivefold` (public; GitHub Pages is free only for public repos on a free plan,
     and the code contains no personal data).
   - Push this folder to it (Claude can do this once you say so).
   - Every push to `main` that passes the checks is copied to the `gh-pages` branch, which GitHub Pages serves.
   - If the address shows a 404, open **Settings → Pages** and set **Source** to **Deploy from a branch**,
     branch **gh-pages**, folder **/ (root)**.
2. **Install it on the iPhone.**
   - Open the address in **Safari** (not Chrome or another browser).
   - Tap **Share** (the square with an arrow; on iOS 26 tap **⋯** first if you don't see it).
   - Tap **Add to Home Screen**, keep **Open as Web App** on, and tap **Add**.
3. **Open Fivefold from the Home Screen icon** and use it from there.

## Things to know

- **Use the Home Screen app, not the Safari tab.** iPhone keeps their storage separate, so a workout logged in the tab
  won't be in the app.
- **Deleting the Home Screen icon deletes the data.** Export a backup now and then: Settings → Export backup → Save to
  Files (iCloud Drive keeps it safe if the phone is lost). The app reminds you after two weeks without one.
- **Restoring:** Settings → Restore from a backup file. Your current data is kept as an automatic backup first, so a
  restore can be undone from Settings → Automatic backups.
- **Rest timer:** keep the screen on (the default) to see and hear it. iPhone doesn't let web apps alert you while the
  screen is locked. Turn off silent mode to hear the beeps.
- **Updates** download in the background. When one is ready you'll see "Update ready" on Today; tap it to restart.

## Privacy and safety

- No account, no ads, no analytics, no third-party code. One dependency at runtime (Preact, a small open-source UI library), bundled
  into the app itself.
- The app asks for no permissions. It can't read your photos, contacts, location or health data.
- A strict Content Security Policy only allows code from the app's own address.
- Your data never leaves the phone unless you export it yourself.
