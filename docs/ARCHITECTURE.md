# Architecture

## Reuse vs build
Searched GitHub (Dec 2026): `tiktok wrapped`, `tiktok data export analyzer`, `tiktok user_data json`.
- mukesudo/tiktok-wrapped (2★, Next.js) — **no license**, so its code can't legally be reused; it also needs a Node build and hosting.
- reedpayton23, swinshu, anDWIN12, lovaire, … — 0–2★, empty or abandoned.
- Decision: build our own. Zero dependencies is a feature here: nothing to vet, nothing that can phone home.

## Stack
| Piece | Choice | Why |
|---|---|---|
| UI | Plain HTML + CSS + classic `<script>` files | Opens from `file://` and GitHub Pages; no build |
| Parsing | `src/analyze.js`, pure functions, UMD export | Runs in the browser and in Node tests |
| Share card | Canvas 2D, drawn by hand | No html-to-image library; works offline |
| Tests | `node --test` | Built into Node, no deps |
| Dev server | `scripts/serve.mjs` (Node `https`, self-signed cert) | HTTPS locally, per house rule |

## System overview
```mermaid
flowchart LR
  F[user_data_tiktok.json] -->|FileReader, in browser| P[JSON.parse]
  P --> A[analyze.js: analyze(raw, {year, tzOffset})]
  A --> S[Stats object]
  S --> St[story.js: builds slides]
  S --> C[card.js: canvas PNG]
```

## Data model (Stats, output of `analyze`)
- `meta`: `{ year, years[], userName, displayName, tzOffset }`
- `watch`: `{ count, first, last, days, perDay, estMinutes, hours[24], weekdays[7], months[12], peakHour, peakWeekday, nightPct, biggestDay{date,count}, longestSession{start,minutes,count} }`
- `likes`: `{ count, favorites, sounds, effects }`
- `searches`: `{ count, top[{term,count}], first{term,date} }`
- `shares`: `{ count, topMethod, methods[] }`
- `dms`: `{ sent, total, top[{name,count}] }`
- `comments`: `{ count, topEmoji[{emoji,count}], avgLength }`
- `creator`: `{ posts, postLikes, topPost{likes,title,date}, followersGained, followerCount, likesReceived, monthlyFollowers[12], postStreak }`
- `live`: `{ hosted, hostedViews, hostedMinutes, watched }`

- `persona`: `{ id, title, blurb }`

Input sections used (export JSON keys): `Your Activity.{Watch History, Searches, Share History, Login History}`, `Likes and Favorites.*`, `Comment.Comments`, `Direct Message.Direct Messages.ChatHistory`, `Post.Posts.VideoList`, `Profile And Settings.{Profile Info, Follower, ProfileViews}`, `TikTok Live.*`. Every access is optional: a missing section gives zeros, never a crash.

## Folder structure
```
index.html          entry, strict CSP
src/analyze.js      raw export -> Stats (pure)
src/story.js        Stats -> slides, navigation, animation
src/card.js         Stats -> 1080x1920 PNG
src/app.js          file loading, year picker, wiring
styles.css
tests/analyze.test.js + tests/fixture.json (synthetic, never real data)
scripts/serve.mjs   local HTTPS server
```

## Security / privacy
- CSP: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'`.
- Remote URLs in the export (avatars, stickers) are never loaded.
- `.gitignore` blocks `user_data*.json`, `TikTok_Data_*`, `*.pem`.
- Text from the export is inserted with `textContent` only, never `innerHTML` (it is user-generated).

## Timezone
Timestamps are treated as UTC and shifted by `tzOffset` minutes (default: the browser's offset).

## Estimates
Watch time: sort views; add the gap to the next view, capped at 3 min; a gap over 3 min counts as 30 s. A session breaks after 20 min idle.

## Decisions log
- No framework: a static single page; React/Next would add a build and dependencies for no gain.
- Canvas share card over DOM screenshot libraries: offline, no dependency, deterministic.
- Classic scripts, not ES modules: modules don't load from `file://`.
