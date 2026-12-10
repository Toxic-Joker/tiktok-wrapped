# Architecture essentials (read first)

**What:** a static, offline TikTok Wrapped. The user drops `user_data_tiktok.json`; the browser computes stats and plays an animated story; a PNG share card can be downloaded. Details: [ARCHITECTURE.md](ARCHITECTURE.md).

## Stack
Plain HTML/CSS + classic scripts. No dependencies, no build. Tests: `node --test`.

## Map
- `src/analyze.js` — `analyze(raw, {year, tzOffset}) -> Stats`. Pure, UMD (browser global `TTW` + `module.exports`).
- `src/story.js` — slides from Stats; navigation (tap, swipe, arrows, space).
- `src/card.js` — canvas 1080x1920 PNG.
- `src/music.js` — generated soundtrack (Web Audio, no files). Each slide passes `music: {energy 1-4, hit, build}`; story calls `TTW.music.scene/duck/stop`. `dev/render.html` renders it offline to `.dev-out/` for checking with earshot.
- `src/app.js` — file input, year picker, glue.
- `tests/` — synthetic fixture only.

## Invariants
1. No network. CSP `connect-src 'none'` stays; no external fonts, scripts or images, ever.
2. Text from the export goes in via `textContent`, never `innerHTML`.
3. Every export section is optional; a missing key means zeros or a skipped slide, never a throw.
4. Timestamps are UTC, shown in local time via `tzOffset`.
5. Estimates are labeled as estimates; partial ranges show "since <date>".
6. The share card never contains friends' usernames or message content.

## Don't
- Don't commit real export data (`.gitignore` covers it) or put any of it in tests.
- Don't add npm dependencies or CDNs without asking.
- Don't use ES modules (they break `file://`).
