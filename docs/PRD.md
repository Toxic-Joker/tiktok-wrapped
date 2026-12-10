# PRD — TikTok Wrapped (local-first)

## Problem
"TikTok Wrapped" sites ask you to upload your full TikTok data export (DMs, logins, IPs, contacts, purchases) to a stranger's server. People want the fun yearly recap without handing that data over.

## Target user
Anyone who requested their TikTok data export (JSON format) and wants a Spotify-Wrapped-style recap: viewers and creators.

## Goals / success
- Zero bytes of the export leave the device. Enforced by a strict Content-Security-Policy, not just a promise.
- Works by opening one HTML file, or a static GitHub Pages site. No install, no build, no account.
- Feels like the real "wrapped" experiences: full-screen animated story, tap or arrow navigation, a share card you can save.
- Parses a 20 MB+ export in under 2 s on a normal laptop.

## v1 user stories
1. **Load** — I drop or pick `user_data_tiktok.json`. AC: parsing happens in the browser; a clear error appears for the wrong file or format.
2. **Pick the year** — the default is the latest year in the data; I can switch to another year that has data. AC: every stat respects the year.
3. **Story** — I tap through 10–15 animated slides (watching, habits, likes, searches, shares, DMs, comments, creator stats, LIVE, persona). AC: slides with no data are skipped; tap, swipe, arrow keys and space to pause all work.
4. **Honest numbers** — watch history only covers TikTok's retention window. AC: the slide says "since <first date>" and labels estimates as estimates.
5. **Share card** — I download a 1080×1920 PNG summary. AC: the card holds no friends' usernames and no private messages.
6. **Privacy** — the page makes no network requests. AC: CSP `connect-src 'none'`, and the page loads no external fonts, scripts or images.

## Non-goals (v1)
- TXT-format exports (JSON only).
- Fetching video thumbnails or titles from TikTok (would need network).
- Accounts, servers, analytics, ads.
- Video/MP4 export of the story.

## Constraints
- Free, no dependencies, static hosting only (GitHub Pages).
- Not affiliated with TikTok; no TikTok logos or assets.

## Open questions
- Export timestamps are assumed to be UTC (comments say so explicitly); hours are shown in the viewer's local timezone.
