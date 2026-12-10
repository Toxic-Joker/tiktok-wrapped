# AGENTS.md

Local-first TikTok Wrapped: open `index.html`, drop your TikTok JSON export, get an animated yearly recap. Nothing is uploaded.
Read `docs/ARCHITECTURE-ESSENTIALS.md` first; `docs/PRD.md` for scope; `docs/ARCHITECTURE.md` when needed.

## Commands
- Run: open `index.html`, or `node scripts/serve.mjs` → https://localhost:8443
- Test: `node --test tests/`

## Conventions
- Vanilla JS (ES2020), classic scripts sharing a single `TTW` global namespace.
- `analyze.js` stays pure (no DOM) so Node can test it.
- CSS animations over JS animations; respect `prefers-reduced-motion`.

## Workflow
Small steps; run the tests before claiming done; update ARCHITECTURE-ESSENTIALS when a decision changes.

## Boundaries
- Never commit real exports, certs or keys.
- No new dependencies without asking (GitHub-first + repo-vetting).
- Never weaken the CSP.
