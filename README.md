# wrapped — your TikTok year, computed on your device

A Spotify-Wrapped-style recap of your TikTok data export that **never uploads anything**. Drop `user_data_tiktok.json` and get an animated story plus a share card. All parsing happens in your browser tab, and a strict Content-Security-Policy (`connect-src 'none'`) makes it impossible for the page to send your data anywhere. Open DevTools → Network and check for yourself.

## What you get
- Videos watched, estimated hours, your most unhinged day, longest sitting
- Your prime-time clock, heaviest weekday, late-night share
- Likes, saves, top searches, shares, inner circle (top DMs), signature emoji
- For creators: posts, posting streak, biggest hit, follower growth chart, LIVE stats
- An original soundtrack generated live in your browser that follows the story (builds, drops, hits on every reveal). M or the speaker icon mutes it
- A TikTok personality, and a 1080×1920 card to save or share (no friends' names on it)

## Use it
1. Request your data in TikTok: **Settings and privacy → Account → Download your data → JSON**.
2. Unzip the download.
3. Open `index.html` (or the hosted page) and drop `user_data_tiktok.json` onto it.

Controls: tap or → for next, ← for back, hold or Space to pause, Esc to close, swipe on phones.

## Develop
No dependencies, no build.
```
node scripts/serve.mjs            # https://localhost:8443 (self-signed unless --cert/--key)
node --test tests/
```
`--sample <path-to-export>` exposes an export at `/__dev/sample.js` for browser testing. It's dev-only and should never be deployed.

## Notes
- TikTok exports only the last few months of watch history; the slides say "since <date>".
- Watch time is an estimate from the gaps between videos.
- Not affiliated with TikTok.
